import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { authenticateRequest } from "@/lib/auth";
import { addEvidence } from "@/lib/db";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "evidence");

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const formData = await req.formData();
    const caseId = formData.get("caseId") as string;
    const description = (formData.get("description") as string) || "Evidence item";
    const captureSource = (formData.get("captureSource") as string) || undefined;
    const captureLocation = (formData.get("captureLocation") as string) || undefined;
    const captureTimestamp = (formData.get("captureTimestamp") as string) || undefined;
    const file = formData.get("file") as File | null;

    if (!caseId) {
      return NextResponse.json({ error: "caseId is required" }, { status: 400 });
    }
    if (!file) {
      return NextResponse.json({ error: "file is required" }, { status: 400 });
    }

    fs.mkdirSync(UPLOAD_DIR, { recursive: true });

    const timestamp = Date.now();
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const diskFileName = `${timestamp}_${cleanName}`;
    const diskPath = path.join(UPLOAD_DIR, diskFileName);

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(diskPath, buffer);

    // Compute cryptographic SHA-256 fingerprint for tamper-evident custody
    const sha256Hash = crypto.createHash("sha256").update(buffer).digest("hex");
    const publicPath = `/uploads/evidence/${diskFileName}`;

    const evidence = await addEvidence({
      caseId,
      uploadedById: auth.user.userId,
      uploadedByName: auth.user.name,
      fileName: file.name,
      filePath: publicPath,
      fileSize: file.size,
      mimeType: file.type || "application/octet-stream",
      description: description.trim(),
      sha256Hash,
      captureSource: captureSource?.trim(),
      captureLocation: captureLocation?.trim(),
      captureTimestamp: captureTimestamp?.trim(),
      actorRole: auth.user.role,
    });

    return NextResponse.json({ evidence }, { status: 201 });
  } catch (error: any) {
    console.error("Evidence upload error:", error);
    return NextResponse.json({ error: "Failed to upload evidence file" }, { status: 500 });
  }
}
