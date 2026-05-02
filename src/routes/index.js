// src/routes/index.js  (REPLACE existing file — only auth line added)
const express = require("express");

const patientsRouter     = require("./patients.routes");
const doctorsRouter      = require("./doctors.routes");
const treatmentsRouter   = require("./treatments.routes");
const appointmentsRouter = require("./appointments.routes");
const visitsRouter       = require("./visits.routes");
const invoicesRouter     = require("./invoices.routes");
const paymentsRouter     = require("./payments.routes");
const dashboardRouter    = require("./dashboard.routes");
const { router: authRouter } = require("./auth.routes");   // ← NEW

const router = express.Router();

router.use("/auth",         authRouter);         // ← NEW  (POST /api/auth/login, /register, GET /api/auth/me)
router.use("/patients",     patientsRouter);
router.use("/doctors",      doctorsRouter);
router.use("/treatments",   treatmentsRouter);
router.use("/appointments", appointmentsRouter);
router.use("/visits",       visitsRouter);
router.use("/invoices",     invoicesRouter);
router.use("/payments",     paymentsRouter);
router.use("/dashboard",    dashboardRouter);

module.exports = router;
