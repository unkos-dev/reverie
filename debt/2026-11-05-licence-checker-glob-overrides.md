---
severity: medium
surfaces: [developer, ci]
adopted: 2026-11-05
adopted-because: graphql-config requires a vulnerable `minimatch` major version
lift-when-class: dep-unblocks
lift-when: graphql-config resolves no `minimatch` version affected by GHSA-g3hv-75wg-m249 or GHSA-c859-jr93-m5j4 without the override, and a frozen install, schema lint and licence checks pass
---

# GraphQL config `minimatch` override

The workspace overrides `minimatch@10` with `11.0.8`. The schema lint tool's dependency `graphql-config` requires
`minimatch` 10, whose `10.2.6` release is affected by
[GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and
[GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4). The matching APIs `graphql-config` uses remain
available in `minimatch` 11.

Remove the override when `graphql-config` resolves no version affected by either advisory without it. A frozen install,
`just js::schema-lint` and `just js::licenses` must pass. Delete this entry and its README link with the override.
