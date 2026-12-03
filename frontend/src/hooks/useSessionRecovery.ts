import { useEffect } from "react";

import { useAccountState } from "@/lib/active-user";
import { invokeUnauthenticatedHandler } from "@/lib/query/client";

export function useSessionRecovery(): void {
  const { status } = useAccountState();
  useEffect(() => {
    if (status === "unauthenticated") invokeUnauthenticatedHandler();
  }, [status]);
}
