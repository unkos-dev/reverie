import {
  Environment,
  Network,
  ROOT_ID,
  RecordSource,
  Store,
  createOperationDescriptor,
  getRequest,
} from "relay-runtime";
import { loadQuery, type PreloadedQuery } from "react-relay";
import type { GraphQLTaggedNode, MissingFieldHandler, OperationType } from "relay-runtime";

import { graphqlNetwork } from "@/api/graphql";
import { confirmActiveAccount } from "@/lib/active-user";
import type { activeUserQuery } from "./__generated__/activeUserQuery.graphql";
import { clearLibraryVisits } from "./library-visit";

const LABEL_FIELDS = new Set(["authorLabels", "seriesLabels", "shelfLabels"]);

const missingFieldHandlers: MissingFieldHandler[] = [
  {
    kind: "linked",
    handle: (field, record, args) => {
      const id: unknown = args.id;
      return record?.getDataID() === ROOT_ID &&
        field.name === "manifestation" &&
        typeof id === "string"
        ? id
        : undefined;
    },
  },
  {
    kind: "pluralLinked",
    handle: (field, record, args) => {
      const ids: unknown = args.ids;
      if (record?.getDataID() !== ROOT_ID || !LABEL_FIELDS.has(field.name)) return undefined;
      return Array.isArray(ids) && ids.every((id) => typeof id === "string") ? ids : undefined;
    },
  },
];

let current: {
  account: string;
  environment: Environment;
  controller: AbortController;
  source: RecordSource;
  viewerQuery: PreloadedQuery<activeUserQuery> | null;
} | null = null;

export function setRelayAccount(account: string | null): void {
  if (current?.account === account) return;
  if (current !== null) {
    current.controller.abort();
    clearLibraryVisits();
    current.viewerQuery?.dispose();
    current.source.clear();
    current.environment.getStore().notify();
    current = null;
  }
  if (account !== null) {
    const controller = new AbortController();
    const source = new RecordSource();
    current = {
      source,
      account,
      controller,
      viewerQuery: null,
      environment: new Environment({
        network: Network.create((request, variables) =>
          graphqlNetwork(request, variables, controller.signal),
        ),
        store: new Store(source, { queryCacheExpirationTime: 5 * 60 * 1000 }),
        missingFieldHandlers,
      }),
    };
  }
}

export function seedConfirmedViewerQuery(
  document: GraphQLTaggedNode,
  data: Record<string, unknown>,
): PreloadedQuery<activeUserQuery> {
  if (current === null) throw new Error("Relay requires a confirmed account.");
  const { environment } = current;
  environment.commitPayload(createOperationDescriptor(getRequest(document), {}), data);
  current.viewerQuery?.dispose();
  current.viewerQuery = loadQuery<activeUserQuery>(
    environment,
    document,
    {},
    {
      fetchPolicy: "store-only",
    },
  );
  return current.viewerQuery;
}

export function relayEnvironment(): Environment {
  if (current === null) throw new Error("Relay requires a confirmed account.");
  return current.environment;
}

export function confirmedRelayEnvironment(): Environment | null {
  return current?.environment ?? null;
}

export async function preloadRouteQuery<T extends OperationType>(
  document: GraphQLTaggedNode,
  variables: T["variables"],
  signal: AbortSignal,
  fetchPolicy: "store-or-network" | "network-only" = "store-or-network",
): Promise<PreloadedQuery<T> | null> {
  const account = await confirmActiveAccount(signal);
  if (account.status !== "confirmed" || signal.aborted) return null;
  const reference = loadQuery<T>(account.environment, document, variables, { fetchPolicy });
  signal.addEventListener(
    "abort",
    () => {
      reference.dispose();
    },
    { once: true },
  );
  return reference;
}
