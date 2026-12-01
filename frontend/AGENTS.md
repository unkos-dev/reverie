# Frontend Agent Operating Manual

_(Operator detail: see `./README.md`)_

## Foundations

Vite+, React 19, React Aria Components, Relay, Tailwind v4, Vite+'s bundled Vitest and Playwright are Reverie's chosen
tools. Use their documented defaults. An alternative implementation needs evidence that the default is deficient or
incorrect for Reverie, with approval governed by the root rules. Existing code follows the same standard: an existing
workaround does not justify keeping it when the chosen tool meets the requirement.

- **Vendor docs first:** Before proposing a React Aria composition, prop or workaround, read the relevant component page
  at `https://react-aria.adobe.com/` and quote the guidance that supports it. Append `.md` to a page URL for Markdown
  (for example, `https://react-aria.adobe.com/Button.md`); the page's Copy for LLM action provides the same format. For
  forms, also read `https://react-aria.adobe.com/forms.md`. Types show what exists; docs show intended use. Before
  writing or changing Relay code, read the relevant pages of the version-matched Relay docs installed at
  `node_modules/relay-runtime/llm-docs/`. Read Vite+ guidance at `https://viteplus.dev/guide/`. Prefer vendor Markdown
  pages when available.
- **Recipes, not tools:** Use `just js::test`, `just js::check`, `just js::a11y` and `just js::detect`. `vp test`,
  `vp build` and `vp lint` are Vite+ built-ins and ignore a `package.json` script of the same name; `vp run <script>`
  runs the script.
- **Browser support:** The frontend targets the current stable releases of Chrome, Edge, Firefox and Safari. Use any
  platform feature that is Baseline across them, with no fallback or polyfill. A feature missing from any of them needs
  approval, unless the page works fully without it.

## Interaction

- **React Aria owns interaction:** Build interactive UI from the React Aria Components wrappers in `src/components/ui/`,
  styled with Reverie tokens and Tailwind data-attribute modifiers (`data-selected:`). Use the `ui/button` wrapper with
  `onPress`. Never run the shadcn CLI, overwrite existing wrappers with starter output, or reintroduce Radix UI or
  `cmdk`.
- **No stand-in controls:** Never make a `<div>` or `<span>` act as a control, and never rebuild focus, keyboard or
  dismissal behaviour that a React Aria component already provides.
- **Pending actions:** For actions that update the current view in place, preserve focus on the initiating control while
  pending. Derive mutation pending state from the owning library, using Relay's `useMutation` for migrated workflows.
  Use `Button.isPending` for pending Buttons. For controls without a pending API, prevent repeated activation when the
  action requires it without disabling or remounting the focused control. Do not suppress unrelated actions.
- **Feedback:** Start without a toast. Justify each proposed inclusion by a better reader experience than local feedback
  or the visible result. Keep action context, pending state, outcomes and recovery in the owning flow; a toast must not
  compensate for avoidable context loss. Omit a duplicate toast when the same error remains accessible inline.

## React

- **Function components:** Write components as functions. Component-level error boundaries use `react-error-boundary`;
  routes use React Router's `errorElement`.
- **Server state:** API transport lives in `src/api/`, and lint bans `fetch` elsewhere. Migrated GraphQL application
  data uses Relay; remaining HTTP application data uses React Query. Each migrated workflow has one server-state owner.
  Drafts and interaction state stay with their owning components.
- **Recovery:** Use the owning data library's normal query and mutation lifecycle. Preserve confirmed mutation data,
  authoritative recovery, pending input and matched editing baselines. A shared-cache update never advances a retained
  draft's write precondition. Recovery reads never replay a write. Library cell failures show one inline notice. A stale
  cell save refreshes the visit. The Book metadata dialog keeps its draft and offers Reload.
