// src/routes/dashboard.routes.js
"use strict";

const express = require("express");
const { sql, getPool } = require("../config/db");
const { authenticate } = require("../middleware/authorize");

const router = express.Router();
router.use(authenticate); // All routes require login

// GET /api/dashboard/stats — role-based
router.get("/stats", async (req, res, next) => {
  try {
    const pool   = await getPool();
    const { userId, role } = req.user;

    if (role === "receptionist") {
      // Receptionist sees: Total Patients, Today's Appointments, Unpaid Invoices, Total Revenue
      const [patients, todayAppts, unpaidInvoices, totalRevenue] = await Promise.all([
        pool.request().query("SELECT COUNT(*) AS count FROM Patient"),
        pool.request().query(
          "SELECT COUNT(*) AS count FROM Appointment WHERE CAST(AppointmentDate AS DATE) = CAST(GETDATE() AS DATE)"
        ),
        pool.request().query(
          "SELECT COUNT(*) AS count FROM Invoice WHERE Status IN ('Unpaid','Partial')"
        ),
        pool.request().query(
          "SELECT ISNULL(SUM(Amount), 0) AS total FROM Payment"
        ),
      ]);
      return res.json({
        totalPatients:      patients.recordset[0].count,
        todayAppointments:  todayAppts.recordset[0].count,
        unpaidInvoices:     unpaidInvoices.recordset[0].count,
        totalRevenue:       totalRevenue.recordset[0].total,
      });
    }

    if (role === "doctor") {
      // Doctor sees: Total Patients (own), Total Doctors, My Appointments, Today's Appointments (own)
      const [totalPatients, totalDoctors, myAppointments, todayAppointments] = await Promise.all([
        pool.request()
          .input("userId", sql.Int, userId)
          .query(`
            SELECT COUNT(DISTINCT a.Patient_ID) AS count
            FROM Appointment a
            JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
            WHERE d.User_ID = @userId
          `),
        pool.request().query("SELECT COUNT(*) AS count FROM Doctor"),
        pool.request()
          .input("userId", sql.Int, userId)
          .query(`
            SELECT COUNT(*) AS count
            FROM Appointment a
            JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
            WHERE d.User_ID = @userId
          `),
        pool.request()
          .input("userId", sql.Int, userId)
          .query(`
            SELECT COUNT(*) AS count
            FROM Appointment a
            JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
            WHERE d.User_ID = @userId
              AND CAST(a.AppointmentDate AS DATE) = CAST(GETDATE() AS DATE)
          `),
      ]);
      return res.json({
        totalPatients:     totalPatients.recordset[0].count,
        totalDoctors:      totalDoctors.recordset[0].count,
        myAppointments:    myAppointments.recordset[0].count,
        todayAppointments: todayAppointments.recordset[0].count,
      });
    }

    if (role === "patient") {
      // Patient sees: Total Doctors, My Outstanding Balance, My Upcoming Appointments
      const [totalDoctors, balance, upcomingAppts] = await Promise.all([
        pool.request().query("SELECT COUNT(*) AS count FROM Doctor"),
        pool.request()
          .input("userId", sql.Int, userId)
          .query(`
            SELECT ISNULL(SUM(i.Final_Amount) - ISNULL(SUM(pay.Amount),0), 0) AS balance
            FROM Patient pt
            JOIN Appointment a  ON a.Patient_ID      = pt.Patient_ID
            JOIN Visit       v  ON v.Appointment_ID  = a.Appointment_ID
            JOIN Invoice     i  ON i.Visit_ID        = v.Visit_ID
            LEFT JOIN Payment pay ON pay.Invoice_ID  = i.Invoice_ID
            WHERE pt.User_ID = @userId AND i.Status != 'Paid'
          `),
        pool.request()
          .input("userId", sql.Int, userId)
          .query(`
            SELECT COUNT(*) AS count
            FROM Appointment a
            JOIN Patient pt ON pt.Patient_ID = a.Patient_ID
            WHERE pt.User_ID = @userId
              AND CAST(a.AppointmentDate AS DATE) >= CAST(GETDATE() AS DATE)
              AND a.Status NOT IN ('Cancelled','No-Show')
          `),
      ]);
      return res.json({
        totalDoctors:         totalDoctors.recordset[0].count,
        outstandingBalance:   balance.recordset[0].balance,
        upcomingAppointments: upcomingAppts.recordset[0].count,
      });
    }

    // Fallback
    res.json({});
  } catch (err) {
    next(err);
  }
});

// GET /api/dashboard/today-appointments — role-filtered
router.get("/today-appointments", async (req, res, next) => {
  try {
    const pool = await getPool();
    const { userId, role } = req.user;
    let result;

    if (role === "doctor") {
      result = await pool.request()
        .input("userId", sql.Int, userId)
        .query(`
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
            AND d.User_ID = @userId
          ORDER BY a.Appointment_Time
        `);
    } else if (role === "patient") {
      result = await pool.request()
        .input("userId", sql.Int, userId)
        .query(`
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
            AND p.User_ID = @userId
          ORDER BY a.Appointment_Time
        `);
    } else {
      // receptionist sees all
      result = await pool.request().query(`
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
    }

    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// GET /api/dashboard/appointments-with-names — receptionist/doctor filtered
router.get("/appointments-with-names", async (req, res, next) => {
  try {
    const pool = await getPool();
    const { userId, role } = req.user;
    let result;

    if (role === "doctor") {
      result = await pool.request()
        .input("userId", sql.Int, userId)
        .query(`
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
          WHERE d.User_ID = @userId
          ORDER BY a.AppointmentDate DESC
        `);
    } else if (role === "patient") {
      result = await pool.request()
        .input("userId", sql.Int, userId)
        .query(`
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
          WHERE p.User_ID = @userId
          ORDER BY a.AppointmentDate DESC
        `);
    } else {
      result = await pool.request().query(`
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
    }

    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
