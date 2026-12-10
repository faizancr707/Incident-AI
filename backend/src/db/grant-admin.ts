import "dotenv/config";
import { initializeDatabase, patchRecord, pool } from "./index";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email)
    throw new Error("Usage: npm run grant-admin -- <registered email>");
  await initializeDatabase();
  if (!(await patchRecord("accounts", email, { role: "admin" })))
    throw new Error("Register this account first.");
  console.log("Role updated. Sign in again to open an administrator session.");
}
main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool?.end());
