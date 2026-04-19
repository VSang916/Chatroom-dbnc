require("dotenv").config();

const { initDatabase, closeDatabase } = require("./connection");
const { runMigrations } = require("./migrations");

const main = async () => {
  try {
    initDatabase();
    await runMigrations();
    console.log("Migration script completed successfully");
  } catch (error) {
    console.error("Migration script failed:", error);
    process.exitCode = 1;
  } finally {
    await closeDatabase();
  }
};

main();
