import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { authenticateRequest } from "@/lib/auth";
import { addCctvDetection } from "@/lib/db";
import { analyzeCctvFrame } from "@/lib/ai-client";

const CCTV_DIR = path.join(process.cwd(), "public", "uploads", "cctv");

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const cameraId = ((formData.get("cameraId") as string) || "CAM-NGP-GEN-01").trim();
    const cameraName = ((formData.get("cameraName") as string) || `${cameraId} Feed`).trim();
    const station = ((formData.get("station") as string) || "Sitabuldi (demo)").trim();
    const location = ((formData.get("location") as string) || "Nagpur Junction").trim();
    const capturedAt = ((formData.get("capturedAt") as string) || new Date().toISOString()).trim();
    const caseId = ((formData.get("caseId") as string) || "").trim() || undefined;
    const hintDescription = ((formData.get("hintDescription") as string) || "").trim();

    if (!file) {
      return NextResponse.json({ error: "CCTV image or video clip is required" }, { status: 400 });
    }

    fs.mkdirSync(CCTV_DIR, { recursive: true });
    const timestamp = Date.now();
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const diskFileName = `${timestamp}_${cleanName}`;
    const diskPath = path.join(CCTV_DIR, diskFileName);

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(diskPath, buffer);

    const sha256Hash = crypto.createHash("sha256").update(buffer).digest("hex");
    // Serve via streaming Range-capable media endpoint so runtime uploads & MP4 videos work reliably under next start
    const framePath = `/api/cctv/media/${diskFileName}`;

    const analysis = await analyzeCctvFrame({
      buffer,
      fileName: file.name,
      cameraId,
      location,
      hintDescription,
    });

    const isVideo = analysis.media_type === "video" || /\.(mp4|webm|mov|avi|mkv)$/i.test(file.name);
    let thumbnailPath: string | undefined = undefined;
    if (isVideo && analysis.thumbnail_base64) {
      const thumbName = `${timestamp}_thumb.jpg`;
      fs.writeFileSync(path.join(CCTV_DIR, thumbName), Buffer.from(analysis.thumbnail_base64, "base64"));
      thumbnailPath = `/api/cctv/media/${thumbName}`;
    }

    const detection = await addCctvDetection(
      {
        cameraId,
        cameraName,
        station,
        location,
        capturedAt,
        framePath,
        thumbnailPath,
        mediaType: isVideo ? "video" : "image",
        fileName: file.name,
        fileSize: file.size,
        sha256Hash,
        caseId,
        detectedObjects: analysis.detected_objects,
        sceneDescription: analysis.scene_description,
        lightingCondition: analysis.lighting_condition,
        qualityScore: analysis.quality_score,
        analysisEngine: analysis.analysis_engine,
        uploadedById: auth.user.userId,
        uploadedByName: auth.user.name,
      },
      auth.user.role
    );

    return NextResponse.json({ detection }, { status: 201 });
  } catch (error: any) {
    console.error("CCTV analyze error:", error);
    return NextResponse.json({ error: "Failed to analyze and index CCTV media" }, { status: 500 });
  }
}
