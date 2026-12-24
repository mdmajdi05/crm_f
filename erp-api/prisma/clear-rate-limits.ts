import "dotenv/config";
import { Pool } from "pg";

const TABLES = [
  "rate_limit_login_ip",
  "rate_limit_login_email",
  "rate_limit_otp_ip",
  "rate_limit_enquiry",
  "rate_limit_send_email",
] as const;

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");

  const pool = new Pool({ connectionString });
  try {
    for (const table of TABLES) {
      await pool.query(`DELETE FROM ${table}`);
    }
    console.log("Cleared rate-limit tables.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
