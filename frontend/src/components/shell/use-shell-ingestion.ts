import { useQuery as useHttpQuery } from "@tanstack/react-query";
import { matchPath, useLocation } from "react-router";

import { getDashboardActivity, getDashboardStats } from "@/api/dashboard";
import { getInputCounts } from "@/api/ingestion";
import { useFragment } from "react-relay";
import { graphql } from "relay-runtime";
import type { useShellIngestion_viewer$key } from "@/lib/relay/__generated__/useShellIngestion_viewer.graphql";
import { ACTIVITY_LIMIT } from "@/lib/ingestion";
import { queryKeys } from "@/lib/query/keys";

const viewerFragment = graphql`
  fragment useShellIngestion_viewer on Viewer @throwOnFieldError {
    role
  }
`;

export function useShellIngestion(viewer: useShellIngestion_viewer$key): {
  attention: number;
  scanRunning: boolean;
  enrichmentRunning: boolean;
} {
  const { pathname } = useLocation();
  const isIngestionRoute = matchPath("/admin/dashboard", pathname) !== null;
  const { role } = useFragment<useShellIngestion_viewer$key>(viewerFragment, viewer);
  const enabled = role === "ADMIN";
  const activity = useHttpQuery({
    queryKey: queryKeys.dashboard.activity(ACTIVITY_LIMIT),
    queryFn: ({ signal }) => getDashboardActivity(ACTIVITY_LIMIT, signal),
    enabled,
    refetchInterval: (query) => {
      if (isIngestionRoute) return false;
      return query.state.data?.batches[0]?.ended_at === null ? 3000 : 30_000;
    },
    refetchOnWindowFocus: !isIngestionRoute,
  });
  const scanRunning = activity.data?.batches[0]?.ended_at === null;
  const stats = useHttpQuery({
    queryKey: queryKeys.dashboard.stats(),
    queryFn: ({ signal }) => getDashboardStats(signal),
    enabled,
    refetchInterval: (query) =>
      scanRunning ||
      query.state.data?.enrichment_breakdown.some(
        (entry) => entry.status === "in_progress" && entry.count > 0,
      )
        ? 3000
        : 30_000,
    refetchOnWindowFocus: true,
  });
  const enrichmentRunning =
    stats.data?.enrichment_breakdown.some(
      (entry) => entry.status === "in_progress" && entry.count > 0,
    ) ?? false;
  const counts = useHttpQuery({
    queryKey: queryKeys.ingestion.counts(),
    queryFn: ({ signal }) => getInputCounts(signal),
    enabled,
    refetchInterval: () => {
      if (isIngestionRoute) return false;
      return scanRunning || enrichmentRunning ? 3000 : 30_000;
    },
    refetchOnWindowFocus: !isIngestionRoute,
  });
  const attention = counts.data?.attention_total ?? 0;
  return { attention, scanRunning, enrichmentRunning };
}
