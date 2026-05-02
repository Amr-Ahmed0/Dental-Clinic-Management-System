const express = require("express");
const { sql, getPool } = require("../config/db");

const { authenticate, requireRole } = require("../middleware/authorize");
const router = express.Router();
router.use(authenticate); // All routes require login


// GET /api/treatments
router.get("/", async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query("SELECT * FROM Treatment ORDER BY Treatment_ID DESC");
    res.json(result.recordset);
  } catch (err) {
    next(err);
  }
});

// GET /api/treatments/:id
router.get("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid treatment ID" });

    const pool = await getPool();
    const result = await pool
      .request()
      .input("id", sql.Int, id)
      .query("SELECT * FROM Treatment WHERE Treatment_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "Treatment not found" });

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/treatments
router.post("/", async (req, res, next) => {
  try {
    const { treatmentName, description, cost } = req.body;

    if (!treatmentName || cost === undefined || cost === null)
      return res.status(400).json({ message: "treatmentName and cost are required" });

    const pool = await getPool();
    const result = await pool
      .request()
      .input("treatmentName", sql.VarChar(100),   treatmentName)
      .input("description",   sql.Text,           description || null)
      .input("cost",          sql.Decimal(10, 2), parseFloat(cost))
      .query(`
        INSERT INTO Treatment (Treatment_Name, Description, Cost)
        OUTPUT INSERTED.*
        VALUES (@treatmentName, @description, @cost)
      `);

    res.status(201).json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// PUT /api/treatments/:id
router.put("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid treatment ID" });

    const { treatmentName, description, cost } = req.body;

    if (!treatmentName || cost === undefined || cost === null)
      return res.status(400).json({ message: "treatmentName and cost are required" });

    const pool = await getPool();
    const result = await pool
      .request()
      .input("id",            sql.Int,           id)
      .input("treatmentName", sql.VarChar(100),   treatmentName)
      .input("description",   sql.Text,           description || null)
      .input("cost",          sql.Decimal(10, 2), parseFloat(cost))
      .query(`
        UPDATE Treatment
        SET
          Treatment_Name = @treatmentName,
          Description    = @description,
          Cost           = @cost
        OUTPUT INSERTED.*
        WHERE Treatment_ID = @id
      `);

    if (!result.recordset.length)
      return res.status(404).json({ message: "Treatment not found" });

    res.json(result.recordset[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/treatments/:id
router.delete("/:id", async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ message: "Invalid treatment ID" });

    const pool = await getPool();
    const result = await pool
      .request()
      .input("id", sql.Int, id)
      .query("DELETE FROM Treatment OUTPUT DELETED.Treatment_ID WHERE Treatment_ID = @id");

    if (!result.recordset.length)
      return res.status(404).json({ message: "Treatment not found" });

    res.json({ message: "Treatment deleted successfully" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
