import { Suspense } from "react";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vite-plus/test/browser";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { RouterProvider, createMemoryRouter } from "react-router";
import { RelayEnvironmentProvider, fetchQuery, loadQuery } from "react-relay";
import { createMockEnvironment } from "relay-test-utils";
import { z } from "zod";
import trustedDocuments from "../../../backend/graphql-documents.json";
import { __seedCsrfTokenForTesting } from "@/api/csrf";
import { relayEnvironment, setRelayAccount } from "@/lib/relay/environment";
import bookPageQuery, {
  type BookPageQuery as DetailQuery,
} from "@/lib/relay/__generated__/BookPageQuery.graphql";
import currentValueEditorQuery, {
  type CurrentValueEditorQuery as EditorQuery,
} from "@/lib/relay/__generated__/CurrentValueEditorQuery.graphql";
import versionsTabQuery from "@/lib/relay/__generated__/VersionsTabQuery.graphql";
import { BookPage } from "@/pages/book/BookPage";
import { bookRoute } from "@/routes/production";

const GRAPH_ID = "manifestation-11111111-1111-4111-8111-111111111111";
const WORK_ID = "work-22222222-2222-4222-8222-222222222222";
const documents: Record<string, string> = trustedDocuments;
const requestSchema = z.object({ id: z.string(), variables: z.record(z.string(), z.unknown()) });
const saveSchema = z.object({
  id: z.string(),
  baseline: z.string(),
  patch: z.object({
    subtitle: z.string().nullable().optional(),
    contributors: z.object({ author: z.array(z.string()).optional() }).optional(),
    tags: z.array(z.string()).nullable().optional(),
  }),
});

const revisionIds = new Map<string, string>();
function revisionId(etag: string): string {
  const known = revisionIds.get(etag);
  if (known !== undefined) return known;
  const created = `metadatarevision-${crypto.randomUUID()}`;
  revisionIds.set(etag, created);
  return created;
}

const pageInfo = {
  hasNextPage: false,
  hasPreviousPage: false,
  startCursor: null,
  endCursor: null,
};

function openingSnapshot(
  subtitle: string | null = "Original Subtitle",
  etag = '"aaaaaaaaaaaaaaaaaaaaaa"',
  options: { authors?: readonly string[]; tags?: readonly string[] } = {},
) {
  const authors = options.authors ?? ["Ursula K. Le Guin"];
  const tags = options.tags ?? [];
  return {
    id: revisionId(etag),
    etag,
    title: "Original Title",
    subtitle,
    description: null,
    language: "en",
    publisher: null,
    publicationDate: null,
    isbn10: null,
    isbn13: null,
    pages: null,
    authors: {
      edges: authors.map((name) => ({ node: { name } })),
    },
    tags: {
      edges: tags.map((name) => ({ node: { name } })),
    },
    workIdentifiers: { edges: [] },
    manifestationIdentifiers: { edges: [] },
  };
}

function buildManifestationPayload(
  subtitle: string | null,
  options: {
    publisher?: string | null;
    etag?: string;
    authors?: readonly string[];
    tags?: readonly string[];
    currentMetadataVersions?: readonly { fieldName: string; versionId: string | null }[];
    metadataSources?: readonly unknown[];
  } = {},
) {
  const etag = options.etag ?? '"aaaaaaaaaaaaaaaaaaaaaa"';
  const publisher = options.publisher ?? null;
  const authors = options.authors ?? ["Ursula K. Le Guin"];
  const tags = options.tags ?? [];
  const opening = openingSnapshot(subtitle, etag, { authors, tags });
  return {
    id: GRAPH_ID,
    __typename: "Manifestation",
    coverUrl: "",
    fileFormat: "EPUB",
    fileRecord: { sizeBytes: 1024, managedPath: "left-hand.epub" },
    lockedFields: [],
    readingState: {
      id: "reading-revision",
      etag: '"reading"',
      status: null,
      rating: null,
      progressPct: null,
      startedAt: null,
      lastReadAt: null,
      finishedAt: null,
    },
    isbn10: null,
    isbn13: null,
    isbnMismatch: false,
    publisher,
    publicationDate: null,
    pages: null,
    ingestionStatus: "COMPLETE",
    validationStatus: "CLEAN",
    enrichmentStatus: "COMPLETE",
    createdAt: "2026-01-01T00:00:00Z",
    work: {
      id: WORK_ID,
      __typename: "Work",
      title: "Original Title",
      subtitle,
      description: null,
      language: "en",
      selectedSeries: null,
      manifestations: { edges: [], pageInfo },
      matrixAuthors: {
        edges: authors.map((name, index) => ({
          node: { id: `author-${String(index)}`, name },
        })),
      },
      detailAuthors: {
        edges: authors.map((name, index) => ({
          cursor: `author-${String(index)}`,
          node: {
            id: `author-${String(index)}`,
            __typename: "Author",
            name,
          },
        })),
        pageInfo,
      },
      matrixWorkIdentifiers: { edges: [] },
      countWorkIdentifiers: { edges: [] },
    },
    tags: {
      edges: tags.map((name, index) => ({
        cursor: `tag-${String(index)}`,
        node: {
          id: `tag-${String(index)}`,
          __typename: "Tag",
          name,
        },
      })),
      pageInfo,
    },
    matrixTags: {
      edges: tags.map((name, index) => ({
        node: { id: `tag-${String(index)}`, name },
      })),
    },
    matrixIdentifiers: { edges: [] },
    countIdentifiers: { edges: [] },
    versions: { pendingCount: 0 },
    currentMetadataVersions: options.currentMetadataVersions ?? [
      { fieldName: "subtitle", versionId: "ver-prev-subtitle" },
      { fieldName: "publisher", versionId: null },
    ],
    metadataSources: options.metadataSources ?? [],
    metadata: opening,
  };
}

