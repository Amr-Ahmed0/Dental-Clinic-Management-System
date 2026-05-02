// src/routes/payments.routes.js
"use strict";

const express = require("express");
const { sql, getPool } = require("../config/db");
const { authenticate, requireRole } = require("../middleware/authorize");

const router = express.Router();

const VALID_METHODS = ["Cash", "Card", "Insurance", "Bank Transfer", "Online"];

// ─── Shared SELECT columns (no Created_At) ───────────────────────────────────
const PAYMENT_SELECT = `
  SELECT
    pay.Payment_ID,
    pay.Invoice_ID,
    CONVERT(varchar(10), pay.Payment_Date, 23) AS Payment_Date,
    pay.Amount,
    pay.Payment_Method,
    pay.Notes,
    i.Status        AS Invoice_Status,
    i.Final_Amount  AS Invoice_Amount,
    CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name
  FROM Payment pay
  JOIN Invoice     i  ON pay.Invoice_ID    = i.Invoice_ID
  JOIN Visit       v  ON i.Visit_ID        = v.Visit_ID
  JOIN Appointment a  ON v.Appointment_ID  = a.Appointment_ID
  JOIN Patient     p  ON a.Patient_ID      = p.Patient_ID
`;

// ─── GET /api/payments ────────────────────────────────────────────────────────
router.get("/", authenticate, async (req, res, next) => {
  try {
    const pool    = await getPool();
    const request = pool.request();
    let query     = PAYMENT_SELECT;

    if (req.user.role === "patient") {
      query += `
        JOIN SystemUser su ON su.Email = p.Email
        WHERE su.User_ID = @userId
      `;
      request.input("userId", sql.Int, req.user.userId);
    }

    query += " ORDER BY pay.Payment_ID DESC";

    const result = await request.query(query);
    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/payments/:id ────────────────────────────────────────────────────
router.get("/:id", authenticate, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid payment ID" });

    const pool   = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, id)
      .query(PAYMENT_SELECT + " WHERE pay.Payment_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "Payment not found" });

    const payment = result.recordset[0];

    // Patients can only view their own payment
    if (req.user.role === "patient") {
      const ownerCheck = await pool.request()
        .input("userId", sql.Int, req.user.userId)
        .input("payId",  sql.Int, id)
        .query(`
          SELECT 1 FROM Payment pay
          JOIN Invoice     i  ON pay.Invoice_ID   = i.Invoice_ID
          JOIN Visit       v  ON i.Visit_ID       = v.Visit_ID
          JOIN Appointment a  ON v.Appointment_ID = a.Appointment_ID
          JOIN Patient     pt ON a.Patient_ID     = pt.Patient_ID
          JOIN SystemUser  su ON su.Email         = pt.Email
          WHERE pay.Payment_ID = @payId AND su.User_ID = @userId
        `);
      if (!ownerCheck.recordset.length)
        return res.status(403).json({ message: "Access denied" });
    }

    res.json(payment);
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/payments ───────────────────────────────────────────────────────
router.post("/", authenticate, requireRole("admin", "doctor"), async (req, res, next) => {
  try {
    const { invoiceId, paymentDate, amount, paymentMethod, notes } = req.body;

    if (!invoiceId || !paymentDate || amount === undefined || !paymentMethod)
      return res.status(400).json({
        message: "invoiceId, paymentDate, amount, and paymentMethod are required",
      });

    if (!VALID_METHODS.includes(paymentMethod))
      return res.status(400).json({
        message: `paymentMethod must be one of: ${VALID_METHODS.join(", ")}`,
      });

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0)
      return res.status(400).json({ message: "Amount must be a positive number" });

    const pool = await getPool();

    // Verify invoice exists
    const inv = await pool.request()
      .input("invId", sql.Int, invoiceId)
      .query("SELECT Invoice_ID FROM Invoice WHERE Invoice_ID = @invId");

    if (!inv.recordset.length)
      return res.status(404).json({ message: "Invoice not found" });

    // Insert payment
    const inserted = await pool.request()
      .input("invoiceId",     sql.Int,           invoiceId)
      .input("paymentDate",   sql.Date,           paymentDate)
      .input("amount",        sql.Decimal(10, 2), parsedAmount)
      .input("paymentMethod", sql.VarChar(50),    paymentMethod)
      .input("notes",         sql.NVarChar(500),  notes || null)
      .query(`
        INSERT INTO Payment (Invoice_ID, Payment_Date, Amount, Payment_Method, Notes)
        OUTPUT INSERTED.Payment_ID
        VALUES (@invoiceId, @paymentDate, @amount, @paymentMethod, @notes)
      `);

    // Auto-update invoice status to Paid
    await pool.request()
      .input("invId", sql.Int, invoiceId)
      .query("UPDATE Invoice SET Status = 'Paid' WHERE Invoice_ID = @invId");

    // Re-fetch full record with Patient_Name using shared SELECT
    const newId  = inserted.recordset[0].Payment_ID;
    const full   = await pool.request()
      .input("id", sql.Int, newId)
      .query(PAYMENT_SELECT + " WHERE pay.Payment_ID = @id");

    res.status(201).json(full.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /api/payments/:id — admin only ────────────────────────────────────
router.delete("/:id", authenticate, requireRole("admin"), async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid payment ID" });

    const pool   = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, id)
      .query("DELETE FROM Payment OUTPUT DELETED.Payment_ID WHERE Payment_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "Payment not found" });

    res.json({ message: "Payment deleted", id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;