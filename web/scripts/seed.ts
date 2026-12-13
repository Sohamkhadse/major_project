/**
 * Database Seed Script for SIPIP
 * Seeds users (3 demo roles), 60 realistic synthetic complaints, 6 sample cases,
 * sample evidence files, and initial audit logs into PostgreSQL (or local store).
 */

import { ensureDb } from "../src/lib/db";

async function runSeed() {
  console.log("==================================================");
  console.log("  SIPIP: Seeding Database Records (Phase I)");
  console.log("==================================================");

  await ensureDb();

  console.log("✓ Seeding complete!");
  console.log("  - 3 Demo Users: Citizen, Investigator, Admin");
  console.log("  - 60 Synthetic Complaints across Nagpur Jurisdictions");
  console.log("  - 6 Sample Active Cases (CAS/2026/00001 - CAS/2026/00006)");
  console.log("  - Evidentiary Files & Chain-of-Custody Records");
  console.log("  - Audit Logs for Full Forensic Traceability");
  console.log("==================================================");
}

runSeed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
