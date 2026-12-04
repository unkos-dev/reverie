# JS plane: frontend lint/test/build plus whole-tree formatting and Markdown lint.
# vp is a global binary; the project's own tools are node-local
# (frontend/node_modules/.bin or the root devDeps) and NOT on system PATH.
# Three invocation forms, and the difference is load-bearing:
#
#   vp <name>              a built-in (build, dev, preview, test, lint, fmt,
#                          check, pack). Built-ins cannot be overridden, so this
#                          NEVER runs a package.json script of the same name,
#                          and none of them takes a package --filter. Only the
#                          app commands (dev, build, preview, pack) fall back to
#                          defaultPackage at the root; test, lint, fmt and check
#                          resolve from the CWD, so their recipes set
#                          [working-directory] and must keep it.
#   vp run [--filter P] X  a package.json script. The only workspace-selecting
#                          form, and mandatory for any script whose name
#                          collides with a built-in (docs `build` is astro).
#   vp exec <binary>       a third-party binary from node_modules/.bin.
#
# The module runs from the repo root (flat layout); frontend recipes opt into
# frontend/ via [working-directory], whole-tree recipes stay at root.

set shell := ["bash", "-ueo", "pipefail", "-c"]

# Runs from the repo root with repo-root-relative paths so the root vite.config.ts
# lint overrides (scoped to frontend/**) match the linted paths literally, instead
# of relying on oxlint resolving a frontend/-CWD-relative path against the root
# config. A bare `vp lint frontend` lints the whole package. Under GitHub
# Actions, --format=github emits workflow annotations so findings land inline
# on the PR diff.
#
# oxlint over the frontend, or a passed file list (--max-warnings 0, matching CI).
[group('js')]
[positional-arguments]
oxlint *files:
    #!/usr/bin/env bash
    set -ueo pipefail
    cd "$(git rev-parse --show-toplevel)"
    if [ "$#" -gt 0 ]; then
        vp lint --max-warnings 0 ${GITHUB_ACTIONS:+--format=github} "$@"
    else
        vp lint --max-warnings 0 ${GITHUB_ACTIONS:+--format=github} frontend
    fi

# With an explicit file list, scopes to those paths (leading `frontend/` stripped so
# repo-root-relative staged paths resolve against this frontend/ CWD); otherwise the
# full src glob.
#
# stylelint over frontend CSS (--max-warnings 0, matching CI).
[group('js')]
[positional-arguments]
[working-directory('frontend')]
stylelint *files:
    #!/usr/bin/env bash
    set -ueo pipefail
    if [ "$#" -gt 0 ]; then
        args=()
        for f in "$@"; do args+=("${f#frontend/}"); done
        vp exec stylelint --max-warnings 0 "${args[@]}"
    else
        vp run stylelint
    fi

# With an explicit file list, scopes to those paths; otherwise whole-tree
# (archival .claude excluded to match CI).
#
# rumdl over tracked Markdown at the repo root.
[group('js')]
[positional-arguments]
markdownlint *files:
    #!/usr/bin/env bash
    set -ueo pipefail
    if [ "$#" -gt 0 ]; then
        rumdl check "$@"
    else
        git ls-files -z '*.md' ':!:.claude/**' | xargs -0 -r rumdl check
    fi

# Advisory (CI runs it continue-on-error), so deliberately not in `lint`/`check`.
#
# Run the impeccable design anti-pattern detector over the frontend.
[group('js')]
[working-directory('frontend')]
detect:
    vp run detect

# Runs at the repo root over every oxfmt-owned type; never a dependency of
# check/lint. rumdl owns Markdown; oxfmt uses the root vite.config.ts fmt block.
#
# Format the whole tree in place (TS/JS/JSON/CSS/MD/HTML/TOML/YAML). WRITES.
[group('js')]
fmt:
    vp fmt --write --no-error-on-unmatched-pattern .
    git ls-files -z '*.md' ':!:.claude/**' | xargs -0 -r rumdl fmt

# Verify whole-tree formatting without writing (the authoritative CI gate form).
[group('js')]
fmt-check:
    vp fmt --check .

# GraphQL-ESLint over the exported schema only (--max-warnings 0, matching CI).
[group('js')]
schema-lint:
    vp exec eslint --max-warnings 0 backend/schema.graphql

# Enforce approved production dependency licences across the workspace.
[group('js')]
licenses:
    #!/usr/bin/env bash
    set -ueo pipefail
    report="$(mktemp)"
    trap 'rm -f "$report"' EXIT
    allowed='MIT;Apache-2.0;ISC;0BSD;BSD-2-Clause;BSD-3-Clause;BlueOak-1.0.0;CC0-1.0;Python-2.0;Unlicense;(MIT OR Apache2)'
    rc=0
    for tree in . frontend website; do
        echo "Checking production dependency licences in ${tree}"
        if ! (cd "$tree" && vp pm licenses list --json -- --prod) > "$report"; then
            rc=1
            continue
        fi
        if ! jq -es --arg tree "$tree" --arg allowed "$allowed" '
            if length != 1 or (.[0] | type) != "object" then
                error("Invalid licence report for \($tree)")
            else .[0] end
            | if any(.[]; type != "array") then error("Invalid licence groups for \($tree)") else . end
            | [to_entries[] | .key as $license | .value[] | {name, license: $license}] as $packages
            | if any($packages[]; (.name | type) != "string") then
                error("Missing package names in licence report for \($tree)")
            elif $tree != "." and ($packages | length) == 0 then
                error("No production dependencies reported for \($tree)")
            else . end
            | [$packages[]
                | select(.name | test("^(@img/sharp-libvips|@bruits/satteri|satteri|lightningcss)") | not)
                | select(.license as $license | $allowed | split(";") | index($license) | not)]
            | if length > 0 then error("Unapproved dependency licences in \($tree): \(.)") else true end
        ' "$report"; then
            rc=1
        fi
    done
    exit "$rc"

