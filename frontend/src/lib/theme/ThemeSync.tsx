import { useEffect, useRef } from "react";
import { useFragment } from "react-relay";
import { graphql } from "relay-runtime";

import { useViewerKey } from "@/lib/relay/viewer-context";
import type { ThemeSync_viewer$key } from "@/lib/relay/__generated__/ThemeSync_viewer.graphql";
import { useTheme } from "./ThemeProvider";

const fragment = graphql`
  fragment ThemeSync_viewer on Viewer @throwOnFieldError {
    themePreference
  }
`;

export function ThemeSync(): null {
  const { themePreference } = useFragment<ThemeSync_viewer$key>(fragment, useViewerKey());
  const { reconcilePreference } = useTheme();
  const reconciled = useRef(false);
  useEffect(() => {
    if (reconciled.current) return;
    reconciled.current = true;
    reconcilePreference(themePreference);
  }, [reconcilePreference, themePreference]);
  return null;
}
