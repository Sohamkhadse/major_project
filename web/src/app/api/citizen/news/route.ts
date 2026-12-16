import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { authenticateRequest } from "@/lib/auth";
import { listComplaints, listCases, listCctvDetections } from "@/lib/db";
import { buildCrimeHeatmap } from "@/lib/crime-geo";

export interface NewsBulletin {
  id: string;
  title: string;
  summary: string;
  body: string;
  category:
    | "SAFETY_ALERT"
    | "CYBER_ADVISORY"
    | "TRAFFIC"
    | "COMMUNITY"
    | "PRESS_RELEASE";
  severity: "URGENT" | "ADVISORY" | "INFO";
  station: string;
  publishedAt: string;
  author: string;
  helpline?: string;
  precautions: string[];
  isDynamic?: boolean;
}

const NEWS_STORE_PATH = path.join(process.cwd(), "src", "data", "news_bulletins.json");

const DEFAULT_BULLETINS: NewsBulletin[] = [
  {
    id: "NEWS-2026-01",
    title: "Cyber Crime Wing Warning: Fake Traffic Challan & Banking APK Scams on WhatsApp",
    summary:
      "Citizens across Nagpur are cautioned not to click or install '.apk' files disguised as e-Challan notices, courier updates, or bank KYC warnings.",
    body:
      "The Nagpur Cyber Crime Cell has observed a surge in fraudulent WhatsApp messages carrying APK installer links pretending to be RTO traffic challans or electricity disconnection notices. Installing an unknown APK grants remote access to SMS/OTP messages, leading to unauthorized UPI and bank transfers. Citizens who accidentally install suspicious files should disconnect mobile data immediately, uninstall the app, and call the National Cyber Helpline 1930 or file an electronic report on SIPIP.",
    category: "CYBER_ADVISORY",
    severity: "URGENT",
    station: "Nagpur Cyber Cell",
    publishedAt: "2026-12-16T09:00:00+05:30",
    author: "Cyber Intelligence Desk",
    helpline: "1930 (Cyber Helpline)",
    precautions: [
      "Never install any .apk file received via WhatsApp, Telegram, or SMS.",
      "Verify traffic challans only on official parivahan.gov.in portals.",
      "Report financial fraud within the golden hour by dialing 1930.",
    ],
  },
  {
    id: "NEWS-2026-02",
    title: "Sitabuldi & Variety Square Evening Beat Patrol Intensified for Festive Shopping Hours",
    summary:
      "Additional foot-patrol units and anti-chain-snatching squads deployed between 17:30 hrs and 22:30 hrs around Main Road and Munje Square.",
    body:
      "To curb evening two-wheeler snatching and pickpocketing in busy commercial stretches, Sitabuldi Police Station has increased uniformed and plainclothes patrol teams around Variety Square, Bata Chowk, and Mor Bhavan bus terminus. Citizens are encouraged to keep handbags zipped, avoid walking close to the carriageway with phones exposed, and use the Community Crime Hotspot Map to check area-wise alerts.",
    category: "SAFETY_ALERT",
    severity: "ADVISORY",
    station: "Sitabuldi",
    publishedAt: "2026-12-15T18:15:00+05:30",
    author: "Sitabuldi Station House",
    helpline: "112 (Emergency Patrol)",
    precautions: [
      "Walk facing oncoming traffic along busy market footpaths.",
      "Store valuable jewelry securely during crowded evening hours.",
      "Note down partial number plates or bike colours if you witness any incident.",
    ],
  },
  {
    id: "NEWS-2026-03",
    title: "Traffic Diversion Notice: Wardha Road & Ajni Square Metro Feeder Maintenance",
    summary:
      "One-way slow-lane diversion scheduled between 11:00 hrs and 16:00 hrs this week near Ajni Square; commuters advised to use alternate feeder lanes.",
    body:
      "Nagpur Traffic Police announces planned daytime lane channelization near Ajni Square Metro Station for road surface repairs. Heavy commercial vehicles are diverted via Ring Road between 11:00 hrs and 16:00 hrs. Ambulances and emergency services retain unobstructed priority passage.",
    category: "TRAFFIC",
    severity: "INFO",
    station: "Traffic Control HQ",
    publishedAt: "2026-12-14T11:30:00+05:30",
    author: "Traffic Control Room",
    helpline: "1095 / 112",
    precautions: [
      "Allow 15 extra minutes during afternoon commutes along Wardha Road.",
      "Follow temporary cones and traffic warden hand signals.",
    ],
  },
  {
    id: "NEWS-2026-04",
    title: "Public Handover Camp: 48 Recovered Two-Wheelers & Mobile Phones Returned in Dharampeth Zone",
    summary:
      "Under Operation Muskaan & Property Recovery Drive, verified owners received recovered vehicles and smartphones after court-ordered release.",
    body:
      "Dharampeth and Sadar investigation teams traced 48 stolen two-wheelers and lost mobile handsets by cross-linking complaint modus operandi records and municipal CCTV footage. Citizens who file structured complaints with accurate vehicle registration numbers and IMEI numbers significantly speed up automated recovery matching.",
    category: "PRESS_RELEASE",
    severity: "INFO",
    station: "Dharampeth",
    publishedAt: "2026-12-13T15:00:00+05:30",
    author: "Public Relations Unit",
    helpline: "0712-2561222",
    precautions: [
      "Always include exact vehicle registration number or 15-digit IMEI when filing a complaint.",
      "Preserve original purchase invoices for faster verification during property handover.",
    ],
  },
  {
    id: "NEWS-2026-05",
    title: "Senior Citizen & Women Safety Desk: 24x7 Damini Squad & Helpline 1091 Outreach",
    summary:
      "Citizens residing alone or commuting late can register for periodic beat check-ins and immediate Damini Squad assistance across all Nagpur circles.",
    body:
      "Nagpur City Police reminds residents that the Women Helpline (1091) and Emergency Response (112) operate 24x7 with GPS-dispatched Damini patrol vans stationed near college zones, Dharampeth, Sadar, and railway exits. Senior citizens can also request neighborhood beat verification visits through their local station.",
    category: "COMMUNITY",
    severity: "INFO",
    station: "Nagpur Police HQ",
    publishedAt: "2026-12-12T10:00:00+05:30",
    author: "Community Policing Cell",
    helpline: "1091 (Women) / 112",
    precautions: [
      "Save 112 and 1091 on speed dial on all family phones.",
      "Share live ride details with trusted contacts during late-night travel.",
    ],
  },
  {
    id: "NEWS-2026-06",
    title: "How to File Accurate Complaints Using Hinglish, Hindi, or Marathi on SIPIP",
    summary:
      "Citizens can type incidents naturally in English, Hinglish, Hindi, or Marathi and let the Smart Complaint Assistant structure key details before submission.",
    body:
      "To make online complaint drafting accessible to every resident, SIPIP accepts natural language narratives in English, Hinglish, Hindi, and Marathi. The assistant identifies the incident category, locality, and time window and highlights any missing details such as vehicle registration numbers before you review and submit your official record.",
    category: "COMMUNITY",
    severity: "INFO",
    station: "Citizen Facilitation Desk",
    publishedAt: "2026-12-10T12:00:00+05:30",
    author: "SIPIP Citizen Services",
    helpline: "112",
    precautions: [
      "Carefully verify all AI-extracted fields before clicking Approve & Submit.",
      "Keep your generated SIP/2026/NNNNN reference number to track updates.",
    ],
  },
];

