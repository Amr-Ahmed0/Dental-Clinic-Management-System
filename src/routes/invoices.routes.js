// src/routes/invoices.routes.js
"use strict";

const express = require("express");
const { sql, getPool } = require("../config/db");
const { authenticate, requireRole } = require("../middleware/authorize");

const router = express.Router();
router.use(authenticate);

const VALID_STATUSES = ["Paid", "Unpaid", "Cancelled", "Partial"];

// GET /api/invoices — patient sees own; receptionist sees all; doctor blocked
router.get("/", async (req, res, next) => {
  try {
    const pool = await getPool();
    const { userId, role } = req.user;

    // Doctor cannot access invoices
    if (role === "doctor") return res.json([]);

    let result;
    if (role === "patient") {
      result = await pool.request()
        .input("userId", sql.Int, userId)
        .query(`
          SELECT
            i.*,
            CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name
          FROM Invoice i
          JOIN Visit       v ON i.Visit_ID      = v.Visit_ID
          JOIN Appointment a ON v.Appointment_ID = a.Appointment_ID
          JOIN Patient     p ON a.Patient_ID     = p.Patient_ID
          WHERE p.User_ID = @userId
          ORDER BY i.Invoice_ID DESC
        `);
    } else {
      // receptionist
      result = await pool.request().query(`
        SELECT
          i.*,
          CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name
        FROM Invoice i
        JOIN Visit       v ON i.Visit_ID      = v.Visit_ID
        JOIN Appointment a ON v.Appointment_ID = a.Appointment_ID
        JOIN Patient     p ON a.Patient_ID     = p.Patient_ID
        ORDER BY i.Invoice_ID DESC
      `);
    }

    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// GET /api/invoices/:id
router.get("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid invoice ID" });

    const pool = await getPool();
    const { userId, role } = req.user;

    if (role === "doctor") return res.status(403).json({ message: "Access denied" });

    const result = await pool.request()
      .input("id", sql.Int, id)
      .query(`
        SELECT
          i.*,
          CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name
        FROM Invoice i
        JOIN Visit       v ON i.Visit_ID      = v.Visit_ID
        JOIN Appointment a ON v.Appointment_ID = a.Appointment_ID
        JOIN Patient     p ON a.Patient_ID     = p.Patient_ID
        WHERE i.Invoice_ID = @id
      `);

    if (!result.recordset.length)
      return res.status(404).json({ message: "Invoice not found" });

    // Patient can only view their own invoices
    if (role === "patient") {
      const check = await pool.request()
        .input("userId", sql.Int, userId)
        .input("invId",  sql.Int, id)
        .query(`
          SELECT 1 FROM Invoice i
          JOIN Visit       v ON i.Visit_ID      = v.Visit_ID
          JOIN Appointment a ON v.Appointment_ID = a.Appointment_ID
          JOIN Patient     p ON a.Patient_ID     = p.Patient_ID
          WHERE i.Invoice_ID = @invId AND p.User_ID = @userId
        `);
      if (!check.recordset.length)
        return res.status(403).json({ message: "Access denied" });
    }

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/invoices — receptionist only (clinical billing)
router.post("/", requireRole("receptionist"), async (req, res, next) => {
  try {
    const { visitId, totalAmount, discount, finalAmount, status } = req.body;

    if (!visitId || totalAmount === undefined || finalAmount === undefined)
      return res.status(400).json({ message: "visitId, totalAmount, and finalAmount are required" });

    const resolvedStatus = VALID_STATUSES.includes(status) ? status : "Unpaid";

    const pool = await getPool();
    const result = await pool.request()
      .input("visitId",     sql.Int,           visitId)
      .input("totalAmount", sql.Decimal(10, 2), parseFloat(totalAmount))
      .input("discount",    sql.Decimal(10, 2), parseFloat(discount || 0))
      .input("finalAmount", sql.Decimal(10, 2), parseFloat(finalAmount))
      .input("status",      sql.NVarChar(20),   resolvedStatus)
      .query(`
        INSERT INTO Invoice (Visit_ID, Total_Amount, Discount, Final_Amount, Status)
        OUTPUT INSERTED.*
        VALUES (@visitId, @totalAmount, @discount, @finalAmount, @status)
      `);

    res.status(201).json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// PUT /api/invoices/:id — receptionist only
router.put("/:id", requireRole("receptionist"), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid invoice ID" });

    const { totalAmount, discount, finalAmount, status } = req.body;
    const resolvedStatus = VALID_STATUSES.includes(status) ? status : "Unpaid";

    const pool = await getPool();
    const result = await pool.request()
      .input("id",          sql.Int,           id)
      .input("totalAmount", sql.Decimal(10, 2), parseFloat(totalAmount))
      .input("discount",    sql.Decimal(10, 2), parseFloat(discount || 0))
      .input("finalAmount", sql.Decimal(10, 2), parseFloat(finalAmount))
      .input("status",      sql.NVarChar(20),   resolvedStatus)
      .query(`
        UPDATE Invoice
        SET
          Total_Amount = @totalAmount,
          Discount     = @discount,
          Final_Amount = @finalAmount,
          Status       = @status
        OUTPUT INSERTED.*
        WHERE Invoice_ID = @id
      `);

    if (!result.recordset.length)
      return res.status(404).json({ message: "Invoice not found" });

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/invoices/:id — receptionist only
router.delete("/:id", requireRole("receptionist"), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid invoice ID" });

    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, id)
      .query("DELETE FROM Invoice OUTPUT DELETED.Invoice_ID WHERE Invoice_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "Invoice not found" });

    res.json({ message: "Invoice deleted successfully" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
