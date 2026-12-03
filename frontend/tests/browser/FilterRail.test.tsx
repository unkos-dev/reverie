import { __seedCsrfTokenForTesting } from "@/api/csrf";
import {
  RelayEnvironmentProvider,
  loadQuery,
  usePreloadedQuery,
  type PreloadedQuery,
} from "react-relay";
import { relayEnvironment, setRelayAccount } from "@/lib/relay/environment";
import LibraryPageQuery, {
  type LibraryPageQuery as PageQuery,
} from "@/lib/relay/__generated__/LibraryPageQuery.graphql";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vite-plus/test/browser";
import { emptyFilterState, type FilterState } from "@/routes/library-params";
import { Suspense, useState, type ReactElement } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import type { SortLevelParam } from "@/api";

import { FilterRail } from "@/components/shell/FilterRail";

const SHELVES = [
  { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", name: "Wishlist", is_system: false, item_count: 3 },
  {
    id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    name: "Favourites",
    is_system: false,
    item_count: 1,
  },
];

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function mockFetchByUrl(): void {
  vi.spyOn(window, "fetch").mockImplementation(() =>
    Promise.resolve(
      jsonResponse({
        data: {
          shelves: {
            edges: SHELVES.map((shelf) => ({
              cursor: shelf.id,
              node: {
                id: `shelf-${shelf.id}`,
                name: shelf.name,
                isSystem: shelf.is_system,
                itemCount: shelf.item_count,
              },
            })),
            pageInfo: {
              hasNextPage: false,
              hasPreviousPage: false,
              endCursor: null,
              startCursor: null,
            },
          },
          viewer: {
            role: "ADULT",
            isChild: false,
            id: "user-77777777-7777-4777-8777-777777777777",
            libraryPreferences: {
              hiddenColumns: null,
              density: null,
              view: null,
              sort: null,
              defaults: {
                hiddenColumns: ["SUBTITLE"],
                density: "COMFORTABLE",
                view: "GRID",
                sort: [{ column: "CREATED_AT", direction: "DESC" }],
              },
            },
          },
          authorLabels: [],
          seriesLabels: [],
          shelfLabels: [],
        },
      }),
    ),
  );
}

function Providers({ children }: { children: ReactElement }): ReactElement {
  return (
    <RelayEnvironmentProvider environment={relayEnvironment()}>{children}</RelayEnvironmentProvider>
  );
}

const DEFAULT_STACK: readonly SortLevelParam[] = [{ field: "created_at", desc: true }];

let sortChanges: (readonly SortLevelParam[])[] = [];

function SortOwner({
  reference,
  initialOverride,
  initialFilters,
}: {
  reference: PreloadedQuery<PageQuery>;
  initialOverride: readonly SortLevelParam[] | null;
  initialFilters: Partial<FilterState>;
}) {
  const query = usePreloadedQuery<PageQuery>(LibraryPageQuery, reference);
  const [filters, setFilters] = useState({ ...emptyFilterState(), ...initialFilters });
  const [override, setOverride] = useState<readonly SortLevelParam[] | null>(initialOverride);
  return (
    <>
      <FilterRail
        owner={{
          filters,
          view: undefined,
          position: undefined,
          capturePosition: () => {},
          commitAll: setFilters,
          clearAll: () => {
            setFilters(emptyFilterState());
          },
          setView: () => {},
        }}
        suggestions={query}
        facets={query.libraryFacets}
        labels={{ authorLabel: () => "", seriesName: () => "" }}
        shelves={{
          items: SHELVES.map((shelf) => ({
            id: `shelf-${shelf.id}`,
            name: shelf.name,
          })),
          loading: false,
          failed: false,
        }}
        showContradiction
        sortLevels={override ?? DEFAULT_STACK}
        sortInherited={override === null}
        onSortChange={(next) => {
          sortChanges.push(next);
          setOverride(next.length === 0 ? null : next);
        }}
      />
      <output data-testid="filter-state">{JSON.stringify(filters)}</output>
    </>
  );
}

async function renderRail(
  initialFilters: Partial<FilterState> = {},
  sortOverride: readonly SortLevelParam[] | null = null,
): Promise<void> {
  const reference = loadQuery<PageQuery>(relayEnvironment(), LibraryPageQuery, {
    authorIds: [],
    seriesIds: [],
    shelfIds: [],
    eligible: false,
    summaryEligible: false,
    summaryShelfIds: [],
    sourceKey: "filters",
  });
  const router = createMemoryRouter(
    [
      {
        path: "/library",
        element: (
          <>
            <Providers>
              <Suspense fallback={null}>
                <SortOwner
                  reference={reference}
                  initialOverride={sortOverride}
                  initialFilters={initialFilters}
                />
              </Suspense>
            </Providers>
          </>
        ),
      },
    ],
    { initialEntries: ["/library"] },
  );
  await render(<RouterProvider router={router} />);
  await expect.element(page.getByRole("complementary", { name: "Filters" })).toBeInTheDocument();
}

function sectionByTitle(title: string): HTMLElement {
  const rail = page.getByRole("complementary", { name: "Filters" });
  const section = rail
    .getByRole("button", { name: new RegExp(`^${title}(?:\\s*\\d+)?$`) })
    .elements()
    .map((node) => node.closest("section"))
    .find((candidate): candidate is HTMLElement => candidate !== null);
  if (section === undefined) throw new Error(`no section titled ${title}`);
  return section;
}

function disclosureOf(section: HTMLElement): HTMLElement {
  const control = section.querySelector<HTMLElement>("button[aria-expanded]");
  if (control === null) throw new Error("section has no disclosure control");
  return control;
}

async function openSection(title: string): Promise<HTMLElement> {
  const section = sectionByTitle(title);
  const disclosure = disclosureOf(section);
  if (disclosure.getAttribute("aria-expanded") === "false") await userEvent.click(disclosure);
  return section;
}

beforeEach(() => {
  __seedCsrfTokenForTesting("test-csrf-token-0000000000000000000000000");
  setRelayAccount("filter-rail");
  mockFetchByUrl();
  sortChanges = [];
});

afterEach(() => {
  vi.restoreAllMocks();
  setRelayAccount(null);
});

describe("FilterRail sort section", () => {
  test("adding a field appends a level to the effective stack", async () => {
    await renderRail();
    await openSection("Sort");
    const user = userEvent;
    await user.click(page.getByRole("button", { name: /Add sort field/ }));
    await user.click(page.getByRole("option", { name: "Title" }));

    await vi.waitFor(() => {
      expect(sortChanges.at(-1)).toEqual([
        { field: "created_at", desc: true },
        { field: "title", desc: false },
      ]);
    });
  });

  test("direction toggle, reorder, and remove dispatch the edited stack", async () => {
    await renderRail({}, [
      { field: "title", desc: false },
      { field: "created_at", desc: true },
    ]);
    const user = userEvent;
    await user.click(page.getByRole("button", { name: /Change Title sort direction/ }));
    await vi.waitFor(() => {
      expect(sortChanges.at(-1)).toEqual([
        { field: "title", desc: true },
        { field: "created_at", desc: true },
      ]);
    });
    await user.click(page.getByRole("button", { name: "Move Added earlier in sort priority" }));
    await vi.waitFor(() => {
      expect(sortChanges.at(-1)).toEqual([
        { field: "created_at", desc: true },
        { field: "title", desc: true },
      ]);
    });
    await user.click(page.getByRole("button", { name: "Remove Added from sort" }));
    await vi.waitFor(() => {
      expect(sortChanges.at(-1)).toEqual([{ field: "title", desc: true }]);
    });
  });

  test("removing the last level is the reset gesture, not an unsorted state", async () => {
    await renderRail({}, [{ field: "pages", desc: true }]);
    const user = userEvent;
    await user.click(page.getByRole("button", { name: "Remove Pages from sort" }));
    await vi.waitFor(() => {
      expect(sortChanges.at(-1)).toEqual([]);
    });
    const sort = sectionByTitle("Sort");
    await expect.element(page.elementLocator(sort).getByText("Added")).toBeInTheDocument();
  });
});

test("raw text and its operator stay editable while they contribute no predicate", async () => {
  await renderRail();
  await openSection("ISBN-13");
  const user = userEvent;
  await user.click(page.getByRole("button", { name: /Operator/ }));
  await user.click(page.getByRole("option", { name: "contains" }));
  await page.getByRole("textbox", { name: "Filter value" }).fill("  ");
  await user.click(page.getByRole("button", { name: /Operator/ }));
  await user.click(page.getByRole("option", { name: "is empty" }));
  await user.click(page.getByRole("button", { name: /Operator/ }));
  await user.click(page.getByRole("option", { name: "contains" }));

  await expect
    .element(page.getByRole("button", { name: /Operator/ }))
    .toHaveTextContent("contains");
  await expect.element(page.getByRole("textbox", { name: "Filter value" })).toHaveValue("  ");
  expect(JSON.parse(page.getByTestId("filter-state").element().textContent)).toMatchObject({
    isbn13: { op: "contains", text: "  " },
  });
});
