// Registers TariffPulse's local page operations with the Open Agentic Web browser runtime.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getRegistryStateAction());
    actions.register(SiteActions.lookupAdvisoriesAction());
    actions.register(SiteActions.checkFtaOriginAction());
    actions.register(SiteActions.getChecklistAction());
    actions.register(SiteActions.bookmarkAlertAction());
  }

  static getRegistryStateAction() {
    return {
      name: "get_registry_state",
      description: "Read TariffPulse's registry version, stateVersion, active corridor filter, available origins, destinations, HS categories, advisory IDs, companion LandedDesk link, and limitations.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static lookupAdvisoriesAction() {
    return {
      name: "lookup_regulatory_advisories",
      description: "Look up active 2026 cross-border regulatory advisories (Section 321/301, EU GPSR/IOSS, UK VAT 135, Japan knitwear exclusion, Canada CUSMA, Australia ACCC) filtered by optional origin, destination, and category.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          origin: { type: "string", enum: App.page.originCodes(), description: "Optional origin country code." },
          destination: { type: "string", enum: App.page.destinationCodes(), description: "Optional destination market code." },
          category: { type: "string", enum: App.page.categoryIds(), description: "Optional HS product category ID." },
        },
      },
      execute: (args) => App.page.lookupAdvisories(args),
    };
  }

  static checkFtaOriginAction() {
    return {
      name: "check_fta_origin_eligibility",
      description: "Check whether a corridor qualifies for preferential 0% FTA duty (USMCA, CUSMA, EU-UK TCA, EVFTA, EU-Japan EPA, UK-Japan CEPA, ChAFTA, CPTPP) and return required origin proofs and caveats.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["origin", "destination"],
        properties: {
          origin: { type: "string", enum: App.page.originCodes(), description: "Origin country code." },
          destination: { type: "string", enum: App.page.destinationCodes(), description: "Destination market code." },
          category: { type: "string", enum: App.page.categoryIds(), description: "Optional HS product category ID." },
        },
      },
      execute: (args) => App.page.checkFtaOrigin(args),
    };
  }

  static getChecklistAction() {
    return {
      name: "get_compliance_checklist",
      description: "Return mandatory pre-shipment certifications, labeling rules, and safety standards for a destination market and HS product category.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["destination", "category"],
        properties: {
          destination: { type: "string", enum: App.page.destinationCodes(), description: "Destination market code." },
          category: { type: "string", enum: App.page.categoryIds(), description: "HS product category ID." },
        },
      },
      execute: (args) => App.page.getComplianceChecklist(args),
    };
  }

  static bookmarkAlertAction() {
    return {
      name: "bookmark_regulatory_alert",
      description: "Pin an active regulatory advisory ID to this session's immutable SHA-256 watchlist. Call get_registry_state first for the latest stateVersion and valid alertId. The browser asks the visitor to confirm first.",
      effect: "irreversible",
      slyData: { reads: [], writes: ["last_watchlist_digest"] },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["alertId", "expectedVersion"],
        properties: {
          alertId: { type: "string", enum: App.page.advisoryIds(), description: "Advisory ID from get_registry_state." },
          expectedVersion: { type: "integer", minimum: 1, description: "Latest stateVersion from get_registry_state." },
        },
      },
      execute: (args) => App.page.bookmarkAlert(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
