// Public read-only actions shared by TariffPulse with any Open Agentic Website (callerOrigins: ["*"]).
// Never accesses visitor watchlist state.

import { RegistryData } from "../js/registry-data.js";
import {
  validOrigins,
  validDestinations,
  validCategories,
  lookupAdvisories,
  checkFtaOrigin,
  getComplianceChecklist,
} from "../js/registry-engine.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.getRegistryStateAction());
    actions.register(BridgeActions.lookupAdvisoriesAction());
    actions.register(BridgeActions.checkFtaOriginAction());
    actions.register(BridgeActions.getChecklistAction());
  }

  static getRegistryStateAction() {
    return {
      name: "get_registry_state",
      description: "Read TariffPulse's public 2026 regulatory registry metadata, covered corridors, HS categories, advisory IDs, companion LandedDesk link, and limitations.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({
        registryVersion: RegistryData.REGISTRY_VERSION,
        effectiveDate: RegistryData.EFFECTIVE_DATE,
        origins: validOrigins(),
        destinations: validDestinations(),
        categories: RegistryData.CATEGORIES.map((c) => ({ ...c })),
        advisoryIds: RegistryData.ADVISORIES.map((a) => a.id),
        companionSites: [
          {
            name: "LandedDesk",
            purpose: "Cross-border landed-cost calculator with live ECB FX and SHA-256 commercial quotes.",
            url: RegistryData.COMPANION_LANDED_DESK_URL,
          },
        ],
        limitations: "Reference summaries of public 2026 trade rules only; not binding customs rulings or legal counsel.",
      }),
    };
  }

  static lookupAdvisoriesAction() {
    return {
      name: "lookup_regulatory_advisories",
      description: "Look up active 2026 trade advisories (Section 321/301, EU GPSR/IOSS, UK VAT 135, Japan knitwear, Canada CUSMA, Australia ACCC) by optional origin, destination, and category.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          origin: { type: "string", enum: validOrigins(), description: "Optional origin country code." },
          destination: { type: "string", enum: validDestinations(), description: "Optional destination market code." },
          category: { type: "string", enum: validCategories(), description: "Optional HS product category ID." },
        },
      },
      execute: (args) => lookupAdvisories(args),
    };
  }

  static checkFtaOriginAction() {
    return {
      name: "check_fta_origin_eligibility",
      description: "Check preferential 0% FTA eligibility, proof-of-origin requirements, and caveats for a trade corridor.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["origin", "destination"],
        properties: {
          origin: { type: "string", enum: validOrigins(), description: "Origin country code." },
          destination: { type: "string", enum: validDestinations(), description: "Destination market code." },
          category: { type: "string", enum: validCategories(), description: "Optional HS product category ID." },
        },
      },
      execute: (args) => checkFtaOrigin(args),
    };
  }

  static getChecklistAction() {
    return {
      name: "get_compliance_checklist",
      description: "Return mandatory pre-shipment certifications, safety standards, and labeling rules for a destination market and HS category.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["destination", "category"],
        properties: {
          destination: { type: "string", enum: validDestinations(), description: "Destination market code." },
          category: { type: "string", enum: validCategories(), description: "HS product category ID." },
        },
      },
      execute: (args) => getComplianceChecklist(args),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
