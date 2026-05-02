const express = require("express");
const { getPool } = require("../config/db");

const { authenticate, requireRole } = require("../middleware/authorize");
const router = express.Router();
router.use(authenticate); // All routes require login


// GET /api/dashboard/stats
router.get("/stats", async (req, res, next) => {
  try {
    const pool = await getPool();

    const [patients, doctors, appointments, visits, invoices, revenue] = await Promise.all([
      pool.request().query("SELECT COUNT(*) AS count FROM Patient"),
      pool.request().query("SELECT COUNT(*) AS count FROM Doctor"),
      pool.request().query("SELECT COUNT(*) AS count FROM Appointment"),
      pool.request().query("SELECT COUNT(*) AS count FROM Visit"),
      pool.request().query("SELECT COUNT(*) AS count FROM Invoice"),
      pool.request().query(
        "SELECT ISNULL(SUM(Final_Amount), 0) AS totalRevenue FROM Invoice WHERE Status = 'Paid'"
      ),
    ]);

    res.json({
      totalPatients:     patients.recordset[0].count,
      totalDoctors:      doctors.recordset[0].count,
      totalAppointments: appointments.recordset[0].count,
      totalVisits:       visits.recordset[0].count,
      totalInvoices:     invoices.recordset[0].count,
      totalRevenue:      revenue.recordset[0].totalRevenue,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/dashboard/appointments-with-names
router.get("/appointments-with-names", async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT TOP 50
        a.Appointment_ID,
        CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name,
        d.Name AS Doctor_Name,
        a.AppointmentDate,
        a.Appointment_Time,
        a.Status
      FROM Appointment a
      JOIN Patient p ON a.Patient_ID = p.Patient_ID
      JOIN Doctor  d ON a.Doctor_ID  = d.Doctor_ID
      ORDER BY a.AppointmentDate DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// GET /api/dashboard/today-appointments
router.get("/today-appointments", async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        a.Appointment_ID,
        CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name,
        d.Name AS Doctor_Name,
        a.Appointment_Time,
        a.Status,
        a.Reason
      FROM Appointment a
      JOIN Patient p ON a.Patient_ID = p.Patient_ID
      JOIN Doctor  d ON a.Doctor_ID  = d.Doctor_ID
      WHERE CAST(a.AppointmentDate AS DATE) = CAST(GETDATE() AS DATE)
      ORDER BY a.Appointment_Time
    `);
    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
