/**
 * SIPIP GIS Crime Hotspot & Heat Map Mapper (Nagpur Metropolitan Area)
 * Maps complaints and CCTV camera coordinates onto Nagpur localities for spatial crime-rate analysis.
 */

import { Complaint, Case, CctvDetection } from "./types";

export interface GeoHotspotZone {
  id: string;
  name: string;
  station: string;
  lat: number;
  lng: number;
  x: number; // Cartographic X (0 - 1000)
  y: number; // Cartographic Y (0 - 620)
  keywords: string[];
}

export const NAGPUR_MICRO_ZONES: GeoHotspotZone[] = [
  {
    id: "zone-sitabuldi-core",
    name: "Sitabuldi Main Rd & Variety Sq",
    station: "Sitabuldi (demo)",
    lat: 21.1448,
    lng: 79.0825,
    x: 495,
    y: 285,
    keywords: ["bata", "variety", "munje", "temple bazaar", "glocal"],
  },
  {
    id: "zone-sitabuldi-transit",
    name: "Mor Bhavan & Metro Interchange",
    station: "Sitabuldi (demo)",
    lat: 21.1476,
    lng: 79.0848,
    x: 525,
    y: 255,
    keywords: ["mor bhavan", "jhansi rani", "interchange", "railway station", "kasturchand", "maharajbagh"],
  },
  {
    id: "zone-dhantoli",
    name: "Dhantoli / Yashwant Stadium",
    station: "Sitabuldi (demo)",
    lat: 21.1355,
    lng: 79.0815,
    x: 492,
    y: 345,
    keywords: ["dhantoli", "yashwant stadium"],
  },
  {
    id: "zone-dharampeth-core",
    name: "Dharampeth & Gokulpeth Market",
    station: "Dharampeth (demo)",
    lat: 21.1422,
    lng: 79.0598,
    x: 335,
    y: 285,
    keywords: ["shivaji nagar", "gokulpeth", "whc road", "batukbhai", "traffic park", "traffic children"],
  },
  {
    id: "zone-ramdaspeth",
    name: "Ramdaspeth & Laxmi Nagar",
    station: "Dharampeth (demo)",
    lat: 21.1325,
    lng: 79.0645,
    x: 375,
    y: 350,
    keywords: ["ramdaspeth", "laxmi nagar", "canal road"],
  },
  {
    id: "zone-ambazari",
    name: "Ambazari / Ramnagar Corridor",
    station: "Dharampeth (demo)",
    lat: 21.1385,
    lng: 79.0445,
    x: 225,
    y: 305,
    keywords: ["ambazari", "ramnagar", "hill road", "futala"],
  },
  {
    id: "zone-sadar-core",
    name: "Sadar Residency Rd & RBI Sq",
    station: "Sadar (demo)",
    lat: 21.1585,
    lng: 79.0785,
    x: 470,
    y: 185,
    keywords: ["residency", "reserve bank", "kingsway", "mount road", "mangalwari", "sadar police"],
  },
  {
    id: "zone-sadar-north",
    name: "Byramji Town & Chaoni (Katol Rd)",
    station: "Sadar (demo)",
    lat: 21.1695,
    lng: 79.0715,
    x: 415,
    y: 120,
    keywords: ["byramji", "chaoni", "katol", "poonam chambers", "chhindwara"],
  },
  {
    id: "zone-itwari-bazaar",
    name: "Itwari Wholesale & Sarafa Bazaar",
    station: "Itwari (demo)",
    lat: 21.1528,
    lng: 79.1055,
    x: 675,
    y: 255,
    keywords: ["kirana oli", "sarafa", "shahid chowk", "mirchi", "golbazaar", "loha oli", "telipura"],
  },
  {
    id: "zone-itwari-cotton",
    name: "Cotton Market & Subhash Rd",
    station: "Itwari (demo)",
    lat: 21.1482,
    lng: 79.0955,
    x: 615,
    y: 295,
    keywords: ["cotton market", "subhash road", "bhandara road", "teen nal", "gandhi statue"],
  },
  {
    id: "zone-lakadganj-mayo",
    name: "Mayo Hospital & Hansapuri",
    station: "Lakadganj (demo)",
    lat: 21.1545,
    lng: 79.1005,
    x: 645,
    y: 210,
    keywords: ["mayo", "hansapuri", "daga", "gandhibagh", "central avenue", "telephone exchange"],
  },
  {
    id: "zone-lakadganj-east",
    name: "Lakadganj, Shastri Nagar & Pardi",
    station: "Lakadganj (demo)",
    lat: 21.1538,
    lng: 79.1295,
    x: 825,
    y: 230,
    keywords: ["marwadi", "shastri nagar", "garoba", "pardi", "quetta"],
  },
  {
    id: "zone-wardha-pratap",
    name: "Pratap Nagar & Chhatrapati Sq",
    station: "Wardha Road (demo)",
    lat: 21.1145,
    lng: 79.0645,
    x: 390,
    y: 440,
    keywords: ["pratap nagar", "chhatrapati", "hotel pride", "sai mandir"],
  },
  {
    id: "zone-wardha-manish",
    name: "Manish Nagar, Somalwada & Ujjwal",
    station: "Wardha Road (demo)",
    lat: 21.0965,
    lng: 79.0695,
    x: 475,
    y: 505,
    keywords: ["manish nagar", "somalwada", "ujjwal"],
  },
  {
    id: "zone-besa",
    name: "Besa & Pipla Link Road",
    station: "Wardha Road (demo)",
    lat: 21.0845,
    lng: 79.0885,
    x: 590,
    y: 545,
    keywords: ["besa", "pipla", "podar"],
  },
];

