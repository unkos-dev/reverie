# Contributing to Reverie

Thanks for your interest in contributing. Reverie is a self-hosted ebook library manager built for the open-source
self-hosting community. The project is pre-v1.0 and opinionated: not every proposal will fit the direction, and the
maintainer may close issues or PRs that are outside scope. If you're unsure whether an idea fits, open a discussion or a
lightweight issue before sinking time into code.

## Community standards

This project follows the project [Code of Conduct](CODE_OF_CONDUCT.md). Participation in issues, PRs, and discussions is
expected to meet its standards.

**Security issues are reported privately, not through issues.** Use
[GitHub Security Advisories](https://github.com/unkos-dev/reverie/security/advisories/new). See
[SECURITY.md](SECURITY.md) for scope, response timeframes, and the project's threat model.

## Developer Certificate of Origin

Contributions are accepted under the [Developer Certificate of Origin v1.1](https://developercertificate.org/) (DCO).
You keep the copyright of your work; every contribution is licensed to the project under the same AGPL-3.0 terms the
project ships under (inbound = outbound). Signing off certifies that you wrote the contribution, or otherwise have the
right to submit it under that license.

Add the trailer to each commit with `git commit -s` (or `--signoff`):

```text
Signed-off-by: Your Name <your-email@example.com>
```

CI blocks pull requests that contain commits without the trailer, and the repository's commit-msg hook rejects an
unsigned commit locally before it is created.

## Commit messages and branches

This project uses [Conventional Commits](https://www.conventionalcommits.org/). All commit messages follow:

```text
<type>(<scope>): <description>
```

The accepted types are the
[config-conventional](https://github.com/conventional-changelog/commitlint/tree/master/%40commitlint/config-conventional)
set, enforced by commitlint on every commit: `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`,
`revert`, `style`, `test`.

Branch names use the same type as their prefix (`feat/`, `fix/`, `refactor/`, and so on through the same list). Breaking
changes append `!` after the type or scope and explain the break in a `BREAKING CHANGE:` footer. Reverts use the
`revert` type with a footer naming the commit being reverted (`Refs: <sha>`).

The local `commit-msg` hook lints the full commit message. CI lints the subjects of the commits in the pull request and
the pull request title. Squash merging makes the title the commit subject on `main`.

## Development setup

Simplest path, full stack in Docker:

```bash
git clone https://github.com/unkos-dev/reverie.git
cd reverie
just dev-up
```

`just db-up` generates private credentials outside the checkout and reuses them on restart. Existing volumes without
retained state refuse startup. Restore their original state or coordinate a destructive
`just db-reset <confirmed-volume>` after confirming the actual project, container, mounted volume and affected
consumers. Reset preserves valid retained credentials but permanently deletes development data. See the
[backend database instructions](../backend/README.md#development-database) for state permissions, explicit overrides,
older-checkout compatibility and forced-termination cleanup limits.

Set `REVERIE_COMPOSE_ENV` to run a second, deliberately separate stack with its own volume and database
(`REVERIE_COMPOSE_ENV=stage` gives project `reverie_stage` and volume `reverie_stage_pgdata`). Export it in your shell
or put it in `docker/.env`, which is the dotenv file Compose loads for this project; the backend discovers no env file
of its own, so a repository `.env` has no effect on it. Environment stacks still share the published `127.0.0.1:5432`,
so only one can run at a time and the port bind conflict is the guard.

Backend only (requires the pinned Rust toolchain; `rust-version` in [`backend/Cargo.toml`](../backend/Cargo.toml)
matches the pin and cargo enforces that minimum):

```bash
just rust::dev
```

> Run `just db-up` then `just rust::migrate` once to initialise the schema before the first `just rust::dev`; the server
> verifies the schema and refuses to start if it is fresh or behind. Both recipes source the dev env file described
> below; a bare `cd backend && cargo run` has no config unless you export it yourself.

Native toolchains, whole stack in the background:

```bash
just dev-up      # dev Postgres, migrations, backend API, Vite
just dev-status  # both planes; nonzero when either is down
just dev-down    # stops both servers, leaves Postgres up
```

`dev-up` is safe to re-run: it is idempotent by construction rather than by checking what is already running. Each
server logs to `.dev-server.log` in its own plane directory. The database deliberately survives `dev-down`, because it
is stateful; stop it with `just db-down`. Database tests and schema tooling own disposable clusters.

The backend recipes supply the dev configuration the server needs when nothing else does: the RLS-enforced `reverie_app`
DSN, the dedicated `reverie_ingestion` DSN and the `REVERIE_PUBLIC_URL` that OPDS requires. They resolve an out-of-tree
env file at `~/reverie/dev/env` (override the location with `REVERIE_DEV_ENV`; copy `.env.example` there to start one),
so a value you set there is the one the server uses. Omit database assignments to use retained state; explicit empty
assignments stay empty. Process environment values take precedence over the file.

Frontend only (Node.js at or above the `engines.node` floor in `package.json`; install at the repository root, where
`pnpm-workspace.yaml` declares every plane's project):

```bash
pnpm install --frozen-lockfile && vp dev
```

Subsystem conventions (database roles, testing helpers, linting rules) are documented in
[backend/AGENTS.md](../backend/AGENTS.md) and [frontend/AGENTS.md](../frontend/AGENTS.md).

Contributor automation conventions live in [`AGENTS.md`](../AGENTS.md) files (the [agents.md](https://agents.md)
standard). Compatibility shims may import those files, but they do not define separate policy.

### Pre-commit prerequisites

Git hooks are managed by lefthook and installed through the `prepare` script, so a fresh clone wires them on
`pnpm install`. Several hook jobs invoke vite-plus directly, so install it before your first commit.

Install the repository-pinned development and verification tools with [mise](https://mise.jdx.dev/):

```sh
mise install
```

SQL lint runs through `just infra::sqlfluff`, using a pinned `sqlfluff` release in an isolated `uv` tool environment. It
checks whole added or modified SQL files. Local runs include modified and new files before a commit, and
`just infra::sqlfluff path/to/file.sql` checks explicit paths. The
[migration file convention](../docs/specs/operations/design/0023-database-migration-model.md#migration-files-and-sql-lint)
keeps existing migration files unchanged during normal development.

The CLI shares `.sqlfluff` with `Codacy` and excludes client-side `psql` scripts and the generated schema dump through
`.sqlfluffignore`. PostgreSQL-valid identifier names are allowed; unnecessary identifier quotes are rejected. The tool’s
transitive dependencies are not locked in the repository.

Then install [vite-plus](https://viteplus.dev). It is a standalone binary, so an install inside the checkout does not
provide it, and it is what provisions Node: the version comes from `devEngines.runtime` in
[`package.json`](../package.json), so nothing else needs to pin it. Run this from the repository root. The version is
read out of the catalog in [`pnpm-workspace.yaml`](../pnpm-workspace.yaml), which is where the `vite-plus` pin lives;
the root manifest only carries `catalog:`, and reading that would hand the installer a version string of `catalog:`.

```sh
curl -fsSL https://vite.plus \
  | VP_VERSION="$(grep -E '^  vite-plus:' pnpm-workspace.yaml | cut -d'"' -f2)" bash
```

`just` is the task runner for every plane, and the lint, format, test, and build definitions CI uses live in the
justfiles rather than inline in the workflows. Run `just --list` for the recipe list with descriptions.
`just worktree <branch>` creates a worktree outside the checkout, where it cannot enter the Docker build context or
cargo's workspace discovery; set `WORKTREE_ROOT` to choose where those live.

For a linked worktree created by another tool, run `just worktree-provision /path/to/worktree` from the source checkout.
This is the same provisioning that `just worktree` uses: isolated Cargo output, inherited tool trust, selected policy
overlays and dependencies installed with the destination's pnpm version. The install uses the lockfile and skips
lifecycle scripts so it does not rewrite shared Git hooks. Provisioning requires `mise`, `jq` and a pnpm version in the
destination's `package.json` `packageManager` field.

Provisioning links the private planning directory to the main checkout so its documents survive worktree removal. Edits
through that link are shared across worktrees. Provisioning copies an existing local planning directory into the shared
directory before replacing it with the link. File and directory conflicts are reported before copying anything; resolve
those paths before provisioning again. A repository-local Git exclude keeps the link ignored on older branches too.

The `post-merge` hook and the `rebase` event of `post-rewrite` run `just refresh-deps`. It runs `mise install` for the
declared tool versions, then installs node dependencies again when `node_modules` exists and its installed lockfile is
missing or differs from `pnpm-lock.yaml`. Fresh worktrees leave initial installation to worktree setup. After pulling
hook configuration changes, run `vp exec lefthook install` from the main checkout to register new hooks. A node install
failure is reported with `just install` as the repair command; it does not undo the merge or `git rebase`.

[`mise.toml`](../mise.toml) pins the development and verification tools used locally and in CI. Local preflight uses
cargo-machete, cargo-deny and sqlx-cli alongside the linters and test runners. pnpm is pinned there too, for the
bootstraps that need it before any `node_modules` exists for vp to resolve one from: `just install` and `just worktree`.
The image build used to be a third; it now runs on pnpm's own published image and provisions nothing through mise. It is
a convenience rather than a correctness constraint, because `packageManager` in [`package.json`](../package.json) is
authoritative and a pnpm whose version disagrees downloads and re-executes the declared one. Node is not pinned in
`mise.toml`: `devEngines.runtime` in [`package.json`](../package.json) is the single place its version is written, and
vp, pnpm and the image build all read it from there. vite-plus is two things at once: the global binary installed above,
used by JavaScript recipes and Git hooks, and a `vite-plus` devDependency that supplies the toolchain the binary runs
and that CI's `setup-vp` reads the version from. If a declared project dependency is missing, restore it through the
documented lockfile-backed setup command. If a system prerequisite is unavailable, stop the affected check and report
the missing command; do not bypass the check or install system packages implicitly.

Workflow and infrastructure files are additionally scanned in CI by zizmor, Checkov, Trivy, cargo-audit, cargo-deny, and
dependency-review, and CodeQL analyses main nightly. These are intentionally CI-only scanners. Local installation is not
part of contributor setup. Documented zizmor suppressions and their justifications live in
[`.github/zizmor.yml`](zizmor.yml).

[Snyk](https://snyk.io) also scans every PR as an advisory (non-blocking) layer: Snyk Code runs static analysis over the
Rust and TypeScript sources, and Snyk Open Source scans the npm lockfile for vulnerable or license-incompatible
dependencies. Open Source tests use the monitored `main` target's approved issue decisions, including on pull requests.
Decisions apply to named findings within each project; development dependencies remain scanned. Accepted external
decisions withhold findings from code-scanning ingestion; pending and rejected decisions leave findings visible. Raw
Open Source results remain in the `snyk-oss-sarif-unfiltered` artifact for 14 days, with withheld counts in the job
summary. Findings surface on the repository's code-scanning dashboard and as PR annotations; they never fail the check.
Analysis runs on Snyk's managed SaaS (see their [privacy and data handling terms](https://snyk.io/policies/privacy/));
the code it receives is already public. Like the scanners above, Snyk is CI-only and not part of contributor setup.

### CI toolchain pins

Rust itself is pinned in [`backend/rust-toolchain.toml`](../backend/rust-toolchain.toml). rustup reads that file for
every cargo invocation under `backend/`, so a contributor's build and a CI build use the same compiler; before it, each
side tracked `stable` on its own schedule and a release could surface new lints on one side weeks before the other. CI
installs that same version through [`.github/actions/rust-toolchain`](actions/rust-toolchain/action.yml), a local
composite action that reads the channel from the file and calls the rustup every runner preinstalls, so CI workflows do
not repeat the version. It replaced a third-party action that published its releases as long-lived branches upstream
rewrites; once the pinned commit was no longer reachable from any branch there, the SHA pin had stopped identifying
auditable upstream code. Renovate groups the `rust-toolchain` manager's pin update with a custom manager's update to
`rust-version` in [`backend/Cargo.toml`](../backend/Cargo.toml). The declared minimum matches the pin; Reverie supports
no older compiler.

CI also keeps a content-addressed Rust build cache in object storage, installed by `kunobi-ninja/kache-action` at the
versions pinned in the [backend](workflows/backend.yml) and [CodeQL](workflows/codeql.yml) workflows and updated by
Renovate. This cache is not required for local builds. It runs alongside `Swatinem/rust-cache`, which carries the cargo
registry only. CI selects write credentials on `main`. Kache allows writes on protected pushes and on the nightly Rust
CodeQL run. Pull requests receive object-read credentials and run with the remote in read-only mode. The rationale, the
alternatives, and the measured numbers behind it are in
[Remote Rust build cache on object storage](../docs/adr/0043-remote-rust-build-cache-on-object-storage.md).

CI installs vp through [`voidzero-dev/setup-vp`](https://github.com/voidzero-dev/setup-vp). No workflow pins the vp
version: setup-vp resolves it from the root [`package.json`](../package.json)'s `vite-plus` devDependency when the
action's `version:` input is omitted, so the npm `vite-plus` bump is the only place that pin moves. Node is declared
once, in `devEngines.runtime` in [`package.json`](../package.json). Every job that installs vp passes setup-vp
`node-manager: true`, which resolves that declaration rather than a pin of its own, so no job provisions node separately
beforehand. The image build reads the same declaration through pnpm, and `pnpm-lock.yaml` carries the per-platform
checksums for the download.

A `vite-plus` bump moves four catalog pins in [`pnpm-workspace.yaml`](../pnpm-workspace.yaml) together: `vite-plus`, the
`vite` alias (`@voidzero-dev/vite-plus-core`), `vitest` (wired through the `vitest@*` override so the workspace shares
one Vitest copy with `vp test`), and `@vitest/browser-playwright`. Prefer running `vp migrate` to update the pins
together, or check the exact bundled versions with `npm view vite-plus@<version> dependencies.vite` and
`vp toolchain vitest` (and `vp toolchain vite-plus-core` after install). A mismatched core makes the launcher refuse to
start, and a mismatched Vitest or provider splits the runner across two Vitest copies. The core's encoded version, such
as `8.3.8001`, sorts above the upstream Vite release it bundles, so `dependency-review` can treat it as patched against
an advisory fixed in a later Vite. On each bump, check the Vite advisories against the bundled upstream version, as
[`debt/2026-06-30-vite-plus-alias-dependency-review.md`](../debt/2026-06-30-vite-plus-alias-dependency-review.md)
records.

## Testing requirements

**Product tests in `backend/` and `frontend/` need an anchor:** an incident (failing against committed code before the
fix), a Specful Requirement, or a listed boundary: authentication and authorisation, disclosure of private data or
credentials, data loss or corruption. `AGENTS.md` hard rule 5 sets which tests a change may add, how much testing a
Requirement gets, and when a test is redundant.

Executable tooling elsewhere in the tree (`scripts/`, the justfiles, `.github/`, `docker/`, the root configs) is judged
on whether it can fail quietly rather than on a fixed test requirement: a guard a pull request exercises and that fails
loudly needs no separate test, while a check that can pass while matching nothing needs an assertion inside it.
`AGENTS.md` hard rule 5 is the single source for both halves.

## Specifications

Requirements and Designs live under `docs/specs/` and are created with `specful new`. `specful index` regenerates the
navigation views, and the regenerated files are committed alongside the change that prompted them.
`specful index --check` and `specful validate` gate the corpus in pre-commit and in CI. The pinned version lives in
`mise.toml`.

## Accessibility

Reverie targets **WCAG 2.2 Level AA** as a design invariant, and the target is recorded in
[Web surfaces meet WCAG 2.2 Level AA](../docs/specs/accessibility/requirements/0004-web-surfaces-meet-wcag-2-2-level-aa.md).
What the automated gate covers, what the manual audit owns, and the audit cadence are recorded in
[Accessibility gate and manual audit](../docs/specs/accessibility/design/0002-accessibility-gate-and-manual-audit.md).
The gate runs on the Playwright stack, a decision recorded in
[Accessibility gate and render verification on Playwright](../docs/adr/0040-accessibility-gate-and-render-verification-on-playwright.md).

For frontend changes, the `a11y` CI job runs axe-core against the shipped routes listed in `DEFAULT_TARGETS`
(`frontend/scripts/a11y/allowlist.mjs`) and fails on any WCAG 2.2 AA violation. Run it locally with `vp run a11y` from
`frontend/`. Do so with no dev server already on port 5173: Playwright reuses one it finds without checking which
checkout owns it, so a server left running from elsewhere gets scanned instead, and the result reads as though it
described your branch. To scan a specific server, start it yourself and pass `A11Y_BASE_URL`. UI-touching PRs also carry
an accessibility checklist in the PR template.

## Pull request process

1. Create a feature branch from `main` using the appropriate prefix
2. Write tests for your changes (see above)
3. Ensure all CI checks pass locally (`cargo fmt --check`,
   `cargo clippy --workspace --all-targets --locked -- -D warnings`, `cargo test`, `vp run lint` and `vp test run` from
   `frontend/`, `vp build` as applicable)
4. Open the PR and fill in **Summary** and **Test plan**. Keep **Why**, **Accessibility**, and issue closure sections
   only when relevant; delete unused sections instead of writing placeholders or `N/A`.
5. Labels auto-apply based on paths touched; no manual labelling needed
6. Wait for maintainer review and approval

## Third-party AI code review

This repository uses a third-party AI code reviewer that auto-comments on pull requests. By opening a PR you accept that
the diff and surrounding repository context will be sent to it for analysis.

Active reviewer:

- [Greptile](https://www.greptile.com): graph-based codebase context. See
  [security disclosures](https://www.greptile.com/security)

Data handling:

- Greptile is a managed SaaS provider; inference runs through OpenAI's and Anthropic's API platforms, per their security
  disclosure. Repository code is cached on their infrastructure while the GitHub App has access; cache is deleted on App
  uninstall per their retention policy
- Reverie is AGPL-3.0 and the code the reviewer receives is already public, so the marginal exposure is near zero; the
  disclosure exists for transparency
- **AI-training opt-in.** Reverie uses Greptile under their "free for open-source" arrangement, and as a token form of
  reciprocity, this repository has training-data use enabled at the account level. Per Greptile's policy this means
  de-identified, aggregated repository data may be used to monitor, improve, or expand their services. PII and
  customer-specific references are stripped per their disclosure
- **External contributions.** If active external contributions start arriving, the training opt-in is reconsidered with
  those contributors in the loop. Reverie remains AGPL-3.0

Reviewer findings are advisory: address actionable ones in follow-up commits, dismiss the rest with a brief note.
Maintainer review remains the only merge gate.

## Dependencies

Dependency updates are managed by [Renovate](https://docs.renovatebot.com/), which raises them as releases appear and
holds most for two days after release. **Don't file separate PRs for dependency bumps** unless you're patching a
security advisory that Renovate hasn't yet flagged. Security-related dependency updates skip that hold and land whenever
the advisory is published.

New Rust dependencies must satisfy the supply-chain policy in [`backend/deny.toml`](../backend/deny.toml): a crate whose
license is outside the permissive allowlist (any GPL/LGPL/AGPL or otherwise unlisted license) or that resolves to a git
source rather than crates.io will fail the `cargo deny check` run in the `audit` CI job. If you have a legitimate need
for such a dependency, raise it in the PR so the policy exception can be reviewed.

Production npm dependencies pass `just js::licenses`, which checks pnpm's licence reports against approved complete
licence strings. An unfamiliar expression fails the gate for review. Named exclusions cover build tools absent from the
distributed output. The same recipe runs locally and in CI, including the root package if it gains production
dependencies.

No dependency runs an install script. `allowBuilds` in `pnpm-workspace.yaml` rules on every package that ships one, and
`strictDepBuilds` fails the install on anything undecided, so a dependency that starts shipping a script stops CI until
someone rules on it.
[The package-ingress ADR](../docs/adr/0050-package-ingress-global-controls-with-named-exceptions-merged-on-required-checks.md)
records why.

To clear one: read what the script does, then run `vp pm approve-builds` and deny it if the package works without it.
That is the usual answer, because native tooling now ships its binaries as platform `optionalDependencies` and keeps the
script only as a fallback. Approving instead records `<pkg>: true`, and denying records `<pkg>: false`; either way the
decision lands in `pnpm-workspace.yaml`'s `allowBuilds` map, keyed by package name rather than by resolved version.
Commit that change in the same PR.