# Frontend lint surface: oxlint, stylelint, schema lint, then root-CWD markdownlint.
[group('js')]
lint: oxlint stylelint schema-lint markdownlint

# WCAG axe-core scan against the shipped routes in DEFAULT_TARGETS
# (frontend/scripts/a11y/allowlist.mjs). Playwright's webServer owns the
# dev-server lifecycle (start, wait, teardown), and locally reuses an
# already-running dev server on port 5173, so no hand-rolled server block is
# needed here. That reuse scans whichever checkout owns 5173, so from a worktree
# serve the frontend on its own port and pass A11Y_BASE_URL instead. Not part of
# `check`: it boots a browser and a server.
#
# WCAG axe-core scan of the shipped pre-auth routes; boots a browser and a dev server.
[group('js')]
[working-directory('frontend')]
a11y:
    vp run a11y

# Frontend Node and browser tests, then production navigation journeys.
[group('js')]
[working-directory('frontend')]
test:
    just js::relay-check
    vp test run
    just js::library-journeys

# Application navigation and native interaction journeys in an owned browser server.
[group('js')]
[working-directory('frontend')]
library-journeys:
    vp exec playwright test --config playwright.library.config.ts

# Frontend production build (vp build; typecheck rides js::oxlint via tsrs).
[group('js')]
[working-directory('frontend')]
build: relay-check
    vp build

# The CI frontend gate form; cheap and offline, so locally runnable on its own.
#
# Verify the committed self-hosted woff2 files against their pinned checksums.
[group('js')]
[working-directory('frontend/public/fonts')]
font-integrity:
    cd fontshare/files && sha256sum -c SHA256SUMS
    cd mona-sans/files && sha256sum -c SHA256SUMS
    cd spectral/files && sha256sum -c SHA256SUMS

# Locally-runnable verify set: lint + format check (a11y excluded).
[group('js')]
check: lint fmt-check

# Run the Vite dev server in the foreground (Ctrl-C stops it).
[group('js')]
[working-directory('frontend')]
dev:
    vp dev

# The background lifecycle lives in scripts/dev-server.sh so the ownership
# checks are shared across start/stop/status. The script owns frontend/ as its
# working directory.
#
# Start the Vite dev server in the background; logs to frontend/.dev-server.log.
[group('js')]
dev-start:
    scripts/dev-server.sh start

# Stop the background Vite dev server started by dev-start.
[group('js')]
dev-stop:
    scripts/dev-server.sh stop

# Distinguishes a dev-start-owned server from any other listener on the port
# (a foreground 'just js::dev', or Playwright's a11y webServer reusing 5173)
# so stop advice matches how the server was started. Exits nonzero when down,
# so the recipe works as a scriptable probe.
#
# Report whether the Vite dev server is up.
[group('js')]
dev-status:
    scripts/dev-server.sh status

# Regenerate Relay operations and prune the embedded trusted-document map.
[group('js')]
relay-gen:
    mkdir -p frontend/src/lib/relay/__generated__
    printf '{}\n' > backend/graphql-documents.json
    pnpm --filter frontend exec relay-compiler --repersist
    vp fmt --write frontend/src/lib/relay/__generated__
    node -e 'const fs = require("node:fs"); const map = JSON.parse(fs.readFileSync("backend/graphql-documents.json")); if (!Object.keys(map).length) throw Error("No Relay operations generated");'

# Compare freshly generated Relay operations and documents without changing sources.
[group('js')]
relay-check:
    #!/usr/bin/env bash
    set -ueo pipefail
    generated="$(mktemp -d)"
    trap 'rm -rf "$generated"' EXIT
    mkdir -p "$generated/frontend" "$generated/backend"
    cp -R frontend/src "$generated/frontend/src"
    mkdir -p "$generated/frontend/src/lib/relay/__generated__"
    cp frontend/relay.config.json "$generated/frontend/relay.config.json"
    cp backend/schema.graphql "$generated/backend/schema.graphql"
    node -e 'const fs = require("node:fs"); const path = require("node:path"); const file = process.argv[1]; const config = JSON.parse(fs.readFileSync(file)); const root = path.dirname(file); for (const key of ["src", "schema", "artifactDirectory"]) config[key] = path.resolve(root, config[key]); config.persistConfig.file = path.resolve(root, config.persistConfig.file); fs.writeFileSync(file, JSON.stringify(config));' "$generated/frontend/relay.config.json"
    printf '{}\n' > "$generated/backend/graphql-documents.json"
    pnpm --filter frontend exec relay-compiler --repersist "$generated/frontend/relay.config.json"
    node -e 'const fs = require("node:fs"); const map = JSON.parse(fs.readFileSync(process.argv[1])); if (!Object.keys(map).length) throw Error("No Relay operations generated");' "$generated/backend/graphql-documents.json"
    vp fmt --write "$generated/frontend/src/lib/relay/__generated__"
    diff -u backend/graphql-documents.json "$generated/backend/graphql-documents.json"
    diff -ru frontend/src/lib/relay/__generated__ "$generated/frontend/src/lib/relay/__generated__"
