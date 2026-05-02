const express = require("express");
const { sql, getPool } = require("../config/db");

const { authenticate, requireRole } = require("../middleware/authorize");
const router = express.Router();
router.use(authenticate); // All routes require login


const VALID_STATUSES = ["Scheduled", "Confirmed", "Completed", "Cancelled", "No-Show"];

// GET /api/appointments
router.get("/", async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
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
      ORDER BY a.AppointmentDate DESC, a.Appointment_Time DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// GET /api/appointments/:id
router.get("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid appointment ID" });

    const pool = await getPool();
    const result = await pool
      .request()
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

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/appointments
router.post("/", async (req, res, next) => {
  try {
    const { patientId, doctorId, appointmentDate, appointmentTime, status, reason } = req.body;

    if (!patientId || !doctorId || !appointmentDate || !appointmentTime)
      return res.status(400).json({
        message: "patientId, doctorId, appointmentDate, and appointmentTime are required",
      });

    const resolvedStatus = VALID_STATUSES.includes(status) ? status : "Scheduled";

    const pool = await getPool();
    const result = await pool
      .request()
      .input("patientId",       sql.Int,        patientId)
      .input("doctorId",        sql.Int,        doctorId)
      .input("appointmentDate", sql.Date,       appointmentDate)
      .input("appointmentTime", sql.VarChar(8), appointmentTime)
      .input("status",          sql.VarChar(20),resolvedStatus)
      .input("reason",          sql.Text,       reason || null)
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

// PUT /api/appointments/:id
router.put("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid appointment ID" });

    const { patientId, doctorId, appointmentDate, appointmentTime, status, reason } = req.body;

    const resolvedStatus = VALID_STATUSES.includes(status) ? status : "Scheduled";

    const pool = await getPool();
    const result = await pool
      .request()
      .input("id",              sql.Int,        id)
      .input("patientId",       sql.Int,        patientId)
      .input("doctorId",        sql.Int,        doctorId)
      .input("appointmentDate", sql.Date,       appointmentDate)
      .input("appointmentTime", sql.VarChar(8), appointmentTime)
      .input("status",          sql.VarChar(20),resolvedStatus)
      .input("reason",          sql.Text,       reason || null)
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

// DELETE /api/appointments/:id
router.delete("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid appointment ID" });

    const pool = await getPool();
    const result = await pool
      .request()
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
