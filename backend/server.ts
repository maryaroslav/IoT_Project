import "dotenv/config";
import express, { Request, Response } from "express";
import cors from "cors";
import { Pool, QueryResult } from "pg";
import mqtt from "mqtt";

const app = express();
app.use(cors());
app.use(express.json());

const port: number = 3001;

interface SensorData {
  id: number;
  temperature: string | number;
  created_at: Date;
}

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: String(process.env.DB_PASSWORD),
  port: parseInt(process.env.DB_PORT || "5432", 10),
  ssl:
    process.env.DB_HOST !== "localhost" ? { rejectUnauthorized: false } : false,
});

pool
  .connect()
  .then(() => console.log("Úspěšně připojeno k PostgreSQL!"))
  .catch((err: Error) =>
    console.error("Chyba připojení k databázi:", err.message),
  );

const MQTT_BROKER: string = "mqtt://broker.hivemq.com";
const MQTT_TOPIC_TEMP: string = "cz_student_iot_project/temp";
const MQTT_TOPIC_INTERVAL: string = "cz_student_iot_project/interval";

const mqttClient = mqtt.connect(MQTT_BROKER);

mqttClient.on("connect", () => {
  console.log("Připojeno k MQTT brokeru (HiveMQ)!");
  mqttClient.subscribe(MQTT_TOPIC_TEMP);
});

mqttClient.on("message", async (topic: string, message: Buffer) => {
  if (topic === MQTT_TOPIC_TEMP) {
    const temperature: number = parseFloat(message.toString());
    console.log(`Přijata teplota: ${temperature} °C. Ukládáme do databáze...`);

    try {
      await pool.query("INSERT INTO sensor_data (temperature) VALUES ($1)", [
        temperature,
      ]);
    } catch (err) {
      console.error("Chyba při zápisu do databáze:", err);
    }
  }
});

app.get("/api/data", async (req: Request, res: Response) => {
  try {
    const range = req.query.range as string;

    let hours = 1;
    if (range === "12h") hours = 12;
    if (range === "24h") hours = 24;

    const queryText = `
      SELECT * FROM sensor_data 
      WHERE created_at >= NOW() - INTERVAL '${hours} hours'
      ORDER BY created_at DESC 
      LIMIT 1000
    `;

    const result: QueryResult<SensorData> = await pool.query(queryText);
    const data = result.rows;

    let isOnline: boolean = false;
    if (data.length > 0) {
      const lastRecordTime: number = new Date(data[0]!.created_at).getTime();
      const currentTime: number = new Date().getTime();

      if (currentTime - lastRecordTime < 120000) {
        isOnline = true;
      }
    }

    res.json({
      isOnline,
      latestTemperature: data.length > 0 ? Number(data[0]!.temperature) : null,
      history: data.reverse(),
    });
  } catch (err) {
    const error = err as Error;
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/interval", (req: Request, res: Response): any => {
  const { interval } = req.body;
  const intervalNum = Number(interval);

  if (!interval || isNaN(intervalNum) || intervalNum < 1) {
    return res.status(400).json({ error: "Neplatný interval" });
  }

  mqttClient.publish(MQTT_TOPIC_INTERVAL, intervalNum.toString());
  console.log(`Odeslán nový interval: ${intervalNum} sek.`);

  res.json({ message: "Interval byl úspěšně odeslán" });
});

app.listen(port, () => {
  console.log(`TS Backend server spuštěn na http://localhost:${port}`);
});
