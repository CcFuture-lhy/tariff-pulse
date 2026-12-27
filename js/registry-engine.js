// Pure deterministic regulatory advisory lookup, FTA Rules-of-Origin checker,
// HS compliance checklist resolver, and SHA-256 watchlist digest sealer for TariffPulse.

import { RegistryData } from "./registry-data.js";

export function validOrigins() { return [...RegistryData.ORIGINS]; }
export function validDestinations() { return [...RegistryData.DESTINATIONS]; }
export function validCategories() { return RegistryData.CATEGORIES.map((c) => c.id); }

export function findCategory(id) {
  return RegistryData.CATEGORIES.find((c) => c.id === id) || null;
}

export function lookupAdvisories(args = {}) {
  const origin = args.origin ? String(args.origin).trim().toUpperCase() : null;
  const destination = args.destination ? String(args.destination).trim().toUpperCase() : null;
  const category = args.category ? String(args.category).trim() : null;

  if (origin && !RegistryData.ORIGINS.includes(origin)) {
    return { ok: false, reason: `Unsupported origin "${origin}". Choose one of: ${RegistryData.ORIGINS.join(", ")}.` };
  }
  if (destination && !RegistryData.DESTINATIONS.includes(destination)) {
    return { ok: false, reason: `Unsupported destination "${destination}". Choose one of: ${RegistryData.DESTINATIONS.join(", ")}.` };
  }
  if (category && !findCategory(category)) {
    return { ok: false, reason: `Unsupported category "${category}".` };
  }

  const matched = RegistryData.ADVISORIES.filter((adv) => {
    const okOrig = !origin || adv.origins.includes(origin);
    const okDest = !destination || adv.destinations.includes(destination);
    const okCat = !category || adv.categories.includes("ALL") || adv.categories.includes(category);
    return okOrig && okDest && okCat;
  });

  const highCount = matched.filter((a) => a.severity === "HIGH").length;
  return {
    ok: true,
    registryVersion: RegistryData.REGISTRY_VERSION,
    filter: { origin: origin || "ANY", destination: destination || "ANY", category: category || "ANY" },
    advisoryCount: matched.length,
    highSeverityCount: highCount,
    advisories: matched.map((a) => ({
      id: a.id,
      severity: a.severity,
      effectiveDate: a.effectiveDate,
      title: a.title,
      summary: a.summary,
      actionRequired: a.actionRequired,
      agency: a.agency,
      sourceUrl: a.sourceUrl,
    })),
  };
}

export function checkFtaOrigin(args = {}) {
  const origin = String(args.origin || "").trim().toUpperCase();
  const destination = String(args.destination || "").trim().toUpperCase();
  const category = args.category ? String(args.category).trim() : "baby_gear";

  if (!RegistryData.ORIGINS.includes(origin)) {
    return { ok: false, reason: `Unsupported origin "${origin}". Choose one of: ${RegistryData.ORIGINS.join(", ")}.` };
  }
  if (!RegistryData.DESTINATIONS.includes(destination)) {
    return { ok: false, reason: `Unsupported destination "${destination}". Choose one of: ${RegistryData.DESTINATIONS.join(", ")}.` };
  }
  const cat = findCategory(category);
  if (!cat) {
    return { ok: false, reason: `Unsupported category "${category}".` };
  }

  const pair = `${origin}->${destination}`;
  if (origin === destination) {
    return {
      ok: true,
      corridor: pair,
      categoryName: cat.name,
      hsChapter: cat.hsChapter,
      hasPreferentialFta: true,
      agreement: "Domestic customs territory",
      preferentialDutyRate: "0% (no import customs)",
      proofDocument: "Domestic commercial invoice",
      originCriteria: "Intra-territory shipment",
      surchargeCaveat: "No import tariffs apply.",
      sourceUrl: RegistryData.COMPANION_LANDED_DESK_URL,
    };
  }

  const fta = RegistryData.FTA_RULES[pair];
  if (!fta) {
    return {
      ok: true,
      corridor: pair,
      categoryName: cat.name,
      hsChapter: cat.hsChapter,
      hasPreferentialFta: false,
      agreement: "None (Standard WTO MFN + applicable bilateral surcharges)",
      preferentialDutyRate: "Standard MFN duty applies",
      proofDocument: "Standard Commercial Invoice + Packing List + Certificate of Origin (non-preferential)",
      originCriteria: "No bilateral zero-duty FTA covers this corridor in the 2026 schedule.",
      surchargeCaveat: origin === "CN" && destination === "US"
        ? "US Section 301 + reciprocal surcharges apply and Section 321 de minimis is suspended."
        : "Check destination de minimis threshold and import VAT/GST.",
      sourceUrl: RegistryData.COMPANION_LANDED_DESK_URL,
    };
  }

  return {
    ok: true,
    corridor: pair,
    categoryName: cat.name,
    hsChapter: cat.hsChapter,
    hasPreferentialFta: true,
    ...fta,
  };
}

export function getComplianceChecklist(args = {}) {
  const destination = String(args.destination || "").trim().toUpperCase();
  const category = String(args.category || "").trim();

  if (!RegistryData.DESTINATIONS.includes(destination)) {
    return { ok: false, reason: `Unsupported destination "${destination}". Choose one of: ${RegistryData.DESTINATIONS.join(", ")}.` };
  }
  const cat = findCategory(category);
  if (!cat) {
    return { ok: false, reason: `Unsupported category "${category}".` };
  }

  const items = RegistryData.COMPLIANCE_CHECKLISTS[category]?.[destination] || [];
  return {
    ok: true,
    registryVersion: RegistryData.REGISTRY_VERSION,
    destination,
    category,
    categoryName: cat.name,
    hsChapter: cat.hsChapter,
    requirementCount: items.length,
    requirements: [...items],
  };
}

export async function computeDigest(payload) {
  const keys = Object.keys(payload).sort();
  const canonical = "{" + keys.map((k) => `${JSON.stringify(k)}:${JSON.stringify(payload[k])}`).join(",") + "}";
  const hashBuf = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
