// src/routes/doctors.routes.js
"use strict";

const express = require("express");
const { sql, getPool } = require("../config/db");
const { authenticate, requireRole } = require("../middleware/authorize");

const router = express.Router();
router.use(authenticate);

// GET /api/doctors — all authenticated roles can list doctors
router.get("/", async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .query("SELECT * FROM Doctor ORDER BY Doctor_ID DESC");
    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// GET /api/doctors/:id — all authenticated roles
router.get("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid doctor ID" });

    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, id)
      .query("SELECT * FROM Doctor WHERE Doctor_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "Doctor not found" });

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/doctors — receptionist only (clinical admin task)
router.post("/", requireRole("receptionist"), async (req, res, next) => {
  try {
    const { name, specialty, phone, email, workingHours } = req.body;

    if (!name)
      return res.status(400).json({ message: "name is required" });

    const pool = await getPool();
    const result = await pool.request()
      .input("name",         sql.NVarChar(100), name)
      .input("specialty",    sql.NVarChar(100), specialty    || null)
      .input("phone",        sql.NVarChar(20),  phone        || null)
      .input("email",        sql.NVarChar(100), email        || null)
      .input("workingHours", sql.NVarChar(100), workingHours || null)
      .query(`
        INSERT INTO Doctor (Name, Specialty, Phone, Email, WorkingHours)
        OUTPUT INSERTED.*
        VALUES (@name, @specialty, @phone, @email, @workingHours)
      `);

    res.status(201).json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// PUT /api/doctors/:id — receptionist only
router.put("/:id", requireRole("receptionist"), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid doctor ID" });

    const { name, specialty, phone, email, workingHours } = req.body;
    if (!name)
      return res.status(400).json({ message: "name is required" });

    const pool = await getPool();
    const result = await pool.request()
      .input("id",           sql.Int,           id)
      .input("name",         sql.NVarChar(100), name)
      .input("specialty",    sql.NVarChar(100), specialty    || null)
      .input("phone",        sql.NVarChar(20),  phone        || null)
      .input("email",        sql.NVarChar(100), email        || null)
      .input("workingHours", sql.NVarChar(100), workingHours || null)
      .query(`
        UPDATE Doctor
        SET
          Name         = @name,
          Specialty    = @specialty,
          Phone        = @phone,
          Email        = @email,
          WorkingHours = @workingHours
        OUTPUT INSERTED.*
        WHERE Doctor_ID = @id
      `);

    if (!result.recordset.length)
      return res.status(404).json({ message: "Doctor not found" });

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/doctors/:id — receptionist only
router.delete("/:id", requireRole("receptionist"), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid doctor ID" });

    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, id)
      .query("DELETE FROM Doctor OUTPUT DELETED.Doctor_ID WHERE Doctor_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "Doctor not found" });

    res.json({ message: "Doctor deleted successfully" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
