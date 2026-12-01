/* oxlint-disable react/only-export-components */
import type { PreloadedQuery } from "react-relay";
import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";

import { authMeQueryOptions } from "@/hooks/useAuthMe";
import { queryClient } from "@/lib/query/client";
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
  const tab = BookTabSchema.parse(new URL(request.url).searchParams.get("tab") ?? undefined);
  const account = await queryClient.query(authMeQueryOptions);
  if (account == null) return null;
  const isChild = account.is_child;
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
