# TariffPulse — Open Agentic 2026 Regulatory, De Minimis & FTA Origin Registry

TariffPulse is a public, browser-native **Open Agentic Website** (MVP Profile 0.3) that publishes structured 2026 cross-border trade advisories (Section 321/301, EU GPSR/IOSS, UK GBP 135 VAT, Japan knitwear exclusions, Canada CUSMA, Australia ACCC), FTA Rules-of-Origin documentation (`USMCA`, `CUSMA`, `EU-UK TCA`, `EVFTA`, `EU-Japan EPA`, `UK-Japan CEPA`, `ChAFTA`, `CPTPP`), and mandatory HS safety certification checklists.

It serves as a public callable peer node (`callerOrigins: ["*"]`) in the federated trade mesh alongside [LandedDesk](https://ccfuture-lhy.github.io/landed-desk/).

## Public Peer Bridge (`callerOrigins: ["*"]`)

Any Open Agentic Website can call `https://ccfuture-lhy.github.io/tariff-pulse/tariff_pulse` to invoke four read-only actions without exposing visitor session data:
- `get_registry_state`
- `lookup_regulatory_advisories`
- `check_fta_origin_eligibility`
- `get_compliance_checklist`

## Run & Verify Locally

```bash
node ../legit_hunt/agentic-web-ref/skills/agentify-website/scripts/build_network.mjs tariff_pulse.hocon --manifest agent-manifest.json --check
node --test "tests/*.test.mjs"
```

## License

MIT — see [LICENSE](./LICENSE).
