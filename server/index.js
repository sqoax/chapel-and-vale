import dotenv from "dotenv";
import express from "express";
import { getFund, getHistory } from "./fund.js";

dotenv.config({ path: ".env.local" });

const app = express();
const port = Number(process.env.API_PORT || 8787);
const allowedOrigins = new Set([
  "http://localhost:5173",
  "https://chapelandvale.com",
  "https://www.chapelandvale.com",
]);

app.disable("x-powered-by");
app.use((request, response, next) => {
  const origin = request.get("Origin");
  if (origin && allowedOrigins.has(origin)) {
    response.set("Access-Control-Allow-Origin", origin);
    response.set("Vary", "Origin");
  }
  next();
});

app.get("/api/fund", async (_request, response) => {
  try {
    response.set("Cache-Control", "no-store").json(await getFund());
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Unable to calculate the fund value.";
    console.error(`Fund refresh failed: ${message}`);
    response.status(502).set("Cache-Control", "no-store").json({ error: message });
  }
});

app.get("/api/history", (_request, response) => {
  response.set("Cache-Control", "no-store").json(getHistory());
});

app.listen(port, () => {
  console.log(`Chapel & Vale market-data API is running at http://localhost:${port}`);
});
