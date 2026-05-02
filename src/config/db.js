// src/config/db.js
"use strict";

const sql = require("mssql");

// Helper: parse boolean env vars safely
const envBool = (key, fallback = false) =>
  process.env[key] !== undefined
    ? process.env[key].trim().toLowerCase() === "true"
    : fallback;

const dbConfig = {
  server:   process.env.DB_SERVER   || "localhost",
  database: process.env.DB_NAME     || "DentalClinicSystem",
  port:     Number(process.env.DB_PORT) || 1433,

  // SQL Server Authentication
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,


  options: {
    // false = no TLS required for local dev
    encrypt: envBool("DB_ENCRYPT", false),
    // true  = skip cert validation on localhost (no valid cert installed)
    trustServerCertificate: envBool("DB_TRUST_SERVER_CERTIFICATE", true),
    // Do NOT set instanceName here — default instance uses TCP 1433 directly
  },

  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000,
  },

  connectionTimeout: 30000,
  requestTimeout:    30000,
};

// Validate required vars at startup — fail fast with a clear message
function validateConfig() {
  const required = ["DB_SERVER", "DB_NAME", "DB_USER", "DB_PASSWORD"];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}\n` +
      `Copy .env.example to .env and fill in all values.`
    );
  }
}

let pool = null;

async function getPool() {
  if (pool && pool.connected) return pool;

  // Close broken pool if any
  if (pool) {
    try { await pool.close(); } catch (_) {}
    pool = null;
  }

  validateConfig();
  pool = await sql.connect(dbConfig);
  return pool;
}

async function closePool() {
  if (pool) {
    await pool.close();
    pool = null;
  }
}

module.exports = { sql, getPool, closePool };