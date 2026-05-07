// src/routes/patients.routes.js
"use strict";

const express = require("express");
const { sql, getPool } = require("../config/db");
const { authenticate, requireRole } = require("../middleware/authorize");

const router = express.Router();
router.use(authenticate);

// GET /api/patients
// - receptionist: sees all patients
// - doctor: sees only patients they have appointments with
// - patient: sees only themselves
router.get("/", async (req, res, next) => {
  try {
    const pool = await getPool();
    const { userId, role } = req.user;
    let result;

    if (role === "patient") {
      result = await pool.request()
        .input("userId", sql.Int, userId)
        .query(`
          SELECT pt.*, d.Name AS Doctor_Name
          FROM Patient pt
          LEFT JOIN Doctor d ON d.Doctor_ID = pt.Doctor_ID
          WHERE pt.User_ID = @userId
        `);
    } else if (role === "doctor") {
      result = await pool.request()
        .input("userId", sql.Int, userId)
        .query(`
          SELECT pt.*, d.Name AS Doctor_Name
          FROM Patient pt
          LEFT JOIN Doctor d ON d.Doctor_ID = pt.Doctor_ID
          WHERE pt.Patient_ID IN (
              SELECT a.Patient_ID 
              FROM Appointment a
              JOIN Doctor d2 ON d2.Doctor_ID = a.Doctor_ID
              WHERE d2.User_ID = @userId
          )
          ORDER BY pt.Patient_ID DESC
        `);
    } else {
      // receptionist sees all
      result = await pool.request()
        .query(`
          SELECT pt.*, d.Name AS Doctor_Name
          FROM Patient pt
          LEFT JOIN Doctor d ON d.Doctor_ID = pt.Doctor_ID
          ORDER BY pt.Patient_ID DESC
        `);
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
    const { userId, role } = req.user;

    // Patients can only view their own record
    if (role === "patient") {
      const result = await pool.request()
        .input("userId", sql.Int, userId)
        .input("patId",  sql.Int, id)
        .query("SELECT * FROM Patient WHERE Patient_ID = @patId AND User_ID = @userId");
      if (!result.recordset.length)
        return res.status(403).json({ message: "Access denied" });
      return res.json(result.recordset[0]);
    }

    // Doctor: only patients they have appointments with
    if (role === "doctor") {
      const ownerCheck = await pool.request()
        .input("userId", sql.Int, userId)
        .input("patId",  sql.Int, id)
        .query(`
          SELECT 1 FROM Appointment a
          JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
          WHERE a.Patient_ID = @patId AND d.User_ID = @userId
        `);
      if (!ownerCheck.recordset.length)
        return res.status(403).json({ message: "Access denied" });
    }

    const result = await pool.request()
      .input("id", sql.Int, id)
      .query(`
        SELECT pt.*, d.Name AS Doctor_Name
        FROM Patient pt
        LEFT JOIN Doctor d ON d.Doctor_ID = pt.Doctor_ID
        WHERE pt.Patient_ID = @id
      `);

    if (!result.recordset.length)
      return res.status(404).json({ message: "Patient not found" });

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/patients — receptionist only
// Receptionist registers new patients (creates a full account + patient record)
router.post("/", requireRole("receptionist"), async (req, res, next) => {
  try {
    const {
      firstName, lastName, gender, dateOfBirth,
      phone, address, email, medicalHistory, doctorId
    } = req.body;

    if (!firstName || !lastName)
      return res.status(400).json({ message: "firstName and lastName are required" });

    const pool = await getPool();
    const result = await pool.request()
      .input("firstName",      sql.NVarChar(50),  firstName)
      .input("lastName",       sql.NVarChar(50),  lastName)
      .input("gender",         sql.NVarChar(10),  gender         || null)
      .input("dateOfBirth",    sql.Date,          dateOfBirth    || null)
      .input("phone",          sql.NVarChar(20),  phone          || null)
      .input("address",        sql.NVarChar(500), address        || null)
      .input("email",          sql.NVarChar(100), email          || null)
      .input("medicalHistory", sql.NVarChar(4000), medicalHistory || null)
      .input("doctorId",       sql.Int,           doctorId       || null)
      .query(`
        INSERT INTO Patient
          (First_Name, Last_Name, Gender, DateOfBirth, Phone, Address, Email, MedicalHistory, Doctor_ID)
        OUTPUT INSERTED.*
        VALUES
          (@firstName, @lastName, @gender, @dateOfBirth, @phone, @address, @email, @medicalHistory, @doctorId)
      `);

    res.status(201).json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// PUT /api/patients/:id — receptionist only
router.put("/:id", requireRole("receptionist"), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid patient ID" });

    const {
      firstName, lastName, gender, dateOfBirth,
      phone, address, email, medicalHistory, doctorId
    } = req.body;

    if (!firstName || !lastName)
      return res.status(400).json({ message: "firstName and lastName are required" });

    const pool = await getPool();
    const result = await pool.request()
      .input("id",             sql.Int,           id)
      .input("firstName",      sql.NVarChar(50),  firstName)
      .input("lastName",       sql.NVarChar(50),  lastName)
      .input("gender",         sql.NVarChar(10),  gender         || null)
      .input("dateOfBirth",    sql.Date,          dateOfBirth    || null)
      .input("phone",          sql.NVarChar(20),  phone          || null)
      .input("address",        sql.NVarChar(500), address        || null)
      .input("email",          sql.NVarChar(100), email          || null)
      .input("medicalHistory", sql.NVarChar(4000), medicalHistory || null)
      .input("doctorId",       sql.Int,           doctorId       || null)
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
          MedicalHistory = @medicalHistory,
          Doctor_ID      = @doctorId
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

// DELETE /api/patients/:id — receptionist only
router.delete("/:id", requireRole("receptionist"), async (req, res, next) => {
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