function loadBulletins(): NewsBulletin[] {
  try {
    fs.mkdirSync(path.dirname(NEWS_STORE_PATH), { recursive: true });
    if (!fs.existsSync(NEWS_STORE_PATH)) {
      fs.writeFileSync(NEWS_STORE_PATH, JSON.stringify(DEFAULT_BULLETINS, null, 2), "utf-8");
      return [...DEFAULT_BULLETINS];
    }
    const raw = fs.readFileSync(NEWS_STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...DEFAULT_BULLETINS];
  } catch {
    return [...DEFAULT_BULLETINS];
  }
}

function saveBulletins(items: NewsBulletin[]) {
  fs.mkdirSync(path.dirname(NEWS_STORE_PATH), { recursive: true });
  fs.writeFileSync(NEWS_STORE_PATH, JSON.stringify(items, null, 2), "utf-8");
}

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req, ["CITIZEN", "INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const category = (searchParams.get("category") || "ALL").toUpperCase();
  const q = (searchParams.get("q") || "").trim().toLowerCase();

  // Dynamic advisory grounded in live heatmap trends (strictly anonymized)
  let dynamicBulletins: NewsBulletin[] = [];
  try {
    const [complaints, cases, cctv] = await Promise.all([
      listComplaints(),
      listCases(),
      listCctvDetections(),
    ]);
    const hm = buildCrimeHeatmap({ complaints, cases, cctvDetections: cctv });
    if (hm.topStation) {
      const cleanStation = hm.topStation.station.replace(" (demo)", "");
      dynamicBulletins.push({
        id: "NEWS-LIVE-HOTSPOT",
        title: `Live Spatial Safety Update: Higher ${hm.topStation.dominantCrime.replace(/_/g, " ")} Vigilance Needed in ${cleanStation}`,
        summary: `Aggregated citizen reports show ${hm.topStation.count} incidents (${hm.topStation.sharePct}% share) in ${cleanStation} circle, with peak zone activity near ${hm.topZone?.name || cleanStation}.`,
        body: `Based on anonymized spatial analytics across ${hm.totalComplaints} mapped reports on SIPIP, ${cleanStation} currently records the highest incident share (${hm.topStation.sharePct}%), predominantly ${hm.topStation.dominantCrime.replace(/_/g, " ")}. Residents visiting ${hm.topZone?.name || cleanStation} are advised to remain alert and report suspicious activity promptly via SIPIP or dial 112.`,
        category: "SAFETY_ALERT",
        severity: "ADVISORY",
        station: cleanStation,
        publishedAt: new Date().toISOString(),
        author: "SIPIP Live Safety Analytics",
        helpline: "112",
        precautions: [
          `Exercise extra caution near ${hm.topZone?.name || cleanStation}.`,
          "Open the Community Crime Hotspot Map to inspect specific area risk levels.",
        ],
        isDynamic: true,
      });
    }
  } catch {
    // Non-fatal if analytics summary fails
  }

  let all = [...dynamicBulletins, ...loadBulletins()].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );

  if (category !== "ALL") {
    all = all.filter((b) => b.category === category);
  }
  if (q) {
    all = all.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.summary.toLowerCase().includes(q) ||
        b.body.toLowerCase().includes(q) ||
        b.station.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({ news: all });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const title = String(body.title || "").trim();
    const summary = String(body.summary || "").trim();
    const content = String(body.body || "").trim();
    const category = String(body.category || "ADVISORY").toUpperCase();
    const severity = String(body.severity || "ADVISORY").toUpperCase();
    const station = String(body.station || auth.user.station || "Nagpur Police HQ").trim();
    const helpline = String(body.helpline || "112").trim();
    const precautions = Array.isArray(body.precautions)
      ? body.precautions.map((p: unknown) => String(p).trim()).filter(Boolean)
      : String(body.precautions || "")
          .split("\n")
          .map((p) => p.trim())
          .filter(Boolean);

    if (!title || !summary) {
      return NextResponse.json(
        { error: "Title and summary are required to publish a bulletin." },
        { status: 400 }
      );
    }

    const validCategories = [
      "SAFETY_ALERT",
      "CYBER_ADVISORY",
      "TRAFFIC",
      "COMMUNITY",
      "PRESS_RELEASE",
    ];
    const validSeverities = ["URGENT", "ADVISORY", "INFO"];

    const existing = loadBulletins();
    const newItem: NewsBulletin = {
      id: `NEWS-${Date.now().toString(36).toUpperCase()}`,
      title,
      summary,
      body: content || summary,
      category: (validCategories.includes(category) ? category : "COMMUNITY") as NewsBulletin["category"],
      severity: (validSeverities.includes(severity) ? severity : "INFO") as NewsBulletin["severity"],
      station,
      publishedAt: new Date().toISOString(),
      author: auth.user.name || "Authorized Officer",
      helpline,
      precautions: precautions.length > 0 ? precautions : ["Dial 112 for urgent police assistance."],
    };

    existing.unshift(newItem);
    saveBulletins(existing);
    return NextResponse.json({ bulletin: newItem }, { status: 201 });
  } catch (err) {
    console.error("Failed publishing news bulletin:", err);
    return NextResponse.json({ error: "Failed to publish news bulletin" }, { status: 500 });
  }
}

