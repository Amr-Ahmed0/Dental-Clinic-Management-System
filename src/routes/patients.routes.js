// src/routes/patients.routes.js
"use strict";

const express = require("express");
const { sql, getPool } = require("../config/db");
const { authenticate, requireRole } = require("../middleware/authorize");

const router = express.Router();

// All patient routes require authentication
router.use(authenticate);

// GET /api/patients — admin & doctor see all; patient sees only themselves
router.get("/", async (req, res, next) => {
  try {
    const pool = await getPool();
    let result;
    if (req.user.role === "patient") {
      // Patient sees only their own Patient record (matched by email)
      result = await pool.request()
        .input("userId", sql.Int, req.user.userId)
        .query(`
          SELECT pt.* FROM Patient pt
          JOIN SystemUser su ON su.Email = pt.Email
          WHERE su.User_ID = @userId
        `);
    } else {
      result = await pool.request()
        .query("SELECT * FROM Patient ORDER BY Patient_ID DESC");
    }
    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// GET /api/patients/:id
router.get("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid patient ID" });

    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, id)
      .query("SELECT * FROM Patient WHERE Patient_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "Patient not found" });

    // Patients can only view their own record
    if (req.user.role === "patient") {
      const ownerCheck = await pool.request()
        .input("userId", sql.Int, req.user.userId)
        .input("patId",  sql.Int, id)
        .query(`
          SELECT 1 FROM Patient pt
          JOIN SystemUser su ON su.Email = pt.Email
          WHERE pt.Patient_ID = @patId AND su.User_ID = @userId
        `);
      if (!ownerCheck.recordset.length)
        return res.status(403).json({ message: "Access denied" });
    }

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/patients — admin only
router.post("/", requireRole("admin"), async (req, res, next) => {
  try {
    const {
      firstName, lastName, gender, dateOfBirth,
      phone, address, email, medicalHistory,
    } = req.body;

    if (!firstName || !lastName)
      return res.status(400).json({ message: "firstName and lastName are required" });

    const pool = await getPool();
    const result = await pool.request()
      .input("firstName",      sql.VarChar(50),  firstName)
      .input("lastName",       sql.VarChar(50),  lastName)
      .input("gender",         sql.VarChar(10),  gender         || null)
      .input("dateOfBirth",    sql.Date,          dateOfBirth    || null)
      .input("phone",          sql.VarChar(20),  phone          || null)
      .input("address",        sql.Text,          address        || null)
      .input("email",          sql.VarChar(100), email          || null)
      .input("medicalHistory", sql.Text,          medicalHistory || null)
      .query(`
        INSERT INTO Patient
          (First_Name, Last_Name, Gender, DateOfBirth, Phone, Address, Email, MedicalHistory)
        OUTPUT INSERTED.*
        VALUES
          (@firstName, @lastName, @gender, @dateOfBirth, @phone, @address, @email, @medicalHistory)
      `);

    res.status(201).json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// PUT /api/patients/:id — admin only
router.put("/:id", requireRole("admin"), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid patient ID" });

    const {
      firstName, lastName, gender, dateOfBirth,
      phone, address, email, medicalHistory,
    } = req.body;

    if (!firstName || !lastName)
      return res.status(400).json({ message: "firstName and lastName are required" });

    const pool = await getPool();
    const result = await pool.request()
      .input("id",             sql.Int,           id)
      .input("firstName",      sql.VarChar(50),  firstName)
      .input("lastName",       sql.VarChar(50),  lastName)
      .input("gender",         sql.VarChar(10),  gender         || null)
      .input("dateOfBirth",    sql.Date,          dateOfBirth    || null)
      .input("phone",          sql.VarChar(20),  phone          || null)
      .input("address",        sql.Text,          address        || null)
      .input("email",          sql.VarChar(100), email          || null)
      .input("medicalHistory", sql.Text,          medicalHistory || null)
      .query(`
        UPDATE Patient
        SET
          First_Name     = @firstName,
          Last_Name      = @lastName,
          Gender         = @gender,
          DateOfBirth    = @dateOfBirth,
          Phone          = @phone,
          Address        = @address,
          Email          = @email,
          MedicalHistory = @medicalHistory
        OUTPUT INSERTED.*
        WHERE Patient_ID = @id
      `);

    if (!result.recordset.length)
      return res.status(404).json({ message: "Patient not found" });

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/patients/:id — admin only
router.delete("/:id", requireRole("admin"), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid patient ID" });

    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, id)
      .query("DELETE FROM Patient OUTPUT DELETED.Patient_ID WHERE Patient_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "Patient not found" });

    res.json({ message: "Patient deleted successfully" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
