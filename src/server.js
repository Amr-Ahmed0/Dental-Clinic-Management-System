require("dotenv").config();
const app = require("./app");
const { getPool, closePool } = require("./config/db");

const PORT = Number(process.env.PORT || 5000);

// ── للـ Vercel: export الـ app ──
module.exports = app;

// ── للـ local: شغّل السيرفر ──
if (require.main === module) {
  async function start() {
    try {
      await getPool();
      console.log("✅ Connected to SQL Server");

      const server = app.listen(PORT, () => {
        console.log(`🚀 Backend running on http://localhost:${PORT}`);
      });

      const shutdown = async (signal) => {
        console.log(`\n${signal} received — shutting down...`);
        server.close(async () => {
          await closePool();
          process.exit(0);
        });
      };

      process.on("SIGTERM", () => shutdown("SIGTERM"));
      process.on("SIGINT",  () => shutdown("SIGINT"));

    } catch (err) {
      console.error("❌ Failed to start server:", err.message);
      process.exit(1);
    }
  }
  start();
}