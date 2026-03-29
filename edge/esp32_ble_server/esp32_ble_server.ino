#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <OneWire.h>
#include <DallasTemperature.h>

// Unikátní identifikátory (UUID) pro BLE
#define SERVICE_UUID "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define TEMP_CHAR_UUID "beb5483e-36e1-4688-b7f5-ea07361b26a8"
#define INTERVAL_CHAR_UUID "8283a31c-7729-418b-923f-e77a10eb177c"

// Nastavení teplotního senzoru na pinu D8
const int ONE_WIRE_BUS = D10;
OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature sensors(&oneWire);

BLEServer* pServer = NULL;
BLECharacteristic* pTempCharacteristic = NULL;
bool deviceConnected = false;

// Výchozí interval měření (v milisekundách)
uint32_t measureInterval = 5000;
unsigned long lastMeasureTime = 0;

// Třída pro sledování připojení klienta
class MyServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* pServer) {
    deviceConnected = true;
    Serial.println("Klient připojen!");
  };

  void onDisconnect(BLEServer* pServer) {
    deviceConnected = false;
    Serial.println("Klient odpojen!");
    BLEDevice::startAdvertising();  // Znovu spustit viditelnost (advertising)
  }
};

// Třída pro zpracování změny intervalu z mobilní aplikace/klienta
class MyIntervalCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pCharacteristic) {
    String rxValue = pCharacteristic->getValue().c_str();

    if (rxValue.length() > 0) {
      Serial.print("Přijat nový interval: ");
      int newInterval = rxValue.toInt();

      if (newInterval >= 1) {
        measureInterval = newInterval * 1000;
        Serial.print(newInterval);
        Serial.println(" sekund.");
      } else {
        Serial.println("Neplatný interval. Ignorováno.");
      }
    }
  }
};

void setup() {
  Serial.begin(115200);
  Serial.println("Spouštím BLE modul...");

  pinMode(ONE_WIRE_BUS, INPUT_PULLUP);

  // Inicializace teplotního senzoru
  sensors.begin();

  // Inicializace BLE zařízení
  BLEDevice::init("XIAO_ESP32C6_Sensor");
  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new MyServerCallbacks());
  BLEService* pService = pServer->createService(SERVICE_UUID);

  // Charakteristika pro Teplotu (Čtení a Notifikace)
  pTempCharacteristic = pService->createCharacteristic(
    TEMP_CHAR_UUID,
    BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  pTempCharacteristic->addDescriptor(new BLE2902());

  // Charakteristika pro Nastavení intervalu (Zápis)
  BLECharacteristic* pIntervalCharacteristic = pService->createCharacteristic(
    INTERVAL_CHAR_UUID,
    BLECharacteristic::PROPERTY_WRITE);
  pIntervalCharacteristic->setCallbacks(new MyIntervalCallbacks());

  // Spuštění služby
  pService->start();

  // Nastavení reklamy (advertising) pro viditelnost zařízení
  BLEAdvertising* pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  pAdvertising->setMinPreferred(0x06);
  pAdvertising->setMinPreferred(0x12);
  BLEDevice::startAdvertising();

  Serial.println("Čekám na připojení klienta pro odesílání dat...");
}

// Funkce pro čtení reálné teploty z DS18B20
float readTemperature() {
  sensors.requestTemperatures();
  float tempC = sensors.getTempCByIndex(0);

  if (tempC == DEVICE_DISCONNECTED_C) {
    Serial.println("❌ Chyba: Senzor DS18B20 nebyl nalezen!");
    return 0.0;
  }

  return tempC;
}

void loop() {
  if (deviceConnected) {
    unsigned long currentMillis = millis();

    // Kontrola, zda uplynul nastavený interval
    if (currentMillis - lastMeasureTime >= measureInterval) {
      lastMeasureTime = currentMillis;

      float currentTemp = readTemperature();

      // Převod float na řetězec (string)
      char tempString[8];
      dtostrf(currentTemp, 1, 2, tempString);

      // Aktualizace hodnoty a odeslání notifikace
      pTempCharacteristic->setValue(tempString);
      pTempCharacteristic->notify();

      Serial.print("Odeslaná teplota: ");
      Serial.println(tempString);
    }
  }

  // Krátká pauza pro stabilitu smyčky
  delay(10);
}