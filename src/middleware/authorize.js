// src/middleware/authorize.js
// Central role-based authorization middleware.
// Import { authenticate, requireRole } from auth.routes, or use this file
// as a convenience re-export so other route files have a single import.
"use strict";

const { authenticate, requireRole } = require("../routes/auth.routes");

// Permission map per role
// Each key is a resource; value is the array of roles that can access it.
const PERMISSIONS = {
  // Full admin access
  dashboard:    ["admin"],
  doctors:      ["admin", "doctor"],
  patients:     ["admin", "doctor", "patient"],
  appointments: ["admin", "doctor", "patient"],
  payments:     ["admin", "doctor"],
  invoices:     ["admin", "doctor"],
  visits:       ["admin", "doctor"],
  treatments:   ["admin", "doctor"],
};

module.exports = { authenticate, requireRole, PERMISSIONS };
