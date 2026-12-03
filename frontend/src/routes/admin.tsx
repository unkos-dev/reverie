/* oxlint-disable react/only-export-components */
/**
 * Route module for `/admin/users`.
 */
import { listUsers } from "@/api/users";
import { queryClient } from "@/lib/query/client";
import { queryKeys } from "@/lib/query/keys";
import { currentConfirmedAccount } from "@/lib/active-user";

/** Prefetch the user list for a confirmed administrator. */
export async function loader(): Promise<null> {
  if (currentConfirmedAccount()?.role === "ADMIN") {
    await queryClient
      .query({
        queryKey: queryKeys.users.list(),
        queryFn: ({ signal }) => listUsers(signal),
      })
      .catch(() => {});
  }
  return null;
}

/** Component export consumed by the route's `lazy()` callback. */
export { UsersPage as Component } from "@/pages/admin/UsersPage";
