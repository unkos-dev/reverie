---
severity: low
surfaces: [developer, ci, security]
adopted: 2026-12-07
adopted-because: the affected decompression and document calls are not used, and file selection risk is accepted temporarily in development and documentation tooling
lift-when-class: dep-unblocks
lift-when: compatible parent updates resolve fixed packages or remove the affected copies, and Snyk reports none of the named advisories with these ignores removed
---

# Snyk exceptions for development and documentation tooling

`.snyk` records eight advisory decisions covering eleven finding groups across the root, frontend and website projects.
Each rule names a parent path and the reviewed package versions. A different parent or version remains visible in scan
results. The vulnerable packages remain installed.

Every exception was accepted for 30 days and expires at `2027-01-05T16:24:40.342Z`. Reassess the decisions at expiry,
when a compatible fix becomes available, or when dependency paths, callers or input trust change. The
`disregardIfFixable` option makes Snyk disregard an ignore when it identifies an available upgrade or patch.

## Non-applicable calls

The website resolves `domutils` 3.2.2 through `astro > svgo > css-select`. SVGO supplies its own selector adapter, so
this path does not call the affected `domutils` querying, text, feed or document-position helpers. The six advisories
are classified as `not-vulnerable` on this path:

- `SNYK-JS-DOMUTILS-23745866`
- `SNYK-JS-DOMUTILS-23745867`
- `SNYK-JS-DOMUTILS-23745869`
- `SNYK-JS-DOMUTILS-23745872`
- `SNYK-JS-DOMUTILS-23745877`
- `SNYK-JS-DOMUTILS-23745880`

The fixed `domutils` releases start at 4.1.0. The installed `css-select` 6 requires `domutils` `^3.2.2`, and the latest
SVGO still requires `css-select` `^6.0.0`. A compatible parent update is needed.

The root and frontend projects resolve `fflate` 0.8.3 through `@vitest/ui`. Its static report client calls
`decompressSync()` for gzip metadata, which uses gzip, `zlib` or raw DEFLATE decompression. It does not call the
`unzip()` or `unzipSync()` ZIP extraction functions affected by `SNYK-JS-FFLATE-23401432`. This path is classified as
`not-vulnerable`. No fixed `fflate` release exists.

## Accepted file-selection risk

`SNYK-JS-PICOMATCH-23050693` affects `picomatch` 2.3.2 and 4.0.7 in build, test and lint tooling. Recursive `**`
patterns can fail to match names containing newlines. The reviewed callers select repository files. No
security-sensitive exclusion relies on them, and neither resolved copy belongs to the frontend production dependency
closure.

The `temporary-ignore` rules name the current parent packages and versions. The fixed implementation is merged upstream
but has no published release. Reassess if these calls enforce a security exclusion or accept external pattern input.

## Snyk project decisions

The GitHub and CLI projects for the root, frontend and website carry corresponding path-specific decisions. The GitHub
projects are `unkos-dev/reverie:package.json`, `unkos-dev/reverie:frontend/package.json` and
`unkos-dev/reverie:website/package.json`. The CLI projects are `reverie-dev`, `frontend` and `website`, each on `main`.
These decisions share the repository rules' reasons and expiry. Other advisories and projects retain their decisions.

The CLI discovers the root `.snyk` file for the root project. The nested projects receive their corresponding Snyk
project decisions. To verify the repository rules across every project, pass `--policy-path="$PWD/.snyk"` to the scan
command.

Remove each rule and its corresponding project decisions when a compatible fix ships or the affected dependency
disappears. Verify with `snyk test --org=reverie --all-projects --dev` after removing both sets of ignores. Delete this
entry and its README link when all eight advisory decisions are removed.

## Evidence

- [SVG selector adapter](https://github.com/svg/svgo/blob/v4.1.0/lib/xast.js)
- [css-select's default adapter](https://github.com/fb55/css-select/blob/v6.0.0/src/index.ts)
- [Document helper security fixes](https://github.com/fb55/domutils/releases/tag/v4.1.0)
- [Vitest's static report client](https://github.com/vitest-dev/vitest/blob/v5.1.2/packages/ui/client/composables/client/static.ts)
- [Compression library implementation](https://github.com/101arrowz/fflate/blob/v0.8.3/src/index.ts)
- [ZIP extraction advisory](https://security.snyk.io/vuln/SNYK-JS-FFLATE-23401432)
- [File selection advisory](https://security.snyk.io/vuln/SNYK-JS-PICOMATCH-23050693)
