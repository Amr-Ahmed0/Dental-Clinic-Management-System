require("dotenv").config();
const express = require("express");
const cors    = require("cors");
const routes  = require("./routes");           // ← points to src/routes/index.js
const errorHandler = require("./middleware/errorHandler");

const app = express();

// ── Middleware ───────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Serve frontend static files ──────────────────────────────
const path = require("path");
app.use(express.static(path.join(__dirname, "..", "Frontend")));

// ── Health check ─────────────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", message: "Dental clinic API is running" });
});

// ── API routes ───────────────────────────────────────────────
app.use("/api", routes);

// ── 404 handler ──────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// ── Error handler (must be last) ─────────────────────────────
app.use(errorHandler);

module.exports = app;