function jsonResponse(data: unknown): Response {
  return new Response(JSON.stringify({ data }), {
    headers: { "Content-Type": "application/json" },
  });
}

function interceptBookFetch(handlers: {
  read: (id: string) => ReturnType<typeof openingSnapshot>;
  save?: (variables: z.infer<typeof saveSchema>) => Response | Promise<Response>;
}): void {
  vi.spyOn(globalThis, "fetch").mockImplementation((_input, init) => {
    const request = requestSchema.parse(JSON.parse(z.string().parse(init?.body)));
    const name = documents[request.id]?.match(/(?:query|mutation) (\w+)/)?.[1];
    if (name === "BookPageQuery") {
      const opening = handlers.read(GRAPH_ID);
      return Promise.resolve(
        jsonResponse({
          manifestation: buildManifestationPayload(opening.subtitle, {
            etag: opening.etag,
            authors: opening.authors.edges.map((edge) => edge.node.name),
            tags: opening.tags.edges.map((edge) => edge.node.name),
          }),
        }),
      );
    }
    if (name === "VersionsTabQuery") {
      const opening = handlers.read(GRAPH_ID);
      return Promise.resolve(
        jsonResponse({
          viewer: { id: "viewer", metadataReviewPreferences: { highlightChanges: false } },
          manifestation: buildManifestationPayload(opening.subtitle, {
            etag: opening.etag,
            authors: opening.authors.edges.map((edge) => edge.node.name),
            tags: opening.tags.edges.map((edge) => edge.node.name),
          }),
        }),
      );
    }
    if (name === "BookPageShelvesQuery") {
      return Promise.resolve(
        jsonResponse({
          manifestation: { id: GRAPH_ID, manualShelves: { edges: [], pageInfo } },
          shelves: { edges: [], pageInfo },
        }),
      );
    }
    if (name === "CurrentValueEditorQuery") {
      const id = z.string().parse(request.variables.id);
      return Promise.resolve(
        jsonResponse({
          manifestation: {
            id,
            lockedFields: [],
            work: { id: WORK_ID },
            currentMetadataVersions: [],
            metadata: handlers.read(id),
          },
        }),
      );
    }
    if (name === "TypeaheadMultiSelectRefetchQuery") {
      return Promise.resolve(
        jsonResponse({
          authorSuggestions: [],
          seriesSuggestions: [],
          genreSuggestions: [],
          moodSuggestions: [],
          tagSuggestions: [],
        }),
      );
    }
    if (name === "CurrentValueEditorSaveMutation" && handlers.save !== undefined) {
      return Promise.resolve(handlers.save(saveSchema.parse(request.variables.input)));
    }
    throw new Error(`Unexpected operation ${name ?? request.id}`);
  });
}

