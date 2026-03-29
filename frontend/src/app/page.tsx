"use client";

import { useEffect, useState, useMemo } from "react";
import Image from "next/image";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import espPhoto from "../../public/esp32c6.png";

interface SensorData {
  id: number;
  temperature: string | number;
  created_at: string;
}

interface BackendResponse {
  isOnline: boolean;
  latestTemperature: number | null;
  history: SensorData[];
}

export default function Home() {
  const [data, setData] = useState<BackendResponse>({
    isOnline: false,
    latestTemperature: null,
    history: [],
  });

  const [intervalValue, setIntervalValue] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [timeRange, setTimeRange] = useState("1h");

  const stats = useMemo(() => {
    if (!data.history || data.history.length === 0) {
      return { min: "--", max: "--", avg: "--" };
    }
    const temps = data.history.map((item) => Number(item.temperature));
    const min = Math.min(...temps).toFixed(1);
    const max = Math.max(...temps).toFixed(1);
    const avg = (temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1);

    return { min, max, avg };
  }, [data.history]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await fetch(
          `http://localhost:3001/api/data?range=${timeRange}`,
        );
        if (res.ok) {
          const json = await res.json();
          const formattedHistory = json.history.map((item: SensorData) => {
            const date = new Date(item.created_at);
            return {
              ...item,
              temperature: Number(item.temperature),
              time: date.toLocaleTimeString("cs-CZ", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              }),
            };
          });
          setData({ ...json, history: formattedHistory });
        }
      } catch (error) {
        console.error("Chyba při načítání dat:", error);
        setData((prev) => ({ ...prev, isOnline: false }));
      }
    };

    fetchData();
    const timer = setInterval(fetchData, 3000);
    return () => clearInterval(timer);
  }, [timeRange]);

  const handleIntervalSubmit = async () => {
    if (
      !intervalValue ||
      isNaN(Number(intervalValue)) ||
      Number(intervalValue) < 1
    ) {
      setStatusMessage("Zadejte platné číslo (min. 1 sekunda).");
      setTimeout(() => setStatusMessage(""), 3000);
      return;
    }

    try {
      const res = await fetch(
        "http://localhost:3001/api/interval",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ interval: Number(intervalValue) }),
        },
      );

      if (res.ok) {
        setStatusMessage("Interval byl úspěšně změněn!");
        setIntervalValue("");
        setTimeout(() => setStatusMessage(""), 3000);
      } else {
        setStatusMessage("Chyba při odesílání příkazu.");
      }
    } catch (error) {
      setStatusMessage("Nelze se spojit se serverem.");
      console.error(error);
    }
  };

  return (
    <main
      className="min-h-screen p-6 text-white antialiased selection:bg-blue-500/30 pb-20"
      style={{
        background:
          "radial-gradient(circle at top center, #2c2c2e 0%, #000000 100%)",
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      }}
    >
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="text-center pt-10 pb-4">
          <h1 className="text-4xl font-bold tracking-tight text-white/90">
            Řídicí Panel
          </h1>
          <p className="text-[13px] font-medium text-blue-500 uppercase tracking-[0.2em] mt-2">
            Seeed Studio · Xiao ESP32-C6
          </p>
        </header>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-5 relative group rounded-[2.5rem] bg-[#1c1c1e]/60 backdrop-blur-2xl border border-white/5 p-8 flex flex-col items-center justify-center transition-all duration-700">
            <div
              className="relative w-48 h-48 transition-all duration-1000 ease-in-out"
              style={{
                filter: data.isOnline
                  ? "drop-shadow(0 0 30px rgba(52,199,89,0.2))"
                  : "grayscale(1) brightness(0.4)",
                transform: data.isOnline ? "scale(1.05)" : "scale(0.95)",
              }}
            >
              <Image
                src={espPhoto}
                alt="ESP32-C6 board"
                fill
                priority
                style={{ objectFit: "contain" }}
              />
            </div>
            <div className="mt-6 px-4 py-1 rounded-full bg-white/5 border border-white/10">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                Hardwarová revize A
              </span>
            </div>
          </div>
          <div className="md:col-span-7 grid grid-cols-1 gap-5">
            <div className="rounded-[2rem] bg-[#1c1c1e]/60 backdrop-blur-xl border border-white/5 p-6 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-gray-500">Stav</p>
                <h2
                  className={`text-2xl font-semibold ${
                    data.isOnline ? "text-white" : "text-gray-500"
                  }`}
                >
                  {data.isOnline ? "Systém aktivní" : "Odpojeno"}
                </h2>
              </div>
              <div
                className={`w-4 h-4 rounded-full ${
                  data.isOnline
                    ? "bg-[#34c759] shadow-[0_0_15px_#34c759]"
                    : "bg-[#ff3b30]"
                } transition-all duration-500`}
              />
            </div>
            <div className="rounded-[2rem] bg-[#1c1c1e]/60 backdrop-blur-xl border border-white/5 p-6 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-gray-500">
                  Aktuální teplota
                </p>
                <div className="flex items-baseline gap-1">
                  <span className="text-5xl font-bold tracking-tighter text-white">
                    {data.latestTemperature !== null
                      ? data.latestTemperature
                      : "--"}
                  </span>
                  <span className="text-2xl font-medium text-gray-400">°C</span>
                </div>
              </div>
              <div className="w-16 h-16 rounded-2xl bg-blue-500/10 flex items-center justify-center">
                <div className="w-8 h-8 text-blue-500">
                  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                    />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-5">
          {[
            { label: "Minimum", value: stats.min, color: "text-blue-400" },
            { label: "Průměr", value: stats.avg, color: "text-white" },
            { label: "Maximum", value: stats.max, color: "text-red-400" },
          ].map((stat, i) => (
            <div
              key={i}
              className="rounded-[2rem] bg-[#1c1c1e]/40 backdrop-blur-md border border-white/5 p-5 text-center flex flex-col justify-center"
            >
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">
                {stat.label}
              </p>
              <div className="flex items-baseline justify-center gap-1">
                <span className={`text-2xl font-bold ${stat.color}`}>
                  {stat.value}
                </span>
                <span className="text-sm text-gray-500">°C</span>
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-[2.5rem] bg-[#1c1c1e]/60 backdrop-blur-xl border border-white/5 p-8 space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <h3 className="text-lg font-semibold tracking-tight">
              Analýza aktivity
            </h3>
            <div className="flex bg-white/5 p-1 rounded-full border border-white/10">
              {["1h", "12h", "24h"].map((range) => (
                <button
                  key={range}
                  onClick={() => setTimeRange(range)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
                    timeRange === range
                      ? "bg-white/20 text-white shadow-sm"
                      : "text-gray-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.history}>
                <defs>
                  <linearGradient id="colorTemp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#ffffff"
                  strokeOpacity={0.03}
                />
                <XAxis
                  dataKey="time"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#636366", fontSize: 11 }}
                  dy={10}
                />
                <YAxis
                  hide={false}
                  domain={["auto", "auto"]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#636366", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "rgba(28, 28, 30, 0.9)",
                    borderRadius: "16px",
                    border: "1px solid rgba(255,255,255,0.1)",
                    backdropFilter: "blur(10px)",
                  }}
                  itemStyle={{ color: "#fff" }}
                />
                <Area
                  type="monotone"
                  dataKey="temperature"
                  stroke="#007aff"
                  strokeWidth={3}
                  fillOpacity={1}
                  fill="url(#colorTemp)"
                  activeDot={{ r: 6, strokeWidth: 0, fill: "#fff" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-[2.5rem] bg-[#1c1c1e]/60 backdrop-blur-xl border border-white/5 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 w-full sm:w-auto">
            <p className="text-sm font-medium text-white">Nastavení senzoru</p>
            <p className="text-xs text-gray-500">Změna frekvence měření</p>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto bg-black/30 p-1.5 rounded-full border border-white/5">
            <input
              type="number"
              min="1"
              value={intervalValue}
              onChange={(e) => setIntervalValue(e.target.value)}
              placeholder="Sekundy..."
              className="w-full sm:w-32 bg-transparent border-none focus:ring-0 px-4 py-2 text-sm placeholder:text-gray-600 text-center"
            />
            <button
              onClick={handleIntervalSubmit}
              className="bg-white text-black hover:bg-gray-200 active:scale-95 px-6 py-2 rounded-full text-sm font-bold transition-all whitespace-nowrap"
            >
              Uložit
            </button>
          </div>
        </div>
        {statusMessage && (
          <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-[#2c2c2e]/90 backdrop-blur-xl border border-white/10 px-6 py-3 rounded-full text-sm text-white shadow-2xl animate-in fade-in slide-in-from-bottom-4 z-50">
            {statusMessage}
          </div>
        )}
      </div>
    </main>
  );
}
