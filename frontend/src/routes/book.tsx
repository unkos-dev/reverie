/* oxlint-disable react/only-export-components */
import type { PreloadedQuery } from "react-relay";
import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";

import { confirmActiveAccount, currentConfirmedAccount } from "@/lib/active-user";
import bookShelvesQuery, {
  type BookPageShelvesQuery,
} from "@/lib/relay/__generated__/BookPageShelvesQuery.graphql";
import { preloadRouteQuery } from "@/lib/relay/environment";
import bookPageQuery, { type BookPageQuery } from "@/lib/relay/__generated__/BookPageQuery.graphql";
import versionsTabQuery, {
  type VersionsTabQuery,
} from "@/lib/relay/__generated__/VersionsTabQuery.graphql";

export const BookTabSchema = z.enum(["overview", "versions"]).catch("overview");
export type BookTab = z.infer<typeof BookTabSchema>;

export type BookRouteData = {
  book: PreloadedQuery<BookPageQuery>;
  versions: PreloadedQuery<VersionsTabQuery> | null;
  shelves: PreloadedQuery<BookPageShelvesQuery> | null;
  isChild: boolean;
};

export async function loader({
  params,
  request,
}: LoaderFunctionArgs): Promise<BookRouteData | null> {
  const id = params.id;
  if (id === undefined) throw new Response("Not found", { status: 404 });
  void document.fonts.load('500 1em "Spectral"');
  const tab = BookTabSchema.parse(new URL(request.url).searchParams.get("tab") ?? undefined);
  await confirmActiveAccount(request.signal);
  const account = currentConfirmedAccount();
  if (request.signal.aborted || account === null) return null;
  const { isChild } = account;
  const [book, versions, shelves] = await Promise.all([
    preloadRouteQuery<BookPageQuery>(bookPageQuery, { id }, request.signal),
    !isChild && tab === "versions"
      ? preloadRouteQuery<VersionsTabQuery>(versionsTabQuery, { id }, request.signal)
      : null,
    !isChild && tab === "overview"
      ? preloadRouteQuery<BookPageShelvesQuery>(bookShelvesQuery, { id }, request.signal)
      : null,
  ]);
  return book === null ? null : { book, versions, shelves, isChild };
}

export { BookPage as Component } from "@/pages/book/BookPage";
