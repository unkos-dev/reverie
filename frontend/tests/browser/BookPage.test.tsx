import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vite-plus/test/browser";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { RouterProvider, createMemoryRouter } from "react-router";
import { RelayEnvironmentProvider, loadQuery } from "react-relay";
import { createMockEnvironment } from "relay-test-utils";
import bookPageQuery, {
  type BookPageQuery as DetailQuery,
} from "@/lib/relay/__generated__/BookPageQuery.graphql";
import versionsTabQuery from "@/lib/relay/__generated__/VersionsTabQuery.graphql";
import { BookPage } from "@/pages/book/BookPage";
import { bookRoute } from "@/routes/production";

afterEach(async () => {
  await cleanup();
  vi.restoreAllMocks();
});
describe("BookPage", () => {
  // Data loss boundary and focus-loss incident: Cancel sends nothing and returns focus.
  test("Clear asks first, Cancel sends nothing, and closing restores focus", async () => {
    const id = "manifestation";
    const pageInfo = {
      hasNextPage: false,
      hasPreviousPage: false,
      startCursor: null,
      endCursor: null,
    };
    const manifestation = {
      id,
      __typename: "Manifestation",
      coverUrl: "",
      fileFormat: "EPUB",
      fileRecord: { sizeBytes: 1024, managedPath: "karamazov.epub" },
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
      isbn10: "0374528373",
      isbn13: "9780374528379",
      isbnMismatch: false,
      publisher: null,
      publicationDate: null,
      pages: null,
      ingestionStatus: "COMPLETE",
      validationStatus: "CLEAN",
      enrichmentStatus: "COMPLETE",
      createdAt: "2026-01-01T00:00:00Z",
      work: {
        id: "work",
        __typename: "Work",
        title: "The Brothers Karamazov",
        subtitle: null,
        description: "Existing prose",
        language: "en",
        selectedSeries: null,
        manifestations: { edges: [], pageInfo },
        detailAuthors: {
          edges: [
            {
              cursor: "author",
              node: {
                id: "author",
                __typename: "Author",
                name: "Fyodor Dostoevsky",
              },
            },
          ],
          pageInfo,
        },
      },
      tags: { edges: [], pageInfo },
      versions: {
        pendingCount: 1,
        pending: {
          edges: [
            {
              cursor: "version",
              node: {
                id: "pending",
                __typename: "MetadataVersion",
                fieldName: "description",
                fieldLockable: true,
                source: "openlibrary",
                newValue: { __typename: "MetadataProposalText", text: "Alt description" },
                status: "PENDING",
                confidenceScore: 0.8,
                matchType: "title",
                observationCount: 1,
              },
            },
          ],
          pageInfo,
        },
      },
    };
    const environment = createMockEnvironment();
    const writes = vi.spyOn(environment, "executeMutation");
    function resolveRead(query: typeof bookPageQuery): Promise<void> {
      return vi.waitFor(() => {
        environment.mock.resolve(query, { data: { manifestation } });
      });
    }
    const router = createMemoryRouter(
      [
        {
          path: "/b/:id",
          element: <BookPage />,
          shouldRevalidate: bookRoute.shouldRevalidate,
          loader: () => {
            const reference = loadQuery<DetailQuery>(
              environment,
              bookPageQuery,
              { id },
              { fetchPolicy: "network-only" },
            );
            return { book: reference, versions: null, shelves: null, isChild: false };
          },
        },
      ],
      { initialEntries: [`/b/${id}`] },
    );
    await render(
      <RelayEnvironmentProvider environment={environment}>
        <RouterProvider router={router} />
      </RelayEnvironmentProvider>,
    );
    await resolveRead(bookPageQuery);
    await userEvent.click(page.getByRole("tab", { name: /metadata/i }));
    await resolveRead(versionsTabQuery);
    const clear = page
      .getByRole("region", { name: "Description", exact: true })
      .getByRole("button", { name: /^clear$/i });
    await userEvent.click(clear);
    const confirmation = page.getByRole("alertdialog", { name: /clear description/i });
    await expect.element(confirmation).toBeInTheDocument();
    expect(writes).not.toHaveBeenCalled();
    await userEvent.click(confirmation.getByRole("button", { name: "Cancel" }));
    await expect.element(confirmation).not.toBeInTheDocument();
    expect(writes).not.toHaveBeenCalled();
    await expect.element(clear).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await userEvent.click(confirmation.getByRole("button", { name: "Clear value" }));
    await expect.element(confirmation).not.toBeInTheDocument();
    await expect.element(clear).toHaveFocus();
    expect(writes).toHaveBeenCalledTimes(1);
  });
});