- **Effects:** Keep dependency arrays complete and never suppress the rule. Use `useEffectEvent` for non-reactive event
  logic an Effect calls, never to drop a dependency that should resynchronise the Effect. Return a cleanup when the
  Effect starts something that must be stopped or undone. Never pass an async function directly. An async Effect for
  non-server state cancels obsolete work from its cleanup (`AbortController` where the API supports it, a staleness flag
  otherwise), suppresses only the expected cancellation error, and lets every other failure propagate. Give each Effect
  one lifecycle concern.
- **Error boundaries:** Every `<Suspense>` needs an error boundary above it. The route `errorElement`
  (`RootErrorBoundary`) counts. Add a local boundary only when a failure should stay inside part of the page, as
  `TableChunkBoundary` does.
- **Forms:** Use React Aria `Form` with uncontrolled fields, submitted through the `action` prop. Validation uses React
  Aria constraints, `validate` and `FieldError`. React resets uncontrolled fields once the action succeeds, so await the
  request inside the action and handle expected failures there: return the submitted values and server errors through
  `useActionState`, and feed them back as `defaultValue` and `validationErrors`. A thrown error reaches the nearest
  error boundary. Keep pending state until the request settles and preserve entered values and feedback after expected
  failures. Each existing form migration verifies pending state, failure feedback and retained values. Control a field
  only when its value drives other UI or needs realtime validation.
- **Client state:** Start with `useState` in the owning component, then composition, then lifting to the nearest common
  ancestor. Use Context only for low-frequency values such as theme and auth.
- **Memoisation:** The React Compiler lint rules and the compiler transform are both on. Add `memo`, `useMemo` or
  `useCallback` only for a measured performance need, reference stability or an API contract. Leave existing memoisation
  in place unless you test the removal.
- **Logging:** No production `console.log` or `console.debug`. `console.error` belongs to error boundaries and degraded
  paths.

## TypeScript invariants

- **Lint is the authority:** The root `vite.config.ts` enforces type-aware strict rules, including no `any`, no non-null
  assertions, no unsafe member access, no object-literal type assertions and no array-index keys. Narrow `unknown` with
  type guards. Never suppress a rule to land a change.
- **Type definitions:** Use type aliases, as enforced by `typescript/consistent-type-definitions`. Derive vendor
  component props from their exported types.
- **Explicit returns on exports:** Exported functions declare their return type (`ReactElement` for components). Local
  helpers may rely on inference.
- **No enums:** `erasableSyntaxOnly` rejects them. Use `as const` objects and union types.
- **Type assertions:** Assert only to narrow at a boundary the type system cannot see, with the reason beside it.
- **Boundary validation:** Parse forms, URL inputs and retained REST response bodies through Zod before use. For
  GraphQL, the network validates transport failures and execution envelopes. The server carries formats through custom
  scalars and enums. Relay publishes data after the shared envelope check.
- **Validate formats, not just types:** A REST response field with a declared format gets a validator for that format,
  not `z.string()`. Timestamps use bare `z.iso.datetime()`: the API emits `Z`-terminated RFC 3339, and
  `{ offset: true }` would also accept `+00:00`, which nothing produces. A malformed wire format once reached production
  through a `z.string()` field. Request schemas keep matching what the endpoint accepts, which can be looser. A GraphQL
  format-bearing value is a server custom scalar with `@specifiedBy`, mapped in `relay.config.json` `customScalarTypes`;
  do not add a client format check for a field the server types.

## State ownership

- **One Writer Per Shared State:** Client state with more than one writer gets a single owner; components dispatch to
  it, never independently read-modify-write the same URL params or store slice.
- **Library visit state:** The Library page calls `useLibraryFilters` once, and that owner holds the published filters
  and view override. Editing surfaces receive its state and dispatch functions and never call the hook themselves. Build
  each patch from the value the dispatch passes in, not from rendered state, so sibling edits compose. The visit
  persists on the current Navigation entry (ADR-0066): never persist filters or the visit's view override anywhere else,
  and never add a filter timer or draft buffer. The account view preference is separate and keeps its own storage.
  Native range controls own unfinished input. Range endpoints are independent, and a complete inverted range stays
  entered and requests an empty result. `docs/specs/library/design/0001-library-filter-and-sort-state.md` records the
  full lifecycle, including how selected local days become API instants. Added-date bounds use local calendar
  arithmetic; never substitute 24 elapsed hours for the next calendar day.
