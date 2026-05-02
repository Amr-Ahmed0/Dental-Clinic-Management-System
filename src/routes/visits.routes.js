const express = require("express");
const { sql, getPool } = require("../config/db");

const { authenticate, requireRole } = require("../middleware/authorize");
const router = express.Router();
router.use(authenticate); // All routes require login


// GET /api/visits
router.get("/", async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        v.*,
        a.Patient_ID,
        a.Doctor_ID,
        CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name,
        d.Name AS Doctor_Name
      FROM Visit v
      JOIN Appointment a ON v.Appointment_ID = a.Appointment_ID
      JOIN Patient     p ON a.Patient_ID     = p.Patient_ID
      JOIN Doctor      d ON a.Doctor_ID      = d.Doctor_ID
      ORDER BY v.Visit_ID DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// GET /api/visits/:id
router.get("/:visitId", async (req, res, next) => {
  try {
    const id = parseInt(req.params.visitId);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid visit ID" });

    const pool = await getPool();
    const result = await pool
      .request()
      .input("id", sql.Int, id)
      .query(`
        SELECT
          v.*,
          a.Patient_ID,
          a.Doctor_ID,
          CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name,
          d.Name AS Doctor_Name
        FROM Visit v
        JOIN Appointment a ON v.Appointment_ID = a.Appointment_ID
        JOIN Patient     p ON a.Patient_ID     = p.Patient_ID
        JOIN Doctor      d ON a.Doctor_ID      = d.Doctor_ID
        WHERE v.Visit_ID = @id
      `);

    if (!result.recordset.length)
      return res.status(404).json({ message: "Visit not found" });

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/visits
router.post("/", async (req, res, next) => {
  try {
    const { appointmentId, diagnosis, notes, visitDate } = req.body;

    if (!appointmentId || !visitDate)
      return res.status(400).json({ message: "appointmentId and visitDate are required" });

    const pool = await getPool();
    const result = await pool
      .request()
      .input("appointmentId", sql.Int,  appointmentId)
      .input("diagnosis",     sql.Text, diagnosis || null)
      .input("notes",         sql.Text, notes     || null)
      .input("visitDate",     sql.Date, visitDate)
      .query(`
        INSERT INTO Visit (Appointment_ID, Diagnosis, Notes, Visit_Date)
        OUTPUT INSERTED.*
        VALUES (@appointmentId, @diagnosis, @notes, @visitDate)
      `);

    res.status(201).json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/visits/:visitId/treatments  — add treatment to a visit
router.post("/:visitId/treatments", async (req, res, next) => {
  try {
    const visitId = parseInt(req.params.visitId);
    if (isNaN(visitId)) return res.status(400).json({ message: "Invalid visit ID" });

    const { treatmentId, quantity } = req.body;

    if (!treatmentId)
      return res.status(400).json({ message: "treatmentId is required" });

    const pool = await getPool();
    const result = await pool
      .request()
      .input("visitId",     sql.Int, visitId)
      .input("treatmentId", sql.Int, treatmentId)
      .input("quantity",    sql.Int, quantity || 1)
      .query(`
        INSERT INTO Visit_Treatment (Visit_ID, Treatment_ID, Quantity)
        OUTPUT INSERTED.*
        VALUES (@visitId, @treatmentId, @quantity)
      `);

    res.status(201).json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// GET /api/visits/:visitId/treatments  — list treatments of a visit
router.get("/:visitId/treatments", async (req, res, next) => {
  try {
    const visitId = parseInt(req.params.visitId);
    if (isNaN(visitId)) return res.status(400).json({ message: "Invalid visit ID" });

    const pool = await getPool();
    const result = await pool
      .request()
      .input("visitId", sql.Int, visitId)
      .query(`
        SELECT
          vt.*,
          t.Treatment_Name,
          t.Description,
          t.Cost,
          (t.Cost * vt.Quantity) AS Total_Cost
        FROM Visit_Treatment vt
        JOIN Treatment t ON vt.Treatment_ID = t.Treatment_ID
        WHERE vt.Visit_ID = @visitId
      `);

    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
