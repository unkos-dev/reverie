import { useSyncExternalStore } from "react";
import type { PreloadedQuery } from "react-relay";
import { fetchQuery, getRequest, graphql, type Environment } from "relay-runtime";
import { z } from "zod";

import { clearCsrfToken } from "@/api/csrf";
import { ApiError } from "@/api/errors";
import { fetchAccountConfirmation } from "@/api/graphql";
import { clearAuthenticatedQueryCache } from "@/lib/query/client";
import {
  relayEnvironment,
  seedConfirmedViewerQuery,
  setRelayAccount,
} from "@/lib/relay/environment";
import type { activeUserQuery } from "@/lib/relay/__generated__/activeUserQuery.graphql";

const query = graphql`
  query activeUserQuery @throwOnFieldError {
    viewer {
      id
      role
      isChild
      ...TopBar_viewer
      ...ThemeSync_viewer
      ...UsersPage_viewer
      ...DashboardPage_viewer
      ...SettingsPage_viewer
      ...TokensPage_viewer
    }
  }
`;

const confirmationSchema = z.object({
  viewer: z.object({
    id: z.string().min(1),
    role: z.enum(["ADMIN", "ADULT", "CHILD"]),
    isChild: z.boolean(),
  }),
});

type ConfirmedAccount = {
  status: "confirmed";
  accountId: string;
  role: activeUserQuery["response"]["viewer"]["role"];
  isChild: boolean;
  environment: Environment;
  queryRef: PreloadedQuery<activeUserQuery>;
};

type AccountState =
  | { status: "idle" | "loading" | "unauthenticated" | "disposed" }
  | { status: "error"; error: Error }
  | ConfirmedAccount;

let identityEpoch = 0;
let confirmedAccount: string | null = null;
let accountState: AccountState = { status: "idle" };
let inFlight: { controller: AbortController; promise: Promise<AccountState> } | null = null;
const listeners = new Set<() => void>();

function setAccountState(state: AccountState): void {
  accountState = state;
  for (const listener of listeners) listener();
}

export function activeUserEpoch(): number {
  return identityEpoch;
}

export function rememberActiveUser(id: string, expectedEpoch = identityEpoch): number | null {
  if (expectedEpoch !== identityEpoch) return null;
  if (confirmedAccount !== id) {
    identityEpoch += 1;
    if (confirmedAccount !== null) {
      clearCsrfToken();
      clearAuthenticatedQueryCache();
    }
    confirmedAccount = id;
  }
  setRelayAccount(id);
  return identityEpoch;
}

export function currentConfirmedAccount(): ConfirmedAccount | null {
  return accountState.status === "confirmed" ? accountState : null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAccountState(): AccountState {
  return useSyncExternalStore(subscribe, () => accountState);
}

export async function confirmActiveAccount(signal?: AbortSignal): Promise<AccountState> {
  if (accountState.status === "confirmed" || signal?.aborted === true) return accountState;
  if (inFlight === null) {
    const epoch = identityEpoch;
    const controller = new AbortController();
    const promise = (async (): Promise<AccountState> => {
      const documentId = getRequest(query).params.id;
      if (documentId === null) throw new Error("A generated account query ID is required.");
      const result = await fetchAccountConfirmation(documentId, controller.signal);
      if (epoch !== identityEpoch) return accountState;
      if (result.kind === "unauthenticated") {
        markSessionLapsed();
        return accountState;
      }
      const { viewer } = confirmationSchema.parse(result.data);
      const confirmedEpoch = rememberActiveUser(viewer.id, epoch);
      if (confirmedEpoch === null || confirmedEpoch !== identityEpoch) return accountState;
      const queryRef = seedConfirmedViewerQuery(query, result.data);
      setAccountState({
        status: "confirmed",
        accountId: viewer.id,
        role: viewer.role,
        isChild: viewer.isChild,
        environment: relayEnvironment(),
        queryRef,
      });
      return accountState;
    })().catch((error: unknown) => {
      if (epoch === identityEpoch || inFlight?.controller === controller)
        setAccountState({
          status: "error",
          error: error instanceof Error ? error : new Error("Account confirmation failed."),
        });
      return accountState;
    });
    const attempt = {
      controller,
      promise: promise.finally(() => {
        if (inFlight === attempt) inFlight = null;
      }),
    };
    inFlight = attempt;
    setAccountState({ status: "loading" });
  }

  const { promise } = inFlight;
  if (signal === undefined) return promise;
  return new Promise((resolve) => {
    const abort = () => {
      resolve(accountState);
    };
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    void promise.then((state) => {
      signal.removeEventListener("abort", abort);
      resolve(state);
    });
  });
}

export async function refreshViewerAccount(): Promise<void> {
  const account = currentConfirmedAccount();
  if (account === null) return;
  const epoch = identityEpoch;
  try {
    const result = await fetchQuery<activeUserQuery>(
      account.environment,
      query,
      {},
      {
        fetchPolicy: "network-only",
      },
    ).toPromise();
    if (epoch !== identityEpoch || result === undefined) return;
    setAccountState({ ...account, role: result.viewer.role, isChild: result.viewer.isChild });
  } catch (error) {
    if (epoch !== identityEpoch || (error instanceof ApiError && error.status === 401)) return;
    setAccountState({
      status: "error",
      error: error instanceof Error ? error : new Error("Account refresh failed."),
    });
  }
}

export function markSessionLapsed(): void {
  if (accountState.status === "unauthenticated") return;
  inFlight?.controller.abort();
  inFlight = null;
  identityEpoch += 1;
  confirmedAccount = null;
  setRelayAccount(null);
  clearCsrfToken();
  clearAuthenticatedQueryCache();
  setAccountState({ status: "unauthenticated" });
}

export function forgetActiveUser(): void {
  inFlight?.controller.abort();
  inFlight = null;
  identityEpoch += 1;
  confirmedAccount = null;
  setRelayAccount(null);
  clearCsrfToken();
  clearAuthenticatedQueryCache();
  setAccountState({ status: "disposed" });
}
