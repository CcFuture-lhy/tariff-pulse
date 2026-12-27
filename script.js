// TariffPulse page controller and shared operations for both UI controls and site-actions.js.
import { RegistryData } from "./js/registry-data.js";
import {
  validOrigins,
  validDestinations,
  validCategories,
  lookupAdvisories,
  checkFtaOrigin,
  getComplianceChecklist,
  computeDigest,
} from "./js/registry-engine.js";

class TariffPulsePage {
  constructor() {
    this.filter = { origin: "CN", destination: "US", category: "baby_gear" };
    this.stateVersion = 1;
    this.bookmarks = [];
    this.els = {};
  }

  mount() {
    if (typeof document === "undefined") return;
    this.els = {
      filterForm: document.querySelector("#filter-form"),
      origin: document.querySelector("#origin-select"),
      destination: document.querySelector("#destination-select"),
      category: document.querySelector("#category-select"),
      filterError: document.querySelector("#filter-error"),
      versionIndicator: document.querySelector("#version-indicator"),
      advisoryCount: document.querySelector("#advisory-count"),
      advisoriesList: document.querySelector("#advisories-list"),
      ftaBadge: document.querySelector("#fta-badge"),
      ftaBox: document.querySelector("#fta-box"),
      checklistItems: document.querySelector("#checklist-items"),
      bookmarkForm: document.querySelector("#bookmark-form"),
      alertIdSelect: document.querySelector("#alert-id-select"),
      bookmarkError: document.querySelector("#bookmark-error"),
      watchlistEntries: document.querySelector("#watchlist-entries"),
      companionLink: document.querySelector("#companion-landed-desk-link"),
      limitationsNote: document.querySelector("#limitations-note"),
    };

    this.populateSelects();
    this.bindEvents();
    this.syncInputs();
    this.renderAll();
  }

  populateSelects() {
    if (this.els.origin) {
      this.els.origin.innerHTML = "";
      for (const code of RegistryData.ORIGINS) {
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = code;
        this.els.origin.appendChild(opt);
      }
    }
    if (this.els.destination) {
      this.els.destination.innerHTML = "";
      for (const code of RegistryData.DESTINATIONS) {
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = code;
        this.els.destination.appendChild(opt);
      }
    }
    if (this.els.category) {
      this.els.category.innerHTML = "";
      for (const cat of RegistryData.CATEGORIES) {
        const opt = document.createElement("option");
        opt.value = cat.id;
        opt.textContent = `${cat.name} (${cat.hsChapter})`;
        this.els.category.appendChild(opt);
      }
    }
    if (this.els.alertIdSelect) {
      this.els.alertIdSelect.innerHTML = "";
      for (const adv of RegistryData.ADVISORIES) {
        const opt = document.createElement("option");
        opt.value = adv.id;
        opt.textContent = `${adv.id} — ${adv.title}`;
        this.els.alertIdSelect.appendChild(opt);
      }
    }
  }

