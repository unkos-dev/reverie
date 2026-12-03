import type { ReactElement, ReactNode } from "react";

import { ViewerContext, type ViewerKey } from "./viewer-context";

export function ViewerProvider({
  viewer,
  children,
}: Readonly<{ viewer: ViewerKey; children: ReactNode }>): ReactElement {
  return <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>;
}