- **Opaque IDs:** Routes, links, loaders and Library visit state carry GraphQL IDs exactly as queries return them. Do
  not decode an ID to build a request or link. Convert a UUID only where a retained HTTP response supplies one.
- **Library Sort Is Not URL State:** Sort is a one-layer per-user preference
  (`docs/adr/0047-library-sort-is-a-per-user-preference-never-url-state.md`): every sort gesture writes the preference
  mutation's structured `sort` through the page's one intent handler, every surface reads the one resolved stack, and
  the list request carries the override explicitly. Never add a `?sort=` reader or writer to the library surface, never
  send the installation default sort in a request, and never resolve sort independently in a component: a second
  resolution is the read split that made an inherited descending sort unclearable.
- **Retained rows keep their source:** Read each displayed generation through its retained Relay reference. The visit
  owner controls replacement and invalidation. A mutation publishes its consuming fragments and reports changed sort or
  filter fields to that owner. Hold only the opened value, validator and submitted input in editors.

## Styling architecture

- **Tailwind v4 utilities and Reverie tokens:** Class names are complete static strings. Merge conditional and consumer
  classes with `cn` (`src/lib/utils.ts`), which resolves conflicts through `tailwind-merge`.
- **Inline styles for runtime values only:** Set a CSS variable inline and consume it with a utility (`w-(--x)`), or use
  `style` directly for a value computed at runtime. Theme-following colour comes from tokens; a raw colour value in TS
  or TSX belongs only to fixed brand artwork such as `Lockup`. Stylelint bans hex in CSS outside the generated and
  atmosphere tiers.
- **Theme tree** (`src/styles/themes/`):
  - `src/styles/themes/primitives.generated.css`: Generated from the brand anchors in
    `scripts/radix-gen/emit-primitives.ts`; regenerate with `vp run primitives:gen`. Never hand-edit it: a drift test
    pins the committed artifact to the emitter's output, so anchor or override changes happen in the emitter and ship
    with the regenerated file.
  - `src/styles/themes/index.css`: Semantic roles and compatibility aliases. Stylelint bans hex here.
  - `src/styles/themes/atmosphere.css`: Sealed art-directed tier.

## Design

`DESIGN.md` and `PRODUCT.md` are this package's design artifacts under the root design-authority rules.

- **Impeccable:** Use the `impeccable` skill for UI work within the design scope those rules authorise. Run
  `just js::detect` on UI changes; it is advisory and checks the source against `DESIGN.md`.
- **Verification matrix:** Judge every UI design candidate as live HTML and CSS across sparse and overflowing data,
  missing and low-resolution user media, pending and failed states, Dark, Light and Monochrome themes, Compact, Medium
  and Expanded viewports, and reduced-motion and reduced-transparency modes.
- **Layering and contrast:** Keep translucent layers strictly on floating chrome above flat resting content, keeping
  floating layers single-depth rather than stacked. Set text over translucent chrome in Regular weight or heavier at
  WCAG 2.2 AA contrast over any underlying content.
- **Resting hierarchy:** Separate resting groups with spacing, tonal elevation steps and typographic scale rather than
  nested bordered cards, reserving shadows for floating layers and media objects.
- **Fluid typography:** For new and redesigned views, scale display and section headings with `clamp()` combining `rem`
  with `vw` or `cqi` so type scales smoothly across viewports and stays readable at 200% zoom, and record the scale in
  `DESIGN.md` when Impeccable updates it.
- **Purposeful motion:** Animate only to show state changes or spatial origin, and collapse motion cleanly when reduced
  motion is active.
