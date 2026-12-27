// Automated test suite for TariffPulse Regulatory Registry.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";
import { ScriptedModel } from "./scripted_model.mjs";
import { lookupAdvisories, checkFtaOrigin, getComplianceChecklist } from "../js/registry-engine.js";

const NETWORK_NAME = "tariff_pulse";
const BASE = "http://localhost:8089";

globalThis.document = StubDocument.fromHtml(
  await readFile(new URL("../index.html", import.meta.url), "utf8"),
  `${BASE}/`
);
globalThis.Option = StubOption;

const { App } = await import("../script.js");
App.page.mount();
const { registerActions } = await import("../site-actions.js");
const { registerActions: registerBridgeActions } = await import("../bridge/bridge-actions.js");
const { AssistantMount } = await import("../site.js");

async function loadBundle() {
  const config = JSON.parse(await readFile(new URL(`../${NETWORK_NAME}.network.json`, import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  return { config, manifest, network: new AgentNetwork(config, NETWORK_NAME) };
}

function scope() {
  return { base: BASE, network: NETWORK_NAME };
}

async function createRegistry() {
  const registry = new ActionRegistry();
  await registerActions({ register: registry.register.bind(registry, scope()) });
  return registry;
}

function refOf(registry, name) {
  for (const entry of registry.catalog(scope())) {
    if (entry.name === name) return entry.ref;
  }
  throw new Error(`Action ${name} not found.`);
}

async function runAction(registry, name, args, confirm = async () => true) {
  const plan = registry.prepare({ kind: "action", action: refOf(registry, name), arguments: args });
  const receipts = await registry.execute(plan, confirm, `test-${name}`);
  return receipts ? receipts[0] : { status: "cancelled" };
}

test("TariffPulse network validates cleanly with 0 errors and 0 warnings", async () => {
  const { manifest, network } = await loadBundle();
  const issues = validateNetwork(network);
  assert.deepEqual(issues.errors, []);
  assert.deepEqual(issues.warnings, []);
  assert.equal(network.findFrontMan(), "tariff_pulse_assistant");
  const registry = await createRegistry();
  assert.deepEqual(
    registry.catalog(scope()).map((c) => c.name).sort(),
    [...manifest.actions.agentTools].sort()
  );
});

test("advisories, FTA Rules of Origin, and HS compliance checklists return grounded 2026 rules", () => {
  const cnUs = lookupAdvisories({ origin: "CN", destination: "US", category: "baby_gear" });
  assert.equal(cnUs.ok, true);
  assert.ok(cnUs.advisories.some((a) => a.id === "ADV-US-321-CN"));

  const mxUsFta = checkFtaOrigin({ origin: "MX", destination: "US", category: "kitchenware_steel" });
  assert.equal(mxUsFta.ok, true);
  assert.equal(mxUsFta.hasPreferentialFta, true);
  assert.match(mxUsFta.agreement, /USMCA/);

  const jpApp = getComplianceChecklist({ destination: "JP", category: "small_appliances" });
  assert.equal(jpApp.ok, true);
  assert.ok(jpApp.requirements.some((r) => r.includes("PSE")));
});

test("irreversible bookmark_regulatory_alert enforces confirmation dialog and SHA-256 digest", async () => {
  const registry = await createRegistry();
  const state = (await runAction(registry, "get_registry_state", {})).result;

  const dialog = AssistantMount.dialogContent({
    action: "bookmark_regulatory_alert",
    origin: BASE,
    effect: "irreversible",
    arguments: { alertId: "ADV-US-321-CN", expectedVersion: state.stateVersion },
  });
  assert.equal(dialog.refusal, undefined);
  assert.equal(dialog.details["Advisory ID"], "ADV-US-321-CN");

  const declined = await runAction(
    registry,
    "bookmark_regulatory_alert",
    { alertId: "ADV-US-321-CN", expectedVersion: state.stateVersion },
    async () => false
  );
  assert.equal(declined.status, "cancelled");
  assert.equal(App.page.bookmarks.length, 0);

  const pinned = await runAction(
    registry,
    "bookmark_regulatory_alert",
    { alertId: "ADV-US-321-CN", expectedVersion: state.stateVersion },
    async () => true
  );
  assert.equal(pinned.status, "succeeded");
  assert.match(pinned.result.sha256, /^[0-9a-f]{64}$/);
  assert.equal(App.page.bookmarks.length, 1);
});

test("public bridge exposes 4 read-only actions to * without leaking session bookmarks", async () => {
  const bridgeRegistry = new ActionRegistry();
  await registerBridgeActions({ register: bridgeRegistry.register.bind(bridgeRegistry, scope()) });
  const catalog = bridgeRegistry.catalog(scope());
  assert.deepEqual(
    catalog.map((c) => c.name).sort(),
    ["check_fta_origin_eligibility", "get_compliance_checklist", "get_registry_state", "lookup_regulatory_advisories"]
  );
  for (const e of catalog) {
    assert.equal(e.effect, "read");
    assert.equal(e.availability, "bridge");
  }
  const fta = await runAction(bridgeRegistry, "check_fta_origin_eligibility", { origin: "VN", destination: "EU" });
  assert.equal(fta.status, "succeeded");
  assert.match(fta.result.agreement, /EVFTA/);
});

test("front agent runs lookup tool end-to-end with scripted model", async () => {
  const loaded = await loadBundle();
  const registry = await createRegistry();
  const model = new ScriptedModel([
    { tool: "website_lookup_regulatory_advisories", arguments: { origin: "CN", destination: "US" } },
    { text: "Section 321 de minimis is suspended for China-origin goods entering the US (ADV-US-321-CN)." },
  ]);
  const ctx = {
    network: loaded.network,
    manifest: loaded.manifest,
    actions: registry,
    baseOrigin: BASE,
    displayOrigin: new URL(BASE).host,
    trace: new TraceBus(),
    isTop: true,
    frontMan: "tariff_pulse_assistant",
    history: [],
    llm: model,
    confirmWebsiteActions: async () => true,
  };
  const out = await runAgent(ctx, "tariff_pulse_assistant", "Check CN to US advisories", 0);
  assert.match(out.text, /ADV-US-321-CN/);
});
