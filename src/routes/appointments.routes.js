// src/routes/appointments.routes.js
"use strict";

const express = require("express");
const { sql, getPool } = require("../config/db");
const { authenticate, requireRole } = require("../middleware/authorize");

const router = express.Router();
router.use(authenticate);

const VALID_STATUSES = ["Scheduled", "Confirmed", "Completed", "Cancelled", "No-Show"];

// GET /api/appointments — role-filtered
// - receptionist: all appointments
// - doctor: only their own appointments
// - patient: only their own appointments
router.get("/", async (req, res, next) => {
  try {
    const pool = await getPool();
    const { userId, role } = req.user;
    let result;

    const BASE_SELECT = `
      SELECT
        a.Appointment_ID,
        a.Patient_ID,
        a.Doctor_ID,
        a.AppointmentDate,
        a.Appointment_Time,
        a.Status,
        a.Reason,
        p.First_Name,
        p.Last_Name,
        CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name,
        d.Name AS Doctor_Name
      FROM Appointment a
      JOIN Patient p ON a.Patient_ID = p.Patient_ID
      JOIN Doctor  d ON a.Doctor_ID  = d.Doctor_ID
    `;

    if (role === "doctor") {
      result = await pool.request()
        .input("userId", sql.Int, userId)
        .query(BASE_SELECT + `
          WHERE d.User_ID = @userId
          ORDER BY a.AppointmentDate DESC, a.Appointment_Time DESC
        `);
    } else if (role === "patient") {
      result = await pool.request()
        .input("userId", sql.Int, userId)
        .query(BASE_SELECT + `
          WHERE p.User_ID = @userId
          ORDER BY a.AppointmentDate DESC, a.Appointment_Time DESC
        `);
    } else {
      // receptionist sees all
      result = await pool.request().query(
        BASE_SELECT + "ORDER BY a.AppointmentDate DESC, a.Appointment_Time DESC"
      );
    }

    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// GET /api/appointments/:id — role-checked
router.get("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid appointment ID" });

    const pool = await getPool();
    const { userId, role } = req.user;

    const result = await pool.request()
      .input("id", sql.Int, id)
      .query(`
        SELECT
          a.*,
          CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name,
          d.Name AS Doctor_Name
        FROM Appointment a
        JOIN Patient p ON a.Patient_ID = p.Patient_ID
        JOIN Doctor  d ON a.Doctor_ID  = d.Doctor_ID
        WHERE a.Appointment_ID = @id
      `);

    if (!result.recordset.length)
      return res.status(404).json({ message: "Appointment not found" });

    const appt = result.recordset[0];

    // Doctors can only see their own appointments
    if (role === "doctor") {
      const check = await pool.request()
        .input("userId", sql.Int, userId)
        .input("apptId",  sql.Int, id)
        .query("SELECT 1 FROM Appointment a JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID WHERE a.Appointment_ID = @apptId AND d.User_ID = @userId");
      if (!check.recordset.length)
        return res.status(403).json({ message: "Access denied" });
    }

    // Patients can only see their own appointments
    if (role === "patient") {
      const check = await pool.request()
        .input("userId", sql.Int, userId)
        .input("apptId",  sql.Int, id)
        .query("SELECT 1 FROM Appointment a JOIN Patient p ON p.Patient_ID = a.Patient_ID WHERE a.Appointment_ID = @apptId AND p.User_ID = @userId");
      if (!check.recordset.length)
        return res.status(403).json({ message: "Access denied" });
    }

    res.json(appt);
  } catch (err) {
    next(err);
  }
});

// POST /api/appointments — receptionist, doctor, or patient
router.post("/", requireRole("receptionist", "doctor", "patient"), async (req, res, next) => {
  try {
    const { userId, role } = req.user;
    let { patientId, doctorId, appointmentDate, appointmentTime, status, reason } = req.body;

    if (!doctorId || !appointmentDate || !appointmentTime)
      return res.status(400).json({
        message: "doctorId, appointmentDate, and appointmentTime are required",
      });

    const pool = await getPool();

    // Patient can only book for themselves
    if (role === "patient") {
      const patResult = await pool.request()
        .input("userId", sql.Int, userId)
        .query("SELECT Patient_ID FROM Patient WHERE User_ID = @userId");
      if (!patResult.recordset.length)
        return res.status(404).json({ message: "Patient profile not found for this account" });
      patientId = patResult.recordset[0].Patient_ID;
    } else {
      // receptionist or doctor — patientId must be provided
      if (!patientId)
        return res.status(400).json({ message: "patientId is required" });
    }

    const resolvedStatus = VALID_STATUSES.includes(status) ? status : "Scheduled";

    const result = await pool.request()
      .input("patientId",       sql.Int,         patientId)
      .input("doctorId",        sql.Int,         doctorId)
      .input("appointmentDate", sql.Date,        appointmentDate)
      .input("appointmentTime", sql.NVarChar(8), appointmentTime)
      .input("status",          sql.NVarChar(20),resolvedStatus)
      .input("reason",          sql.NVarChar(500), reason || null)
      .query(`
        INSERT INTO Appointment
          (Patient_ID, Doctor_ID, AppointmentDate, Appointment_Time, Status, Reason)
        OUTPUT INSERTED.*
        VALUES
          (@patientId, @doctorId, @appointmentDate, @appointmentTime, @status, @reason)
      `);

    res.status(201).json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// PUT /api/appointments/:id — receptionist or doctor (own only)
router.put("/:id", requireRole("receptionist", "doctor"), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid appointment ID" });

    const { userId, role } = req.user;
    const pool = await getPool();

    // Doctor may only update their own appointments
    if (role === "doctor") {
      const check = await pool.request()
        .input("userId", sql.Int, userId)
        .input("apptId",  sql.Int, id)
        .query("SELECT 1 FROM Appointment a JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID WHERE a.Appointment_ID = @apptId AND d.User_ID = @userId");
      if (!check.recordset.length)
        return res.status(403).json({ message: "Access denied" });
    }

    const { patientId, doctorId, appointmentDate, appointmentTime, status, reason } = req.body;
    const resolvedStatus = VALID_STATUSES.includes(status) ? status : "Scheduled";

    const result = await pool.request()
      .input("id",              sql.Int,         id)
      .input("patientId",       sql.Int,         patientId)
      .input("doctorId",        sql.Int,         doctorId)
      .input("appointmentDate", sql.Date,        appointmentDate)
      .input("appointmentTime", sql.NVarChar(8), appointmentTime)
      .input("status",          sql.NVarChar(20),resolvedStatus)
      .input("reason",          sql.NVarChar(500), reason || null)
      .query(`
        UPDATE Appointment
        SET
          Patient_ID       = @patientId,
          Doctor_ID        = @doctorId,
          AppointmentDate  = @appointmentDate,
          Appointment_Time = @appointmentTime,
          Status           = @status,
          Reason           = @reason
        OUTPUT INSERTED.*
        WHERE Appointment_ID = @id
      `);

    if (!result.recordset.length)
      return res.status(404).json({ message: "Appointment not found" });

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/appointments/:id — receptionist only
router.delete("/:id", requireRole("receptionist"), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid appointment ID" });

    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, id)
      .query("DELETE FROM Appointment OUTPUT DELETED.Appointment_ID WHERE Appointment_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "Appointment not found" });

    res.json({ message: "Appointment deleted successfully" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
