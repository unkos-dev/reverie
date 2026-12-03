/* oxlint-disable react/only-export-components */
/**
 * Route module for `/admin/dashboard`.
 */
import { getDashboardStats } from "@/api/dashboard";
import { queryClient } from "@/lib/query/client";
import { queryKeys } from "@/lib/query/keys";
import { currentConfirmedAccount } from "@/lib/active-user";

/** Prefetch dashboard statistics for a confirmed administrator. */
export async function loader(): Promise<null> {
  if (currentConfirmedAccount()?.role === "ADMIN") {
    await queryClient
      .query({
        queryKey: queryKeys.dashboard.stats(),
        queryFn: ({ signal }) => getDashboardStats(signal),
      })
      .catch(() => {});
  }
  return null;
}

/** Component export consumed by the route's `lazy()` callback. */
export { DashboardPage as Component } from "@/pages/admin/DashboardPage";