- **Rendered verification:** Inspect and screenshot the rendered page with the `playwright-cli` skill and compare it
  with the artifact. It is inspection tooling: Browser Mode tests, the Playwright journeys and the accessibility gate
  remain the automated test surfaces.
  - Run it as `vp exec --fail-if-no-match -- playwright-cli` from the repository root, wherever the skill writes
    `playwright-cli`. The skill is generated by `playwright-cli install --skills=agents`; refresh it that way, never by
    hand.
  - Open a named session (`-s=<name>`) and close only that session; never `close-all` or `kill-all`.
  - Keep sessions in memory. State that must be saved goes only under the ignored `.playwright-cli/`.
  - Never print cookie, token or storage-state values; check for presence only.

## Testing standards

- **Choose the environment by the assertion:** Browser-dependent component behaviour belongs in `tests/browser/`
  (`components-chromium`), browser-independent logic in a Node project, and document navigation in Playwright journeys
  under `tests/journeys/`. Never fabricate geometry, focus or browser APIs.
- **Browser Mode idiom:** Render with `vitest-browser-react`, query through locators, assert DOM state with
  `await expect.element(...)`, and interact through `userEvent` from `vite-plus/test/browser`.
- **Relay component tests:** Use `relay-test-utils` (`createMockEnvironment`, `MockPayloadGenerator`) for component
  tests. Boundary tests keep mocking `fetch` through the real network layer, because that layer is what they prove.
- **Behaviour, not implementation:** Assert what a user can observe.
- **Accessibility gate:** CI runs Playwright and axe-core (WCAG 2.2 AA) over the shipped pre-auth routes in
  `scripts/a11y/allowlist.mjs`'s `DEFAULT_TARGETS`. Reproduce locally with `just js::a11y`, which reuses any server
  already on port 5173. Never narrow the WCAG tag ladder or suppress findings to pass the gate. A genuine WCAG failure
  is a product defect unless REV-DESIGN-0002's approved exceptions register covers it. A verified axe false positive is
  a scanner defect; retain the finding and manual verification evidence for the affected success criterion. Manual
  assessment covers every surface, including scanned routes, at each release tag. New scannable routes join
  `DEFAULT_TARGETS`; `A11Y_TARGETS` is a per-run override that CI does not set. A route qualifies only when it renders
  its intended scan state inside a single top-level `<main>`. Required API responses may be supplied by gate fixtures;
  an unintended request-error screen must not stand in for the intended scan state.

## Code Review Rules

### Relay native APIs

Relay owns fetching, normalised server data and mutations for migrated workflows (ADR-0077). Flag Relay documents
without a production caller, selections outside their consumer's fragment, and client TypeID conversions outside the
ingestion Book links and shelf item row. Flag diff code that hand-rolls these Relay capabilities:

- **Pagination:** cursor tracking, page loops or a loading flag written by hand. Native path: `usePaginationFragment`
  over an `@connection` with `@refetchable` and `@argumentDefinitions`, using `hasNext`, `isLoadingNext` and `loadNext`.
- **Mutation pending state:** an in-flight flag for a mutation held in React state. Native path: `useMutation`, whose
  `isInFlight`, `onCompleted` and `onError` own the request lifecycle.
- **Copied store data:** Relay data copied into React state, refs or side maps, or a mutation result patched into the
  store by hand. Native path: read through `useFragment`, and spread the reading components' fragments into the mutation
  response so the store updates them.
- **Untyped store writes:** a store updater that writes fields by string name. Native path: an `@updatable` fragment
  read through `readUpdatableFragment`.
- **Effect-driven reads:** `fetchQuery` in an Effect whose result feeds render. Native path: `loadQuery` in the route
  loader, or `useQueryLoader` called from the event handler, read through `usePreloadedQuery` under Suspense and an
  error boundary.
- **Unhandled field errors:** a query or fragment in the diff without `@throwOnFieldError` (ADR-0080). Use `@catch` on a
  field whose failure the component handles itself.

A hand-rolled path passes review when the diff, a Design or an ADR names the requirement the native API cannot meet;
cite that source in the review.
