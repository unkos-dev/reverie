import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vite-plus/test/browser";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { RelayEnvironmentProvider, fetchQuery, loadQuery } from "react-relay";
import { z } from "zod";
import trustedDocuments from "../../../backend/graphql-documents.json";
import { __seedCsrfTokenForTesting } from "@/api/csrf";
import { relayEnvironment, setRelayAccount } from "@/lib/relay/environment";
import formQuery, {
  type EditMetadataDialogQuery as FormQuery,
} from "@/lib/relay/__generated__/EditMetadataDialogQuery.graphql";
import { EditMetadataDialog, type EditableField } from "@/pages/book/EditMetadataDialog";

const ID = "11111111-1111-4111-8111-111111111111";
const WORK = "22222222-2222-4222-8222-222222222222";
const FIELDS: readonly EditableField[] = [{ name: "subtitle", label: "Subtitle" }];
const GRAPH_ID = `manifestation-${ID}`;
const documents: Record<string, string> = trustedDocuments;
const requestSchema = z.object({ id: z.string(), variables: z.record(z.string(), z.unknown()) });
const saveSchema = z.object({
  id: z.string(),
  baseline: z.string(),
  patch: z.object({
    subtitle: z.string().nullable().optional(),
    publicationDate: z.string().nullable().optional(),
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
function snapshot(subtitle = "Original Subtitle", etag = '"aaaaaaaaaaaaaaaaaaaaaa"') {
  return {
    id: revisionId(etag),
    etag,
    title: "Original Title",
    subtitle,
    description: null,
    language: null,
    publisher: null,
    publicationDate: null,
    isbn10: null,
    isbn13: null,
    isbnMismatch: false,
    pages: null,
    contentRating: null,
  };
}
function response(data: unknown): Response {
  return new Response(JSON.stringify({ data }), {
    headers: { "Content-Type": "application/json" },
  });
}
function saved(
  metadata: Omit<ReturnType<typeof snapshot>, "subtitle"> & { subtitle: string | null },
): Response {
  return response({
    updateMetadata: {
      __typename: "MetadataSaved",
      manifestation: {
        id: GRAPH_ID,
        metadata,
        isbn13: metadata.isbn13,
        isbn10: metadata.isbn10,
        isbnMismatch: metadata.isbnMismatch,
        publisher: metadata.publisher,
        publicationDate: metadata.publicationDate,
        work: {
          id: `work-${WORK}`,
          title: metadata.title,
          description: metadata.description,
          language: metadata.language,
        },
      },
    },
  });
}
function refused(refusal: Record<string, unknown>): Response {
  return response({ updateMetadata: refusal });
}
function intercept(handlers: {
  read: (id: string) => ReturnType<typeof snapshot>;
  save?: (variables: z.infer<typeof saveSchema>) => Response | Promise<Response>;
}): void {
  vi.spyOn(globalThis, "fetch").mockImplementation((_input, init) => {
    const request = requestSchema.parse(JSON.parse(z.string().parse(init?.body)));
    const name = documents[request.id]?.match(/(?:query|mutation) (\w+)/)?.[1];
    if (name === "EditMetadataDialogQuery") {
      const id = z.string().parse(request.variables.id);
      return Promise.resolve(
        response({
          manifestation: {
            id,
            lockedFields: [],
            work: { id: `work-${WORK}`, __typename: "Work" },
            metadata: handlers.read(id),
          },
        }),
      );
    }
    if (name === "EditMetadataDialogSaveMutation" && handlers.save !== undefined)
      return Promise.resolve(handlers.save(saveSchema.parse(request.variables.input)));
    throw new Error(`Unexpected operation ${name ?? request.id}`);
  });
}
async function renderDialog(fields: readonly EditableField[] = FIELDS) {
  const onOpenChange = vi.fn();
  const environment = relayEnvironment();
  const queryRef = loadQuery<FormQuery>(environment, formQuery, { id: GRAPH_ID });
  const result = await render(
    <RelayEnvironmentProvider environment={environment}>
      <EditMetadataDialog
        queryRef={queryRef}
        load={vi.fn()}
        open
        onOpenChange={onOpenChange}
        onDiscard={() => {
          onOpenChange(false);
        }}
        onDraftChange={vi.fn()}
        lockedFields={[]}
        title="Original Title"
        fields={fields}
      />
    </RelayEnvironmentProvider>,
  );
  return { ...result, onOpenChange };
}
beforeEach(() => {
  __seedCsrfTokenForTesting("synthetic-metadata-form-csrf-token");
  setRelayAccount("metadata-form");
});
afterEach(async () => {
  await cleanup();
  vi.restoreAllMocks();
  setRelayAccount(null);
});

// REV-REQ-0019 and the data loss boundary: a refusal keeps the draft until Reload replaces its values and validator.
test("retains refused input and reloads the Book dialog onto the current revision", async () => {
  const opening = snapshot();
  const otherId = "another-manifestation";
  const other = snapshot("Another book", '"dddddddddddddddddddddd"');
  const writes: z.infer<typeof saveSchema>[] = [];
  let finish: ((value: Response) => void) | undefined;
  let saves = 0;
  let current = opening;
  intercept({
    read: (id) => (id === otherId ? other : current),
    save: (variables) => {
      writes.push(variables);
      saves += 1;
      if (saves === 1)
        return new Promise<Response>((resolve) => {
          finish = resolve;
        });
      if (saves === 2) {
        current = snapshot("Changed elsewhere", '"bbbbbbbbbbbbbbbbbbbbbb"');
        return refused({ __typename: "StaleBaseline", message: "The baseline is stale." });
      }
      if (saves === 3)
        return refused({ __typename: "StaleBaseline", message: "The baseline is still stale." });
      return saved(snapshot("Updated Subtitle", '"cccccccccccccccccccccc"'));
    },
  });
  const rendered = await renderDialog([...FIELDS, { name: "pub_date", label: "Publication date" }]);
  await page.getByLabelText("Publication date").fill("unknown");
  await page.getByLabelText("Subtitle").fill("Updated Subtitle");
  const otherRead = await fetchQuery<FormQuery>(relayEnvironment(), formQuery, {
    id: otherId,
  }).toPromise();
  expect(otherRead).toMatchObject({ manifestation: { id: otherId } });
  await userEvent.click(page.getByRole("button", { name: /^(Save changes|Saving…)$/ }));
  await expect
    .element(page.getByRole("button", { name: /^(Save changes|Saving…)$/ }))
    .toHaveAttribute("data-pending");
  await expect.element(page.getByRole("button", { name: "Close", exact: true })).toBeDisabled();
  await expect.element(page.getByLabelText("Subtitle")).toHaveAttribute("readonly");
  finish?.(
    refused({
      __typename: "MetadataInvalid",
      message: "Invalid publication date.",
      fieldErrors: [
        { field: "pub_date", message: "Use YYYY-MM-DD or YYYY. Leave empty if unknown." },
      ],
    }),
  );
  await expect
    .element(page.getByLabelText("Publication date"))
    .toHaveAttribute("aria-invalid", "true");
  await expect.element(page.getByLabelText("Publication date")).toHaveValue("unknown");
  await expect.element(page.getByLabelText("Subtitle")).toHaveValue("Updated Subtitle");
  await page.getByLabelText("Publication date").fill("2024-06");
  await userEvent.click(page.getByRole("button", { name: /^(Save changes|Saving…)$/ }));
  const reload = page.getByRole("button", { name: "Discard edits and reload", exact: true });
  await expect.element(reload).toBeVisible();
  await expect.element(page.getByLabelText("Subtitle")).toHaveValue("Updated Subtitle");
  expect(writes.map((write) => write.baseline)).toEqual([opening.etag, opening.etag]);
  await page.getByLabelText("Subtitle").fill("Revised draft");
  await userEvent.click(page.getByRole("button", { name: /^(Save changes|Saving…)$/ }));
  await expect
    .element(page.getByText("Another session changed this book. Your edits are kept."))
    .toBeVisible();
  expect(writes[2]).toMatchObject({
    baseline: opening.etag,
    patch: { subtitle: "Revised draft" },
  });
  await userEvent.click(reload);
  await expect.element(page.getByLabelText("Subtitle")).toHaveValue(current.subtitle);
  expect(writes).toHaveLength(3);
  await page.getByLabelText("Subtitle").fill("Updated Subtitle");
  await userEvent.click(page.getByRole("button", { name: /^(Save changes|Saving…)$/ }));
  await vi.waitFor(() => {
    expect(rendered.onOpenChange).toHaveBeenCalledWith(false);
  });
  expect(writes).toHaveLength(4);
  expect(writes[3]).toMatchObject({
    baseline: current.etag,
    patch: { subtitle: "Updated Subtitle" },
  });
  await rendered.unmount();
  let acknowledge: ((value: Response) => void) | undefined;
  vi.restoreAllMocks();
  intercept({
    read: () => opening,
    save: () =>
      new Promise<Response>((resolve) => {
        acknowledge = resolve;
      }),
  });
  const dismissed = await renderDialog();
  await page.getByLabelText("Subtitle").fill("Dismissed edit");
  await userEvent.click(page.getByRole("button", { name: /^(Save changes|Saving…)$/ }));
  await expect
    .element(page.getByRole("button", { name: /^(Save changes|Saving…)$/ }))
    .toHaveAttribute("data-pending");
  await dismissed.unmount();
  await renderDialog();
  await page.getByLabelText("Subtitle").fill("Draft from reopened dialog");
  acknowledge?.(saved(snapshot("Dismissed edit")));
  expect(dismissed.onOpenChange).not.toHaveBeenCalled();
  await expect.element(page.getByLabelText("Subtitle")).toHaveValue("Draft from reopened dialog");
});

// Data loss boundary and focus-loss incident: cancelling a clear preserves input and focus.
test("cancelling a populated-field clear keeps the edit and sends nothing; confirmation saves null", async () => {
  const writes: z.infer<typeof saveSchema>[] = [];
  const current = snapshot();
  intercept({
    read: () => current,
    save: (variables) => {
      writes.push(variables);
      return saved({ ...current, subtitle: null });
    },
  });
  const rendered = await renderDialog();
  await page.getByLabelText("Subtitle").fill("");
  await userEvent.click(page.getByRole("button", { name: /^(Save changes|Saving…)$/ }));
  const confirmation = page.getByRole("alertdialog", { name: "Confirm clearing Subtitle" });
  await expect.element(confirmation).toBeInTheDocument();
  await userEvent.click(confirmation.getByRole("button", { name: "Cancel", exact: true }));
  expect(writes).toHaveLength(0);
  await expect.element(page.getByLabelText("Subtitle")).toHaveValue("");
  await expect
    .element(page.getByRole("button", { name: /^(Save changes|Saving…)$/ }))
    .toHaveFocus();
  await userEvent.click(page.getByRole("button", { name: /^(Save changes|Saving…)$/ }));
  await userEvent.click(confirmation.getByRole("button", { name: "Clear and save" }));
  await vi.waitFor(() => {
    expect(rendered.onOpenChange).toHaveBeenCalledWith(false);
  });
  expect(writes.at(0)?.patch).toEqual({ subtitle: null });
});
