// src/middleware/authorize.js
// Central role-based authorization middleware.
"use strict";

const { authenticate, requireRole } = require("../routes/auth.routes");

// Permission map per role
const PERMISSIONS = {
  dashboard:    ["doctor", "patient", "receptionist"],
  doctors:      ["doctor", "patient", "receptionist"],
  patients:     ["doctor", "patient", "receptionist"],
  appointments: ["doctor", "patient", "receptionist"],
  payments:     ["receptionist", "patient"],
  invoices:     ["receptionist", "patient"],
  visits:       ["doctor", "receptionist"],
  treatments:   ["doctor", "receptionist"],
};

module.exports = { authenticate, requireRole, PERMISSIONS };
