import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { fetchBenchmarkResults } from "@/lib/ai-client";
import { runLocalBenchmark } from "@/lib/benchmark-evaluator";
import { getEvidenceIntegrityStats } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req, ["ADMIN"]);
  if (auth.error) return auth.error;

  const integrityStats = await getEvidenceIntegrityStats();

  try {
    const serviceBenchmark = await fetchBenchmarkResults();
    if (serviceBenchmark) {
      return NextResponse.json({
        report: serviceBenchmark,
        integrityStats,
        source: "python_fastapi",
      });
    }
  } catch {
    // Fall back to local evaluator
  }

  try {
    const localReport = runLocalBenchmark();
    return NextResponse.json({
      report: localReport,
      integrityStats,
      source: "local_evaluator",
    });
  } catch (error: any) {
    console.error("Evaluation run error:", error);
    return NextResponse.json({ error: "Failed to run evaluation benchmark" }, { status: 500 });
  }
}