const STATION_FALLBACK_ZONE: Record<string, string> = {
  sitabuldi: "zone-sitabuldi-core",
  dharampeth: "zone-dharampeth-core",
  sadar: "zone-sadar-core",
  itwari: "zone-itwari-bazaar",
  lakadganj: "zone-lakadganj-mayo",
  "wardha road": "zone-wardha-manish",
};

export function mapLocationToZone(location: string, station: string): GeoHotspotZone {
  const locLower = (location || "").toLowerCase();
  for (const z of NAGPUR_MICRO_ZONES) {
    if (z.keywords.some((kw) => locLower.includes(kw))) {
      return z;
    }
  }
  const stLower = (station || "").toLowerCase();
  for (const [stKey, zoneId] of Object.entries(STATION_FALLBACK_ZONE)) {
    if (stLower.includes(stKey)) {
      return NAGPUR_MICRO_ZONES.find((z) => z.id === zoneId) || NAGPUR_MICRO_ZONES[0];
    }
  }
  return NAGPUR_MICRO_ZONES[0];
}

export function buildCrimeHeatmap(params: {
  complaints: Complaint[];
  cases: Case[];
  cctvDetections: CctvDetection[];
  incidentTypeFilter?: string;
}) {
  const { complaints, cases, cctvDetections, incidentTypeFilter } = params;

  const filtered =
    incidentTypeFilter && incidentTypeFilter !== "ALL"
      ? complaints.filter((c) => c.incidentType === incidentTypeFilter)
      : complaints;

  // Aggregate by micro-zone
  const zoneBuckets = new Map<
    string,
    {
      zone: GeoHotspotZone;
      count: number;
      activeCases: number;
      byType: Record<string, number>;
      recentComplaints: Array<{
        id: string;
        complaintNumber: string;
        incidentType: string;
        location: string;
        status: string;
        caseId?: string;
      }>;
    }
  >();

  for (const z of NAGPUR_MICRO_ZONES) {
    zoneBuckets.set(z.id, {
      zone: z,
      count: 0,
      activeCases: 0,
      byType: {},
      recentComplaints: [],
    });
  }

  // Aggregate by station
  const stationStats = new Map<
    string,
    {
      station: string;
      count: number;
      activeCases: number;
      byType: Record<string, number>;
    }
  >();

  for (const c of filtered) {
    const zone = mapLocationToZone(c.location, c.station);
    const bucket = zoneBuckets.get(zone.id)!;
    bucket.count += 1;
    if (c.caseId) bucket.activeCases += 1;
    bucket.byType[c.incidentType] = (bucket.byType[c.incidentType] || 0) + 1;
    if (bucket.recentComplaints.length < 8) {
      bucket.recentComplaints.push({
        id: c.id,
        complaintNumber: c.complaintNumber,
        incidentType: c.incidentType,
        location: c.location,
        status: c.status,
        caseId: c.caseId,
      });
    }

    const stName = c.station || "Sitabuldi (demo)";
    if (!stationStats.has(stName)) {
      stationStats.set(stName, { station: stName, count: 0, activeCases: 0, byType: {} });
    }
    const st = stationStats.get(stName)!;
    st.count += 1;
    if (c.caseId) st.activeCases += 1;
    st.byType[c.incidentType] = (st.byType[c.incidentType] || 0) + 1;
  }

  const maxZoneCount = Math.max(1, ...Array.from(zoneBuckets.values()).map((b) => b.count));

  const hotspots = Array.from(zoneBuckets.values())
    .map((b) => {
      const intensity = Math.round((b.count / maxZoneCount) * 100) / 100;
      const topType =
        Object.entries(b.byType).sort((a, z) => z[1] - a[1])[0]?.[0] || "NONE";
      const riskLevel =
        b.count === 0
          ? "NONE"
          : intensity >= 0.72
          ? "CRITICAL"
          : intensity >= 0.45
          ? "HIGH"
          : "MODERATE";
      return {
        ...b.zone,
        count: b.count,
        activeCases: b.activeCases,
        intensity,
        riskLevel,
        dominantCrime: topType,
        byType: b.byType,
        recentComplaints: b.recentComplaints,
      };
    })
    .sort((a, b) => b.count - a.count);

  const stations = Array.from(stationStats.values())
    .map((s) => {
      const topType =
        Object.entries(s.byType).sort((a, z) => z[1] - a[1])[0]?.[0] || "NONE";
      return {
        ...s,
        sharePct: filtered.length > 0 ? Math.round((s.count / filtered.length) * 1000) / 10 : 0,
        dominantCrime: topType,
      };
    })
    .sort((a, b) => b.count - a.count);

  const cameraPins = cctvDetections.map((d) => {
    const z = mapLocationToZone(d.location, d.station);
    return {
      id: d.id,
      cameraId: d.cameraId,
      cameraName: d.cameraName,
      station: d.station,
      location: d.location,
      verificationStatus: d.verificationStatus,
      x: z.x + (d.cameraId.charCodeAt(d.cameraId.length - 1) % 24) - 12,
      y: z.y + (d.cameraId.charCodeAt(d.cameraId.length - 2) % 24) - 12,
    };
  });

  return {
    totalComplaints: filtered.length,
    totalCases: cases.length,
    topStation: stations[0] || null,
    topZone: hotspots[0] || null,
    hotspots,
    stations,
    cameraPins,
  };
}

