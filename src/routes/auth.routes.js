// src/routes/auth.routes.js
"use strict";

const express = require("express");
const crypto  = require("crypto");
const { sql, getPool } = require("../config/db");

const router = express.Router();

// ─── Token helpers ────────────────────────────────────────────────────────────
const SECRET = process.env.JWT_SECRET || "dental_clinic_secret_change_in_prod";

function signToken(payload) {
  const header  = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body    = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig     = crypto.createHmac("sha256", SECRET).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

function verifyToken(token) {
  try {
    const [header, body, sig] = token.split(".");
    const expected = crypto.createHmac("sha256", SECRET).update(`${header}.${body}`).digest("base64url");
    if (sig !== expected) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function hashPassword(plain) {
  return crypto.createHmac("sha256", SECRET).update(plain).digest("hex");
}

// ─── Valid roles — NO admin ───────────────────────────────────────────────────
const VALID_ROLES = ["doctor", "patient", "receptionist"];

// ─── Middleware: authenticate ─────────────────────────────────────────────────
function authenticate(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized — no token provided" });
  }
  const payload = verifyToken(auth.slice(7));
  if (!payload) {
    return res.status(401).json({ message: "Unauthorized — invalid or expired token" });
  }
  req.user = payload;
  next();
}

// ─── Middleware: requireRole(...roles) ───────────────────────────────────────
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Access denied. Required role(s): ${roles.join(", ")}. Your role: ${req.user.role}`,
      });
    }
    next();
  };
}

// ─── POST /api/auth/register ──────────────────────────────────────────────────
router.post("/register", async (req, res, next) => {
  try {
    const { name, email, password, confirmPassword, role, phone } = req.body;

    if (!name || !email || !password || !confirmPassword)
      return res.status(400).json({ message: "All fields are required" });

    if (password !== confirmPassword)
      return res.status(400).json({ message: "Passwords do not match" });

    if (password.length < 6)
      return res.status(400).json({ message: "Password must be at least 6 characters" });

    // Validate role — default to 'patient' if not provided or invalid
    // Admin role is explicitly blocked
    const requestedRole = (role || "").toLowerCase();
    if (requestedRole === "admin") {
      return res.status(403).json({ message: "Admin registration is not allowed" });
    }
    const assignedRole = VALID_ROLES.includes(requestedRole) ? requestedRole : "patient";

    const pool = await getPool();
    const transaction = pool.transaction();

    try {
      await transaction.begin();

      // Check duplicate email
      const existing = await transaction.request()
        .input("email", sql.NVarChar(100), email.trim().toLowerCase())
        .query("SELECT User_ID FROM SystemUser WHERE Email = @email");

      if (existing.recordset.length) {
        await transaction.rollback();
        return res.status(409).json({ message: "Email is already registered" });
      }

      const hashed = hashPassword(password);

      // INSERT into SystemUser
      const userResult = await transaction.request()
        .input("name",     sql.NVarChar(100), name.trim())
        .input("email",    sql.NVarChar(100), email.trim().toLowerCase())
        .input("password", sql.NVarChar(255), hashed)
        .input("role",     sql.NVarChar(20),  assignedRole)
        .input("phone",    sql.NVarChar(20),  phone || null)
        .query(`
          INSERT INTO SystemUser (Name, Email, Password_Hash, Role, Phone)
          OUTPUT INSERTED.User_ID, INSERTED.Name, INSERTED.Email, INSERTED.Role, INSERTED.Phone
          VALUES (@name, @email, @password, @role, @phone)
        `);

      const user = userResult.recordset[0];

      // INSERT into role-specific table
      if (assignedRole === "patient") {
        // Create a Patient record linked by User_ID
        await transaction.request()
          .input("userId",    sql.Int,          user.User_ID)
          .input("firstName", sql.NVarChar(50), name.trim().split(" ")[0])
          .input("lastName",  sql.NVarChar(50), name.trim().split(" ").slice(1).join(" ") || "—")
          .input("email",     sql.NVarChar(100), email.trim().toLowerCase())
          .input("phone",     sql.NVarChar(20),  phone || null)
          .query(`
            INSERT INTO Patient (First_Name, Last_Name, Email, Phone, User_ID)
            VALUES (@firstName, @lastName, @email, @phone, @userId)
          `);
      } else if (assignedRole === "doctor") {
        // Create a Doctor record linked by User_ID
        await transaction.request()
          .input("userId", sql.Int,          user.User_ID)
          .input("name",   sql.NVarChar(100), name.trim())
          .input("email",  sql.NVarChar(100), email.trim().toLowerCase())
          .input("phone",  sql.NVarChar(20),  phone || null)
          .query(`
            INSERT INTO Doctor (Name, Email, Phone, User_ID)
            VALUES (@name, @email, @phone, @userId)
          `);
      } else if (assignedRole === "receptionist") {
        // Create a Receptionist record
        await transaction.request()
          .input("userId", sql.Int,          user.User_ID)
          .input("name",   sql.NVarChar(100), name.trim())
          .input("email",  sql.NVarChar(100), email.trim().toLowerCase())
          .input("phone",  sql.NVarChar(20),  phone || null)
          .query(`
            INSERT INTO Receptionist (User_ID, Name, Email, Phone)
            VALUES (@userId, @name, @email, @phone)
          `);
      }

      await transaction.commit();

      const token = signToken({
        userId: user.User_ID,
        email:  user.Email,
        role:   user.Role,
        name:   user.Name,
        exp:    Date.now() + 24 * 60 * 60 * 1000,
      });

      res.status(201).json({
        token,
        user: { id: user.User_ID, name: user.Name, email: user.Email, role: user.Role },
      });
    } catch (txErr) {
      await transaction.rollback();
      throw txErr;
    }
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password)
      return res.status(400).json({ message: "Email and password are required" });

    const pool = await getPool();
    const result = await pool.request()
      .input("email", sql.NVarChar(100), email.trim().toLowerCase())
      .query("SELECT User_ID, Name, Email, Password_Hash, Role, Is_Active FROM SystemUser WHERE Email = @email AND Is_Active = 1");

    if (!result.recordset.length)
      return res.status(401).json({ message: "Invalid email or password" });

    const user   = result.recordset[0];

    // Block admin login entirely
    if (user.Role === "admin") {
      return res.status(403).json({ message: "Admin access is not permitted through this interface" });
    }

    const hashed = hashPassword(password);
    if (user.Password_Hash !== hashed)
      return res.status(401).json({ message: "Invalid email or password" });

    const token = signToken({
      userId: user.User_ID,
      email:  user.Email,
      role:   user.Role,
      name:   user.Name,
      exp:    Date.now() + 24 * 60 * 60 * 1000,
    });

    res.json({
      token,
      user: { id: user.User_ID, name: user.Name, email: user.Email, role: user.Role },
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
router.get("/me", authenticate, async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, req.user.userId)
      .query("SELECT User_ID, Name, Email, Role FROM SystemUser WHERE User_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "User not found" });

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/auth/profile — role-specific profile data ──────────────────────
// Identity derived ONLY from JWT token, never from query params
router.get("/profile", authenticate, async (req, res, next) => {
  try {
    const { userId, role } = req.user;
    const pool = await getPool();

    // Base user info
    const baseResult = await pool.request()
      .input("id", sql.Int, userId)
      .query("SELECT User_ID, Name, Email, Role, Created_At FROM SystemUser WHERE User_ID = @id");

    if (!baseResult.recordset.length)
      return res.status(404).json({ message: "User not found" });

    const base = baseResult.recordset[0];
    let profile = {
      id:        base.User_ID,
      name:      base.Name,
      email:     base.Email,
      role:      base.Role,
      createdAt: base.Created_At,
    };

    if (role === "patient") {
      // Patient-specific info
      const patResult = await pool.request()
        .input("userId", sql.Int, userId)
        .query(`
          SELECT
            p.Patient_ID,
            p.Phone,
            p.Gender,
            p.DateOfBirth,
            p.Address,
            p.MedicalHistory,
            (SELECT COUNT(*) FROM Appointment a WHERE a.Patient_ID = p.Patient_ID AND CAST(a.AppointmentDate AS DATE) >= CAST(GETDATE() AS DATE) AND a.Status NOT IN ('Cancelled','No-Show')) AS UpcomingAppointments,
            ISNULL((SELECT SUM(i.Final_Amount) - ISNULL(SUM(pay.Amount), 0)
              FROM Invoice i
              LEFT JOIN Payment pay ON pay.Invoice_ID = i.Invoice_ID
              JOIN Visit v ON i.Visit_ID = v.Visit_ID
              JOIN Appointment a ON v.Appointment_ID = a.Appointment_ID
              WHERE a.Patient_ID = p.Patient_ID AND i.Status != 'Paid'), 0) AS OutstandingBalance
          FROM Patient p
          WHERE p.User_ID = @userId
        `);

      if (patResult.recordset.length) {
        const pat = patResult.recordset[0];
        profile.patientId            = pat.Patient_ID;
        profile.phone                = pat.Phone;
        profile.gender               = pat.Gender;
        profile.dateOfBirth          = pat.DateOfBirth;
        profile.address              = pat.Address;
        profile.medicalHistory       = pat.MedicalHistory;
        profile.upcomingAppointments = pat.UpcomingAppointments;
        profile.outstandingBalance   = pat.OutstandingBalance;
      }

    } else if (role === "doctor") {
      // Doctor-specific info
      const docResult = await pool.request()
        .input("userId", sql.Int, userId)
        .query(`
          SELECT
            d.Doctor_ID,
            d.Phone,
            d.Specialty,
            d.WorkingHours,
            (SELECT COUNT(DISTINCT a.Patient_ID) FROM Appointment a WHERE a.Doctor_ID = d.Doctor_ID) AS TotalPatients,
            (SELECT COUNT(*) FROM Appointment a WHERE a.Doctor_ID = d.Doctor_ID AND CAST(a.AppointmentDate AS DATE) = CAST(GETDATE() AS DATE)) AS TodayAppointments
          FROM Doctor d
          WHERE d.User_ID = @userId
        `);

      if (docResult.recordset.length) {
        const doc = docResult.recordset[0];
        profile.doctorId          = doc.Doctor_ID;
        profile.phone             = doc.Phone;
        profile.specialization    = doc.Specialty;
        profile.workingHours      = doc.WorkingHours;
        profile.totalPatients     = doc.TotalPatients;
        profile.todayAppointments = doc.TodayAppointments;
      }

    } else if (role === "receptionist") {
      // Receptionist-specific info
      const recResult = await pool.request()
        .input("userId", sql.Int, userId)
        .query(`
          SELECT
            r.Receptionist_ID,
            r.Phone,
            (SELECT COUNT(*) FROM Patient) AS RegisteredPatients,
            (SELECT COUNT(*) FROM Payment) AS ProcessedPayments
          FROM Receptionist r
          WHERE r.User_ID = @userId
        `);

      if (recResult.recordset.length) {
        const rec = recResult.recordset[0];
        profile.receptionistId    = rec.Receptionist_ID;
        profile.phone             = rec.Phone;
        profile.registeredPatients = rec.RegisteredPatients;
        profile.processedPayments  = rec.ProcessedPayments;
      }
    }

    res.json(profile);
  } catch (err) {
    next(err);
  }
});

module.exports = { router, authenticate, requireRole };
