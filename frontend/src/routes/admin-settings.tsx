/* oxlint-disable react/only-export-components */
/**
 * Route module for `/admin/settings/:area`.
 */
import { queryClient } from "@/lib/query/client";
import { currentConfirmedAccount } from "@/lib/active-user";
import { settingsQueryOptions } from "@/pages/admin/settings/queries";

/** Fetch a fresh settings snapshot for a confirmed administrator. */
export async function loader(): Promise<null> {
  if (currentConfirmedAccount()?.role === "ADMIN") {
    await queryClient.query({ ...settingsQueryOptions(), staleTime: 0 }).catch(() => {});
  }
  return null;
}

/** Component export consumed by the route's `lazy()` callback. */
export { SettingsPage as Component } from "@/pages/admin/settings/SettingsPage";