  bindEvents() {
    this.els.filterForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      const res = this.setCorridorFilter({
        origin: this.els.origin?.value,
        destination: this.els.destination?.value,
        category: this.els.category?.value,
      });
      if (!res.ok && this.els.filterError) {
        this.els.filterError.textContent = res.reason;
        this.els.filterError.hidden = false;
      }
    });

    this.els.bookmarkForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const alertId = this.els.alertIdSelect?.value;
      const res = await this.bookmarkAlert({ alertId, expectedVersion: this.stateVersion });
      if (!res.ok && this.els.bookmarkError) {
        this.els.bookmarkError.textContent = res.reason;
        this.els.bookmarkError.hidden = false;
      }
    });
  }

  syncInputs() {
    if (this.els.origin) this.els.origin.value = this.filter.origin;
    if (this.els.destination) this.els.destination.value = this.filter.destination;
    if (this.els.category) this.els.category.value = this.filter.category;
  }

  originCodes() { return validOrigins(); }
  destinationCodes() { return validDestinations(); }
  categoryIds() { return validCategories(); }
  advisoryIds() { return RegistryData.ADVISORIES.map((a) => a.id); }

  getState() {
    return {
      registryVersion: RegistryData.REGISTRY_VERSION,
      effectiveDate: RegistryData.EFFECTIVE_DATE,
      stateVersion: this.stateVersion,
      activeFilter: { ...this.filter },
      origins: validOrigins(),
      destinations: validDestinations(),
      categories: RegistryData.CATEGORIES.map((c) => ({ ...c })),
      advisoryIds: this.advisoryIds(),
      activeAdvisories: lookupAdvisories(this.filter),
      activeFta: checkFtaOrigin(this.filter),
      activeChecklist: getComplianceChecklist({ destination: this.filter.destination, category: this.filter.category }),
      watchlistCount: this.bookmarks.length,
      companionSites: [
        {
          name: "LandedDesk",
          purpose: "Deterministic cross-border landed-cost calculator with live ECB FX and SHA-256 quotes.",
          url: this.els.companionLink?.href || RegistryData.COMPANION_LANDED_DESK_URL,
        },
      ],
      limitations: this.els.limitationsNote?.textContent?.trim() || "Reference summaries only; not binding legal or customs rulings.",
    };
  }

  lookupAdvisories(args) { return lookupAdvisories(args); }
  checkFtaOrigin(args) { return checkFtaOrigin(args); }
  getComplianceChecklist(args) { return getComplianceChecklist(args); }

  setCorridorFilter(partial) {
    const next = { ...this.filter, ...(partial || {}) };
    const adv = lookupAdvisories(next);
    if (!adv.ok) return adv;
    const fta = checkFtaOrigin(next);
    if (!fta.ok) return fta;
    this.filter = {
      origin: String(next.origin).trim().toUpperCase(),
      destination: String(next.destination).trim().toUpperCase(),
      category: String(next.category).trim(),
    };
    this.stateVersion += 1;
    if (this.els.filterError) {
      this.els.filterError.textContent = "";
      this.els.filterError.hidden = true;
    }
    this.syncInputs();
    this.renderAll();
    return {
      ok: true,
      stateVersion: this.stateVersion,
      activeFilter: { ...this.filter },
      advisoryCount: adv.advisoryCount,
      ftaAgreement: fta.agreement,
    };
  }

  checkBookmarkAlert(args) {
    if (!args || typeof args !== "object") {
      return { ok: false, reason: "Alert ID and expectedVersion are required." };
    }
    const alertId = String(args.alertId || "").trim();
    const found = RegistryData.ADVISORIES.find((a) => a.id === alertId);
    if (!found) {
      return { ok: false, reason: `Unknown advisory ID "${alertId}". Choose one of: ${this.advisoryIds().join(", ")}.` };
    }
    if (!Number.isInteger(args.expectedVersion) || args.expectedVersion !== this.stateVersion) {
      return {
        ok: false,
        reason: `Registry state changed (expected version ${args.expectedVersion}, current is ${this.stateVersion}). Read get_registry_state first.`,
      };
    }
    if (this.bookmarks.some((b) => b.alertId === alertId)) {
      return { ok: false, reason: `Advisory "${alertId}" is already pinned in this session's watchlist.` };
    }
    return { ok: true, advisory: found };
  }

  async bookmarkAlert(args) {
    const check = this.checkBookmarkAlert(args);
    if (!check.ok) return check;
    if (this.els.bookmarkError) {
      this.els.bookmarkError.textContent = "";
      this.els.bookmarkError.hidden = true;
    }
    const payload = {
      alertId: check.advisory.id,
      severity: check.advisory.severity,
      title: check.advisory.title,
      effectiveDate: check.advisory.effectiveDate,
      pinnedAtUtc: new Date().toISOString(),
      registryVersion: RegistryData.REGISTRY_VERSION,
    };
    const sha256 = await computeDigest(payload);
    const entry = { ...payload, sha256 };
    this.bookmarks.unshift(entry);
    this.renderWatchlist();
    return {
      ok: true,
      alertId: entry.alertId,
      title: entry.title,
      severity: entry.severity,
      sha256,
      sly_data: { last_watchlist_digest: sha256 },
    };
  }

  renderAll() {
    if (this.els.versionIndicator) this.els.versionIndicator.textContent = `v${this.stateVersion}`;
    this.renderAdvisories();
    this.renderFtaAndChecklist();
    this.renderWatchlist();
  }

  renderAdvisories() {
    if (!this.els.advisoriesList) return;
    const res = lookupAdvisories(this.filter);
    if (this.els.advisoryCount) {
      this.els.advisoryCount.textContent = `${res.advisoryCount} active (${res.highSeverityCount} high)`;
    }
    this.els.advisoriesList.innerHTML = "";
    if (!res.advisories.length) {
      const p = document.createElement("p");
      p.textContent = "No special 2026 tariff advisories flagged for this exact corridor.";
      this.els.advisoriesList.appendChild(p);
      return;
    }
    for (const a of res.advisories) {
      const card = document.createElement("article");
      card.className = `advisory-card sev-${a.severity.toLowerCase()}`;
      const head = document.createElement("div");
      head.className = "advisory-head";
      const idSpan = document.createElement("span");
      idSpan.className = "advisory-id";
      idSpan.textContent = `${a.id} · Effective ${a.effectiveDate}`;
      const sev = document.createElement("span");
      sev.className = "sev-pill";
      sev.textContent = a.severity;
      head.append(idSpan, sev);

      const h3 = document.createElement("h3");
      h3.className = "advisory-title";
      h3.textContent = a.title;

      const copy = document.createElement("p");
      copy.className = "advisory-copy";
      copy.textContent = a.summary;

      const act = document.createElement("p");
      act.className = "advisory-action";
      act.textContent = `Action: ${a.actionRequired} (${a.agency})`;

      card.append(head, h3, copy, act);
      this.els.advisoriesList.appendChild(card);
    }
  }

  renderFtaAndChecklist() {
    const fta = checkFtaOrigin(this.filter);
    const chk = getComplianceChecklist({ destination: this.filter.destination, category: this.filter.category });
    if (this.els.ftaBadge) {
      this.els.ftaBadge.textContent = fta.hasPreferentialFta ? "Preferential FTA" : "WTO MFN";
    }
    if (this.els.ftaBox) {
      this.els.ftaBox.innerHTML = "";
      const p1 = document.createElement("p");
      p1.textContent = `Agreement (${fta.corridor}): ${fta.agreement} — ${fta.preferentialDutyRate}`;
      const p2 = document.createElement("p");
      p2.textContent = `Proof of Origin: ${fta.proofDocument}`;
      const p3 = document.createElement("p");
      p3.textContent = `Caveat: ${fta.surchargeCaveat}`;
      this.els.ftaBox.append(p1, p2, p3);
    }
    if (this.els.checklistItems) {
      this.els.checklistItems.innerHTML = "";
      for (const item of chk.requirements || []) {
        const li = document.createElement("li");
        li.textContent = item;
        this.els.checklistItems.appendChild(li);
      }
    }
  }

  renderWatchlist() {
    if (!this.els.watchlistEntries) return;
    this.els.watchlistEntries.innerHTML = "";
    if (!this.bookmarks.length) {
      const p = document.createElement("p");
      p.textContent = "No advisories pinned in this session yet.";
      this.els.watchlistEntries.appendChild(p);
      return;
    }
    for (const b of this.bookmarks) {
      const card = document.createElement("div");
      card.className = "bookmark-card";
      const title = document.createElement("strong");
      title.textContent = `${b.alertId} (${b.severity}) — ${b.title}`;
      const dig = document.createElement("div");
      dig.className = "digest-line";
      dig.textContent = `SHA-256: ${b.sha256}`;
      card.append(title, dig);
      this.els.watchlistEntries.appendChild(card);
    }
  }
}

export class App {
  static page = new TariffPulsePage();
}

if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.page.mount());
  } else {
    App.page.mount();
  }
}
