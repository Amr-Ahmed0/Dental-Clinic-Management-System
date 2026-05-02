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

// ─── Valid roles ──────────────────────────────────────────────────────────────
const VALID_ROLES = ["admin", "doctor", "patient"];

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
// Usage: requireRole('admin')  or  requireRole('admin', 'doctor')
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
    const { name, email, password, confirmPassword, role } = req.body;

    if (!name || !email || !password || !confirmPassword)
      return res.status(400).json({ message: "All fields are required" });

    if (password !== confirmPassword)
      return res.status(400).json({ message: "Passwords do not match" });

    if (password.length < 6)
      return res.status(400).json({ message: "Password must be at least 6 characters" });

    // Validate role — default to 'patient' if not provided or invalid
    const assignedRole = (role && VALID_ROLES.includes(role.toLowerCase()))
      ? role.toLowerCase()
      : "patient";

    const pool = await getPool();

    // Check duplicate email
    const existing = await pool.request()
      .input("email", sql.NVarChar(100), email.trim().toLowerCase())
      .query("SELECT User_ID FROM SystemUser WHERE Email = @email");

    if (existing.recordset.length)
      return res.status(409).json({ message: "Email is already registered" });

    const hashed = hashPassword(password);

    const result = await pool.request()
      .input("name",     sql.NVarChar(100), name.trim())
      .input("email",    sql.NVarChar(100), email.trim().toLowerCase())
      .input("password", sql.NVarChar(255), hashed)
      .input("role",     sql.NVarChar(20),  assignedRole)
      .query(`
        INSERT INTO SystemUser (Name, Email, Password_Hash, Role)
        OUTPUT INSERTED.User_ID, INSERTED.Name, INSERTED.Email, INSERTED.Role
        VALUES (@name, @email, @password, @role)
      `);

    const user  = result.recordset[0];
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

module.exports = { router, authenticate, requireRole };
