require("dotenv").config();
const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.WEATHERAPI_KEY;

app.use(express.static(path.join(__dirname, "public")));

app.get("/api/weather", async (req, res) => {
  if (!API_KEY) {
    return res.status(503).json({ error: { message: "Weather API key is not configured. Add WEATHERAPI_KEY to your .env file." } });
  }
  const q = String(req.query.q || "").trim();
  if (!q) return res.status(400).json({ error: { message: "Please provide a city or coordinates." } });

  const params = new URLSearchParams({
    key: API_KEY,
    q,
    days: "5",
    aqi: "yes",
    alerts: "yes"
  });

  try {
    const upstream = await fetch(`https://api.weatherapi.com/v1/forecast.json?${params}`);
    const body = await upstream.json();
    res.status(upstream.status).json(body);
  } catch (error) {
    res.status(502).json({ error: { message: "Unable to reach the weather provider. Please try again." } });
  }
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => {
  console.log(`WeatherWise running at http://localhost:${PORT}`);
});