async function renderRealBookVersions() {
  const environment = relayEnvironment();
  const router = createMemoryRouter(
    [
      {
        path: "/b/:id",
        element: <BookPage />,
        shouldRevalidate: bookRoute.shouldRevalidate,
        loader: () => ({
          book: loadQuery<DetailQuery>(
            environment,
            bookPageQuery,
            { id: GRAPH_ID },
            { fetchPolicy: "network-only" },
          ),
          versions: loadQuery(
            environment,
            versionsTabQuery,
            { id: GRAPH_ID },
            { fetchPolicy: "network-only" },
          ),
          shelves: null,
          isChild: false,
        }),
      },
    ],
    { initialEntries: [`/b/${GRAPH_ID}?tab=versions`] },
  );
  return render(
    <RelayEnvironmentProvider environment={environment}>
      <Suspense fallback={null}>
        <RouterProvider router={router} />
      </Suspense>
    </RelayEnvironmentProvider>,
  );
}

afterEach(async () => {
  await cleanup();
  vi.restoreAllMocks();
  setRelayAccount(null);
});

describe("BookPage", () => {
  // Data loss boundary: the client chooses the restore target, which no backend test sees.
  test("Undo after Use restores the field's previous version", async () => {
    const initialSources = [
      {
        sourceKey: "openlibrary",
        name: "Open Library",
        matchType: "isbn",
        confidenceScore: 0.92,
        values: [
          {
            comparison: "DIFFERENT",
            version: {
              id: "ver-ol-subtitle",
              fieldName: "subtitle",
              status: "PENDING",
              newValue: { __typename: "MetadataProposalText", text: "New Subtitle" },
            },
          },
          {
            comparison: "DIFFERENT",
            version: {
              id: "ver-ol-publisher",
              fieldName: "publisher",
              status: "PENDING",
              newValue: { __typename: "MetadataProposalText", text: "Ace Books" },
            },
          },
        ],
      },
    ];
    const initialManifestation = buildManifestationPayload("Old Subtitle", {
      publisher: null,
      currentMetadataVersions: [
        { fieldName: "subtitle", versionId: "ver-prev-subtitle" },
        { fieldName: "publisher", versionId: null },
      ],
      metadataSources: initialSources,
    });

    const environment = createMockEnvironment();
    const router = createMemoryRouter(
      [
        {
          path: "/b/:id",
          element: <BookPage />,
          shouldRevalidate: bookRoute.shouldRevalidate,
          loader: () => ({
            book: loadQuery<DetailQuery>(
              environment,
              bookPageQuery,
              { id: GRAPH_ID },
              { fetchPolicy: "network-only" },
            ),
            versions: loadQuery(
              environment,
              versionsTabQuery,
              { id: GRAPH_ID },
              { fetchPolicy: "network-only" },
            ),
            shelves: null,
            isChild: false,
          }),
        },
      ],
      { initialEntries: [`/b/${GRAPH_ID}?tab=versions`] },
    );
    await render(
      <RelayEnvironmentProvider environment={environment}>
        <RouterProvider router={router} />
      </RelayEnvironmentProvider>,
    );

    await vi.waitFor(() => {
      environment.mock.resolve(bookPageQuery, { data: { manifestation: initialManifestation } });
    });
    await vi.waitFor(() => {
      environment.mock.resolve(versionsTabQuery, {
        data: {
          viewer: { id: "viewer", metadataReviewPreferences: { highlightChanges: false } },
          manifestation: initialManifestation,
        },
      });
    });

    await userEvent.click(page.getByRole("button", { name: "Use Subtitle from Open Library" }));
    await vi.waitFor(() => {
      const op = environment.mock.getMostRecentOperation();
      expect(op.request.node.operation.name).toBe("MetadataMatrixAcceptOneMutation");
    });
    environment.mock.resolveMostRecentOperation({
      data: {
        acceptMetadataVersion: {
          __typename: "MetadataVersionAccepted",
          manifestation: buildManifestationPayload("New Subtitle", {
            publisher: null,
            currentMetadataVersions: [
              { fieldName: "subtitle", versionId: "ver-ol-subtitle" },
              { fieldName: "publisher", versionId: null },
            ],
            metadataSources: [
              {
                sourceKey: "openlibrary",
                name: "Open Library",
                matchType: "isbn",
                confidenceScore: 0.92,
                values: [
                  {
                    comparison: "SAME",
                    version: {
                      id: "ver-ol-subtitle",
                      fieldName: "subtitle",
                      status: "PENDING",
                      newValue: { __typename: "MetadataProposalText", text: "New Subtitle" },
                    },
                  },
                  initialSources[0].values[1],
                ],
              },
            ],
          }),
        },
      },
    });

    await userEvent.click(page.getByRole("button", { name: "Undo", exact: true }));
    await vi.waitFor(() => {
      const op = environment.mock.getMostRecentOperation();
      expect(op.request.node.operation.name).toBe("MetadataMatrixRevertOneMutation");
      expect(op.request.variables.input).toEqual({
        id: GRAPH_ID,
        fieldName: "subtitle",
        versionId: "ver-prev-subtitle",
      });
    });
    environment.mock.resolveMostRecentOperation({
      data: {
        revertMetadataField: {
          __typename: "MetadataFieldReverted",
          manifestation: initialManifestation,
        },
      },
    });

    await userEvent.click(page.getByRole("button", { name: "Use Publisher from Open Library" }));
    await vi.waitFor(() => {
      const op = environment.mock.getMostRecentOperation();
      expect(op.request.node.operation.name).toBe("MetadataMatrixAcceptOneMutation");
    });
    environment.mock.resolveMostRecentOperation({
      data: {
        acceptMetadataVersion: {
          __typename: "MetadataVersionAccepted",
          manifestation: buildManifestationPayload("Old Subtitle", {
            publisher: "Ace Books",
            currentMetadataVersions: [
              { fieldName: "subtitle", versionId: "ver-prev-subtitle" },
              { fieldName: "publisher", versionId: "ver-ol-publisher" },
            ],
            metadataSources: [
              {
                sourceKey: "openlibrary",
                name: "Open Library",
                matchType: "isbn",
                confidenceScore: 0.92,
                values: [
                  initialSources[0].values[0],
                  {
                    comparison: "SAME",
                    version: {
                      id: "ver-ol-publisher",
                      fieldName: "publisher",
                      status: "PENDING",
                      newValue: { __typename: "MetadataProposalText", text: "Ace Books" },
                    },
                  },
                ],
              },
            ],
          }),
        },
      },
    });

    await userEvent.click(page.getByRole("button", { name: "Undo", exact: true }));
    await vi.waitFor(() => {
      const op = environment.mock.getMostRecentOperation();
      expect(op.request.node.operation.name).toBe("MetadataMatrixRevertOneMutation");
      expect(op.request.variables.input).toEqual({
        id: GRAPH_ID,
        fieldName: "publisher",
      });
      expect("versionId" in (op.request.variables.input as Record<string, unknown>)).toBe(false);
    });
    environment.mock.resolveMostRecentOperation({
      data: {
        revertMetadataField: {
          __typename: "MetadataFieldReverted",
          manifestation: initialManifestation,
        },
      },
    });
  });

  // Data loss boundary and focus-loss incident: cancelling a clear preserves input and focus.
  test("cancelling a populated-field clear keeps the edit and sends nothing; confirmation saves null", async () => {
    __seedCsrfTokenForTesting("synthetic-book-clear-csrf-token");
    setRelayAccount("book-clear");
    const writes: z.infer<typeof saveSchema>[] = [];
    const current = openingSnapshot("Original Subtitle");
    interceptBookFetch({
      read: () => current,
      save: (variables) => {
        writes.push(variables);
        const cleared = { ...current, subtitle: null };
        return jsonResponse({
          updateMetadata: {
            __typename: "MetadataSaved",
            manifestation: buildManifestationPayload(null, { etag: cleared.etag }),
          },
        });
      },
    });
    await renderRealBookVersions();
    await userEvent.click(page.getByRole("button", { name: "Edit Subtitle" }));
    await page.getByLabelText("Subtitle").fill("");
    await userEvent.click(page.getByRole("button", { name: "Save", exact: true }));
    const confirmation = page.getByRole("alertdialog", { name: "Confirm clearing Subtitle" });
    await expect.element(confirmation).toBeInTheDocument();
    await userEvent.click(confirmation.getByRole("button", { name: "Cancel", exact: true }));
    expect(writes).toHaveLength(0);
    await expect.element(page.getByLabelText("Subtitle")).toHaveValue("");
    await expect.element(page.getByRole("button", { name: "Save", exact: true })).toHaveFocus();
    await userEvent.click(page.getByRole("button", { name: "Save", exact: true }));
    await userEvent.click(confirmation.getByRole("button", { name: "Clear", exact: true }));
    await expect.element(page.getByLabelText("Subtitle")).not.toBeInTheDocument();
    expect(writes.at(0)?.patch).toEqual({ subtitle: null });
  });

  // REV-REQ-0019 and the data loss boundary: a refusal keeps the draft until Reload replaces its values and validator.
  test("retains refused input and reloads the in-place editor onto the current revision", async () => {
    __seedCsrfTokenForTesting("synthetic-book-stale-csrf-token");
    setRelayAccount("book-stale");
    const opening = openingSnapshot("Original Subtitle");
    const otherId = "another-manifestation";
    const other = openingSnapshot("Another book", '"dddddddddddddddddddddd"');
    const writes: z.infer<typeof saveSchema>[] = [];
    let finish: ((value: Response) => void) | undefined;
    let saves = 0;
    let current = opening;

    interceptBookFetch({
      read: (id) => (id === otherId ? other : current),
      save: (variables) => {
        writes.push(variables);
        saves += 1;
        if (saves === 1) {
          return new Promise<Response>((resolve) => {
            finish = resolve;
          });
        }
        if (saves === 2) {
          current = openingSnapshot("Changed elsewhere", '"bbbbbbbbbbbbbbbbbbbbbb"');
          return jsonResponse({
            updateMetadata: { __typename: "StaleBaseline", message: "The baseline is stale." },
          });
        }
        if (saves === 3) {
          return jsonResponse({
            updateMetadata: {
              __typename: "StaleBaseline",
              message: "The baseline is still stale.",
            },
          });
        }
        const updated = openingSnapshot("Updated Subtitle", '"cccccccccccccccccccccc"');
        return jsonResponse({
          updateMetadata: {
            __typename: "MetadataSaved",
            manifestation: buildManifestationPayload(updated.subtitle, { etag: updated.etag }),
          },
        });
      },
    });

    const rendered = await renderRealBookVersions();
    await userEvent.click(page.getByRole("button", { name: "Edit Subtitle" }));
    await page.getByLabelText("Subtitle").fill("Updated Subtitle");

    const otherRead = await fetchQuery<EditorQuery>(relayEnvironment(), currentValueEditorQuery, {
      id: otherId,
    }).toPromise();
    expect(otherRead).toMatchObject({ manifestation: { id: otherId } });

    await userEvent.click(page.getByRole("button", { name: "Save", exact: true }));
    await expect
      .element(page.getByRole("button", { name: "Save", exact: true }))
      .toHaveAttribute("data-pending");
    await expect.element(page.getByRole("button", { name: "Cancel", exact: true })).toBeDisabled();
    await expect.element(page.getByLabelText("Subtitle")).toHaveAttribute("readonly");

    finish?.(
      jsonResponse({
        updateMetadata: {
          __typename: "MetadataInvalid",
          message: "Invalid subtitle.",
          fieldErrors: [{ field: "subtitle", message: "Subtitle invalid." }],
        },
      }),
    );

    await expect.element(page.getByLabelText("Subtitle")).toHaveAttribute("aria-invalid", "true");
    await expect.element(page.getByLabelText("Subtitle")).toHaveValue("Updated Subtitle");

    await page.getByLabelText("Subtitle").fill("Corrected Subtitle");
    await userEvent.click(page.getByRole("button", { name: "Save", exact: true }));
    const reload = page.getByRole("button", { name: "Reload", exact: true });
    await expect.element(reload).toBeVisible();
    await expect
      .element(
        page.getByText(
          "This book's metadata was updated while you were editing. Your text is kept.",
        ),
      )
      .toBeVisible();
    await expect.element(page.getByLabelText("Subtitle")).toHaveValue("Corrected Subtitle");
    expect(writes.map((write) => write.baseline)).toEqual([opening.etag, opening.etag]);

    await page.getByLabelText("Subtitle").fill("Revised draft");
    await userEvent.click(page.getByRole("button", { name: "Save", exact: true }));
    await vi.waitFor(() => {
      expect(writes).toHaveLength(3);
    });
    expect(writes[2]).toMatchObject({
      baseline: opening.etag,
      patch: { subtitle: "Revised draft" },
    });

    await userEvent.click(reload);
    await expect.element(page.getByLabelText("Subtitle")).toHaveValue(current.subtitle ?? "");
    expect(writes).toHaveLength(3);

    await page.getByLabelText("Subtitle").fill("Updated Subtitle");
    await userEvent.click(page.getByRole("button", { name: "Save", exact: true }));
    await expect.element(page.getByLabelText("Subtitle")).not.toBeInTheDocument();
    expect(writes).toHaveLength(4);
    expect(writes[3]).toMatchObject({
      baseline: current.etag,
      patch: { subtitle: "Updated Subtitle" },
    });

    await rendered.unmount();
    await cleanup();
    let acknowledge: ((value: Response) => void) | undefined;
    vi.restoreAllMocks();
    interceptBookFetch({
      read: () => opening,
      save: () =>
        new Promise<Response>((resolve) => {
          acknowledge = resolve;
        }),
    });

    const dismissed = await renderRealBookVersions();
    await userEvent.click(page.getByRole("button", { name: "Edit Subtitle" }));
    await page.getByLabelText("Subtitle").fill("Dismissed edit");
    await userEvent.click(page.getByRole("button", { name: "Save", exact: true }));
    await expect
      .element(page.getByRole("button", { name: "Save", exact: true }))
      .toHaveAttribute("data-pending");
    await dismissed.unmount();
    await cleanup();

    await renderRealBookVersions();
    await userEvent.click(page.getByRole("button", { name: "Edit Subtitle" }));
    await page.getByLabelText("Subtitle").fill("Draft from reopened editor");
    acknowledge?.(
      jsonResponse({
        updateMetadata: {
          __typename: "MetadataSaved",
          manifestation: buildManifestationPayload("Dismissed edit", { etag: opening.etag }),
        },
      }),
    );
    await expect.element(page.getByLabelText("Subtitle")).toHaveValue("Draft from reopened editor");
    await expect.element(page.getByRole("button", { name: "Save", exact: true })).toBeVisible();
  });

  // Data loss boundary: Authors and Subjects preserve existing entries and commas in chip order.
  test("editing Authors and Subjects preserves existing entries and commas in order", async () => {
    __seedCsrfTokenForTesting("synthetic-book-list-csrf-token");
    setRelayAccount("book-list-preserve");
    const writes: z.infer<typeof saveSchema>[] = [];
    let authors = ["Ursula K. Le Guin", "Gene Wolfe"];
    let tags = ["Science Fiction, Classic"];
    let etag = '"aaaaaaaaaaaaaaaaaaaaaa"';

    interceptBookFetch({
      read: () => openingSnapshot("Original Subtitle", etag, { authors, tags }),
      save: (variables) => {
        writes.push(variables);
        if (variables.patch.contributors?.author !== undefined) {
          authors = variables.patch.contributors.author;
        }
        if (variables.patch.tags !== undefined) {
          tags = variables.patch.tags ?? [];
        }
        etag = writes.length === 1 ? '"bbbbbbbbbbbbbbbbbbbbbb"' : '"cccccccccccccccccccccc"';
        return jsonResponse({
          updateMetadata: {
            __typename: "MetadataSaved",
            manifestation: buildManifestationPayload("Original Subtitle", {
              etag,
              authors,
              tags,
            }),
          },
        });
      },
    });

    await renderRealBookVersions();

    await userEvent.click(page.getByRole("button", { name: "Edit Authors" }));
    const selectedAuthors = page.getByRole("grid", { name: /Selected Authors/ });
    await expect.element(selectedAuthors.getByText("Ursula K. Le Guin")).toBeVisible();
    await expect.element(selectedAuthors.getByText("Gene Wolfe")).toBeVisible();

    await page.getByRole("combobox", { name: /Add Authors/ }).fill("Octavia E. Butler");
    await userEvent.click(page.getByRole("option", { name: 'Create "Octavia E. Butler"' }));
    await userEvent.click(page.getByRole("button", { name: "Save", exact: true }));
    await expect
      .element(page.getByRole("combobox", { name: /Add Authors/ }))
      .not.toBeInTheDocument();
    expect(writes.at(0)?.patch).toEqual({
      contributors: { author: ["Ursula K. Le Guin", "Gene Wolfe", "Octavia E. Butler"] },
    });

    await userEvent.click(page.getByRole("button", { name: "Edit Subjects" }));
    const selectedSubjects = page.getByRole("grid", { name: /Selected Subjects/ });
    await expect.element(selectedSubjects.getByText("Science Fiction, Classic")).toBeVisible();

    await page.getByRole("combobox", { name: /Add Subjects/ }).fill("Speculative, Fiction");
    await userEvent.click(page.getByRole("option", { name: 'Create "Speculative, Fiction"' }));
    await userEvent.click(page.getByRole("button", { name: "Save", exact: true }));
    await expect
      .element(page.getByRole("combobox", { name: /Add Subjects/ }))
      .not.toBeInTheDocument();
    expect(writes.at(1)?.patch).toEqual({
      tags: ["Science Fiction, Classic", "Speculative, Fiction"],
    });
  });
});
