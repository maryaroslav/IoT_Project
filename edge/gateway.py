import asyncio
from bleak import BleakClient, BleakScanner
import paho.mqtt.client as mqtt

# Nastavení BLE
ESP32_NAME = "XIAO_ESP32C6_Sensor"
TEMP_CHAR_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8"
INTERVAL_CHAR_UUID = "8283a31c-7729-418b-923f-e77a10eb177c"

# Nastavení MQTT
MQTT_BROKER = "broker.hivemq.com"
MQTT_PORT = 1883
# Unikátní témata (pokud chceš, můžeš vymyslet vlastní názvy)
MQTT_TOPIC_TEMP = "cz_student_iot_project/temp"
MQTT_TOPIC_INTERVAL = "cz_student_iot_project/interval"

# Fronta pro předávání příkazů mezi vláknem MQTT a asynchronním vláknem BLE
interval_queue = asyncio.Queue()

# --- Nastavení MQTT ---
def on_connect(client, userdata, flags, rc):
    print("Úspěšně připojeno ke cloudovému MQTT brokeru!")
    # Ihned se přihlásíme k odběru tématu, kam budeme odesílat nové intervaly
    client.subscribe(MQTT_TOPIC_INTERVAL)
    print(f"Nasloucháme příkazům v tématu: {MQTT_TOPIC_INTERVAL}")

def on_message(client, userdata, msg):
    payload = msg.payload.decode('utf-8')
    print(f"Z internetu přišel příkaz (nový interval): {payload} sek.")
    # Předáme hodnotu do asynchronní smyčky BLE pro odeslání na desku
    asyncio.run_coroutine_threadsafe(interval_queue.put(payload), loop)

mqtt_client = mqtt.Client()
mqtt_client.on_connect = on_connect
mqtt_client.on_message = on_message

# --- Nastavení BLE ---
def notification_handler(sender, data):
    """Tato funkce se volá pokaždé, když ESP32 odešle teplotu"""
    temp_str = data.decode('utf-8')
    print(f"Přijato přes BLE: {temp_str} °C -> Odesíláme do cloudu...")
    # Publikujeme přijatou teplotu do MQTT
    mqtt_client.publish(MQTT_TOPIC_TEMP, temp_str)

async def main():
    global loop
    loop = asyncio.get_running_loop()

    print(f"Hledáme Bluetooth zařízení s názvem {ESP32_NAME}...")
    device = await BleakScanner.find_device_by_filter(
        lambda d, ad: d.name and d.name == ESP32_NAME
    )

    if not device:
        print("Zařízení nenalezeno. Ujisti se, že je deska zapnutá a není připojena k telefonu.")
        return

    print(f"Nalezeno: {device.name}! Připojujeme se...")
    
    async with BleakClient(device) as client:
        print("Připojení přes BLE bylo navázáno!")
        
        # Připojíme se k MQTT a spustíme ho na pozadí
        mqtt_client.connect(MQTT_BROKER, MQTT_PORT, 60)
        mqtt_client.loop_start()

        # Přihlásíme se k odběru oznámení od ESP32 (teplota)
        await client.start_notify(TEMP_CHAR_UUID, notification_handler)

        print("Brána funguje! Stiskni Ctrl+C pro zastavení.\n" + "-"*40)

        try:
            while True:
                # Zkontrolujeme, zda nepřišel příkaz z MQTT
                try:
                    new_interval = await asyncio.wait_for(interval_queue.get(), timeout=1.0)
                    print(f"Odesíláme interval {new_interval} na ESP32 přes BLE...")
                    await client.write_gatt_char(INTERVAL_CHAR_UUID, new_interval.encode('utf-8'))
                except asyncio.TimeoutError:
                    pass # Pokud žádné příkazy nepřišly, pokračujeme v čekání
        except asyncio.CancelledError:
            pass
        finally:
            await client.stop_notify(TEMP_CHAR_UUID)
            mqtt_client.loop_stop()

if __name__ == "__main__":
    asyncio.run(main())