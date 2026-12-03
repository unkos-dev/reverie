import { createContext, useContext } from "react";

import type { activeUserQuery } from "./__generated__/activeUserQuery.graphql";

export type ViewerKey = activeUserQuery["response"]["viewer"];
export const ViewerContext = createContext<ViewerKey | null>(null);

export function useViewerKey(): ViewerKey {
  const viewer = useContext(ViewerContext);
  if (viewer === null) throw new Error("Viewer requires a confirmed account.");
  return viewer;
}
