// src/routes/payments.routes.js
"use strict";

const express = require("express");
const { sql, getPool } = require("../config/db");
const { authenticate, requireRole } = require("../middleware/authorize");

const router = express.Router();
router.use(authenticate);

const VALID_METHODS = ["Cash", "Card", "Insurance", "Bank Transfer", "Online"];

// ─── Shared SELECT columns ────────────────────────────────────────────────────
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
    CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name,
    p.Patient_ID
  FROM Payment pay
  JOIN Invoice     i  ON pay.Invoice_ID    = i.Invoice_ID
  JOIN Visit       v  ON i.Visit_ID        = v.Visit_ID
  JOIN Appointment a  ON v.Appointment_ID  = a.Appointment_ID
  JOIN Patient     p  ON a.Patient_ID      = p.Patient_ID
`;

// ─── GET /api/payments/unpaid-patients ───────────────────────────────────────
// Returns patients with unpaid/partial invoices, formatted for the payment dropdown
router.get("/unpaid-patients", requireRole("receptionist"), async (req, res, next) => {
  try {
    const pool = await getPool();
    // We get all invoices that aren't fully paid. 
    // We return the patient name and the specific invoice balance.
    const result = await pool.request().query(`
      SELECT
        p.Patient_ID,
        CONCAT(p.First_Name, ' ', p.Last_Name) AS Patient_Name,
        i.Invoice_ID,
        i.Final_Amount,
        (i.Final_Amount - ISNULL((SELECT SUM(Amount) FROM Payment WHERE Invoice_ID = i.Invoice_ID), 0)) AS Remaining_Balance
      FROM Invoice i
      JOIN Visit       v  ON i.Visit_ID        = v.Visit_ID
      JOIN Appointment a  ON v.Appointment_ID  = a.Appointment_ID
      JOIN Patient     p  ON a.Patient_ID      = p.Patient_ID
      WHERE i.Status IN ('Unpaid', 'Partial')
      ORDER BY p.Last_Name, p.First_Name, i.Invoice_ID
    `);
    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/payments ────────────────────────────────────────────────────────
router.get("/", async (req, res, next) => {
  try {
    const pool    = await getPool();
    const request = pool.request();
    const { userId, role } = req.user;
    let query = PAYMENT_SELECT;

    if (role === "patient") {
      query += " JOIN SystemUser su ON su.User_ID = p.User_ID WHERE su.User_ID = @userId";
      request.input("userId", sql.Int, userId);
    }
    // doctor cannot manage payments — return empty
    if (role === "doctor") {
      return res.json([]);
    }

    query += " ORDER BY pay.Payment_ID DESC";
    const result = await request.query(query);
    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/payments/:id ────────────────────────────────────────────────────
router.get("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid payment ID" });

    const pool   = await getPool();
    const { userId, role } = req.user;

    // Doctor cannot access payment details
    if (role === "doctor") return res.status(403).json({ message: "Access denied" });

    const result = await pool.request()
      .input("id", sql.Int, id)
      .query(PAYMENT_SELECT + " WHERE pay.Payment_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "Payment not found" });

    const payment = result.recordset[0];

    // Patients can only view their own payment
    if (role === "patient") {
      if (payment.User_ID !== userId) {
        const ownerCheck = await pool.request()
          .input("userId", sql.Int, userId)
          .input("payId",  sql.Int, id)
          .query(`
            SELECT 1 FROM Payment pay
            JOIN Invoice     i  ON pay.Invoice_ID   = i.Invoice_ID
            JOIN Visit       v  ON i.Visit_ID       = v.Visit_ID
            JOIN Appointment a  ON v.Appointment_ID = a.Appointment_ID
            JOIN Patient     pt ON a.Patient_ID     = pt.Patient_ID
            WHERE pay.Payment_ID = @payId AND pt.User_ID = @userId
          `);
        if (!ownerCheck.recordset.length)
          return res.status(403).json({ message: "Access denied" });
      }
    }

    res.json(payment);
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/payments — receptionist only ───────────────────────────────────
router.post("/", requireRole("receptionist"), async (req, res, next) => {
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

    // Fetch invoice with UPDLOCK for concurrency safety
    const inv = await pool.request()
      .input("invId", sql.Int, invoiceId)
      .query("SELECT Invoice_ID, Final_Amount, Status FROM Invoice WITH (UPDLOCK) WHERE Invoice_ID = @invId");

    if (!inv.recordset.length)
      return res.status(404).json({ message: "Invoice not found" });

    const invoice = inv.recordset[0];
    if (invoice.Status === "Paid")
      return res.status(400).json({ message: "Invoice is already fully paid" });
    if (invoice.Status === "Cancelled")
      return res.status(400).json({ message: "Cannot pay a cancelled invoice" });

    // Get total already paid
    const paidResult = await pool.request()
      .input("invId", sql.Int, invoiceId)
      .query("SELECT ISNULL(SUM(Amount), 0) AS totalPaid FROM Payment WHERE Invoice_ID = @invId");
    const totalPaid = parseFloat(paidResult.recordset[0].totalPaid);
    const remaining = parseFloat(invoice.Final_Amount) - totalPaid;

    if (parsedAmount > remaining)
      return res.status(400).json({
        message: `Amount ($${parsedAmount.toFixed(2)}) exceeds remaining balance ($${remaining.toFixed(2)})`,
      });

    // Insert payment
    const inserted = await pool.request()
      .input("invoiceId",     sql.Int,           invoiceId)
      .input("paymentDate",   sql.Date,           paymentDate)
      .input("amount",        sql.Decimal(10, 2), parsedAmount)
      .input("paymentMethod", sql.NVarChar(50),   paymentMethod)
      .input("notes",         sql.NVarChar(500),  notes || null)
      .query(`
        INSERT INTO Payment (Invoice_ID, Payment_Date, Amount, Payment_Method, Notes)
        OUTPUT INSERTED.Payment_ID
        VALUES (@invoiceId, @paymentDate, @amount, @paymentMethod, @notes)
      `);

    // Update invoice status based on new remaining
    const newRemaining = remaining - parsedAmount;
    const newStatus = newRemaining <= 0 ? "Paid" : "Partial";
    await pool.request()
      .input("invId",  sql.Int,         invoiceId)
      .input("status", sql.NVarChar(20), newStatus)
      .query("UPDATE Invoice SET Status = @status WHERE Invoice_ID = @invId");

    // Return full payment record
    const newId = inserted.recordset[0].Payment_ID;
    const full  = await pool.request()
      .input("id", sql.Int, newId)
      .query(PAYMENT_SELECT + " WHERE pay.Payment_ID = @id");

    // Attach balance info to response
    const payRecord = full.recordset[0];
    payRecord.TotalAmount    = parseFloat(invoice.Final_Amount);
    payRecord.TotalPaid      = totalPaid + parsedAmount;
    payRecord.RemainingAmount = Math.max(0, newRemaining);
    payRecord.InvoiceStatus  = newStatus;

    res.status(201).json(payRecord);
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /api/payments/:id — receptionist only ─────────────────────────────
router.delete("/:id", requireRole("receptionist"), async (req, res, next) => {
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