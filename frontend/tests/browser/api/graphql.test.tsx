import { afterEach, expect, test, vi } from "vite-plus/test";
import { fetchQuery, getRequest } from "relay-runtime";

import { GraphQLExecutionError, graphqlNetwork } from "@/api/graphql";
import { ApiError } from "@/api/errors";
import ThemeDocument from "@/lib/relay/__generated__/ThemeProviderMutation.graphql";
import CsrfDocument from "@/lib/relay/__generated__/csrfTokenQuery.graphql";
import { __resetCsrfTokenForTesting, __seedCsrfTokenForTesting, getCsrfToken } from "@/api/csrf";
import {
  activeUserEpoch,
  confirmActiveAccount,
  currentConfirmedAccount,
  forgetActiveUser,
  refreshViewerAccount,
  rememberActiveUser,
} from "@/lib/active-user";
import { queryClient, setUnauthenticatedHandler } from "@/lib/query/client";
import { queryKeys } from "@/lib/query/keys";
import { confirmedRelayEnvironment, relayEnvironment } from "@/lib/relay/environment";
import BootstrapDocument, {
  type libraryBootstrapQuery as BootstrapQuery,
} from "@/lib/relay/__generated__/libraryBootstrapQuery.graphql";

const variables: BootstrapQuery["variables"] = { authorIds: [], seriesIds: [], shelfIds: [] };

function bootstrapData(id: string) {
  return {
    authorLabels: [],
    seriesLabels: [],
    shelfLabels: [],
    viewer: {
      id,
      libraryPreferences: {
        hiddenColumns: null,
        density: null,
        view: null,
        sort: null,
        defaults: { hiddenColumns: [], density: "COMFORTABLE", view: "GRID", sort: [] },
      },
    },
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function request(): Promise<BootstrapQuery["response"] | undefined> {
  return fetchQuery<BootstrapQuery>(relayEnvironment(), BootstrapDocument, variables, {
    fetchPolicy: "network-only",
  }).toPromise();
}

afterEach(() => {
  forgetActiveUser();
  setUnauthenticatedHandler(() => {});
  vi.restoreAllMocks();
});

test("GraphQL network preserves failures, CSRF recovery and account isolation", async () => {
  __resetCsrfTokenForTesting();
  rememberActiveUser("first-account");
  const fetch = vi.spyOn(globalThis, "fetch");
  const data = bootstrapData("first-viewer");
  fetch.mockResolvedValueOnce(json({ data }));
  expect(await request()).toMatchObject({ viewer: { id: data.viewer.id } });
  const first = fetch.mock.calls[0];
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(new Headers(first[1]?.headers).has("X-CSRF-Token")).toBe(false);
  expect(first[0]).toBe("/api/graphql");
  expect(first[1]?.credentials).toBe("same-origin");
  expect(JSON.parse(typeof first[1]?.body === "string" ? first[1].body : "null")).toEqual({
    id: getRequest(BootstrapDocument).params.id,
    variables,
  });
  for (const body of [
    json(
      {
        type: "https://reverie.example/probs/validation",
        title: "Validation",
        detail: "Invalid",
        errors: { name: "Required" },
      },
      422,
    ),
    new Response("proxy error", { status: 502 }),
    new Response(null, { status: 503 }),
    json({ other: true }, 409),
  ]) {
    fetch.mockResolvedValueOnce(body);
    await expect(request()).rejects.toMatchObject({ status: body.status });
  }
  fetch.mockResolvedValueOnce(
    json(
      {
        type: "https://reverie.example/probs/validation",
        title: "Validation",
        detail: "Invalid",
        errors: { name: "Required" },
      },
      422,
    ),
  );
  await expect(request()).rejects.toMatchObject({
    status: 422,
    type: "https://reverie.example/probs/validation",
    title: "Validation",
    detail: "Invalid",
    errors: { name: "Required" },
  });
  fetch.mockClear();
  const csrf = (token: string) => json({ data: { viewer: { csrfToken: token } } });
  const theme = { updateThemePreference: { __typename: "ThemePreferenceUpdated" } };
  fetch
    .mockResolvedValueOnce(csrf("old-token"))
    .mockResolvedValueOnce(json({ type: "https://reverie.example/probs/csrf-mismatch" }, 403))
    .mockResolvedValueOnce(csrf("fresh-token"))
    .mockResolvedValueOnce(json({ data: theme }));
  const written = await graphqlNetwork(
    getRequest(ThemeDocument).params,
    { input: { themePreference: "DARK" } },
    new AbortController().signal,
  ).toPromise();
  expect(written).toMatchObject({ data: theme });
  expect(fetch).toHaveBeenCalledTimes(4);
  for (const index of [0, 2]) {
    expect(fetch.mock.calls[index]?.[0]).toBe("/api/graphql");
    expect(fetch.mock.calls[index]?.[1]?.body).toBe(
      JSON.stringify({
        id: getRequest(CsrfDocument).params.id,
        variables: {},
      }),
    );
  }
  expect(fetch.mock.calls[1]?.[1]?.body).toBe(fetch.mock.calls[3]?.[1]?.body);
  expect(new Headers(fetch.mock.calls[1]?.[1]?.headers).get("X-CSRF-Token")).toBe("old-token");
  expect(new Headers(fetch.mock.calls[3]?.[1]?.headers).get("X-CSRF-Token")).toBe("fresh-token");
  fetch.mockClear();
  fetch.mockResolvedValueOnce(
    json({
      data: bootstrapData("unpublished-viewer"),
      errors: [
        {
          message: "Refused",
          extensions: {
            code: "field-locked",
            lockedFields: ["title"],
            currentEtag: '"aaaaaaaaaaaaaaaaaaaaaa"',
            errors: { name: "Required" },
          },
        },
      ],
    }),
  );
  await expect(request()).rejects.toMatchObject({
    errors: [
      {
        message: "Refused",
        extensions: {
          code: "field-locked",
          lockedFields: ["title"],
          currentEtag: '"aaaaaaaaaaaaaaaaaaaaaa"',
          errors: { name: "Required" },
        },
      },
    ],
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(relayEnvironment().getStore().getSource().get("unpublished-viewer")).toBeUndefined();
  fetch.mockResolvedValueOnce(
    json({
      errors: [{ message: "An internal error occurred.", extensions: { code: "internal" } }],
    }),
  );
  await expect(request()).rejects.toBeInstanceOf(GraphQLExecutionError);
  for (const malformed of [
    {},
    { errors: [] },
    { errors: [{ message: 7 }] },
    { errors: [{ message: "" }] },
    { errors: [{ message: "Refused", extensions: { currentEtag: "weak" } }] },
    { data: null },
  ]) {
    fetch.mockResolvedValueOnce(json(malformed));
    await expect(request()).rejects.toThrow();
  }
  const navigate = vi.fn();
  setUnauthenticatedHandler(navigate);
  fetch.mockResolvedValueOnce(json({}, 401)).mockResolvedValueOnce(json({}, 401));
  const firstFailure = request();
  const secondFailure = graphqlNetwork(
    getRequest(BootstrapDocument).params,
    variables,
    new AbortController().signal,
  ).toPromise();
  await expect(firstFailure).rejects.toBeInstanceOf(ApiError);
  await expect(secondFailure).rejects.toBeInstanceOf(ApiError);
  expect(navigate).toHaveBeenCalledTimes(1);
  expect(confirmedRelayEnvironment()).toBeNull();
  rememberActiveUser("second-account");
  const secondEnv = relayEnvironment();
  expect(secondEnv.getStore().getSource().get(data.viewer.id)).toBeUndefined();
  fetch.mockResolvedValueOnce(
    json({ errors: [{ message: "Forbidden", extensions: { code: "forbidden" } }] }),
  );
  await expect(request()).rejects.toBeInstanceOf(GraphQLExecutionError);
  expect(confirmedRelayEnvironment()).toBe(secondEnv);
  expect(navigate).toHaveBeenCalledTimes(1);
});

test("Viewer refresh isolates accounts and discards outstanding GraphQL responses", async () => {
  const firstId = "user_01h455vb4pex5vsknk084sn02q";
  const nextId = "user_01h455vb4pex5vsknk084sn02r";
  const viewer = {
    id: firstId,
    role: "ADULT",
    isChild: false,
    displayName: "First account",
    email: null,
    hasLocalPassword: true,
    themePreference: "SYSTEM",
  };
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(json({ data: { viewer } }));
  const navigate = vi.fn();
  setUnauthenticatedHandler(navigate);
  await confirmActiveAccount();
  const previous = relayEnvironment();
  expect(currentConfirmedAccount()).toMatchObject({ accountId: firstId });
  fetch.mockResolvedValueOnce(
    json({ data: { viewer: { ...viewer, role: "CHILD", isChild: true } } }),
  );
  await refreshViewerAccount();
  expect(currentConfirmedAccount()).toMatchObject({
    accountId: firstId,
    role: "CHILD",
    isChild: true,
  });
  expect(confirmedRelayEnvironment()).toBe(previous);
  queryClient.setQueryData(queryKeys.tokens.list(), ["first account tokens"]);
  __seedCsrfTokenForTesting("first account token");

  let respond: (response: Response) => void = () => {
    throw new Error("Deferred request not initialised");
  };
  const pending = new Promise<Response>((resolve) => {
    respond = resolve;
  });
  fetch.mockImplementationOnce(() => pending);
  const published = vi.fn();
  const completed = vi.fn();
  const cancelledSource = fetchQuery<BootstrapQuery>(previous, BootstrapDocument, variables, {
    fetchPolicy: "network-only",
  });
  const subscription = cancelledSource.subscribe({
    next: published,
    error: published,
    complete: completed,
  });
  const cancelledRequest = cancelledSource.toPromise();
  const signal = fetch.mock.calls.at(-1)?.[1]?.signal;
  const epoch = activeUserEpoch();
  const nextViewer = { ...viewer, id: nextId, displayName: "Next account" };
  const nextRecordAtAbort = vi.fn(() => previous.getStore().getSource().get(nextId));
  signal?.addEventListener("abort", nextRecordAtAbort, { once: true });
  fetch.mockResolvedValueOnce(json({ data: { viewer: nextViewer } }));
  await refreshViewerAccount();
  const nextEnv = relayEnvironment();
  expect(nextEnv).not.toBe(previous);
  expect(currentConfirmedAccount()).toMatchObject({ accountId: nextId });
  expect(signal?.aborted).toBe(true);
  expect(nextRecordAtAbort).toHaveReturnedWith(undefined);
  await vi.waitFor(() => {
    expect(completed).toHaveBeenCalledOnce();
  });
  await expect(cancelledRequest).resolves.toBeUndefined();
  respond(json({ data: bootstrapData("late-first-viewer") }));
  fetch.mockResolvedValueOnce(json({ data: bootstrapData(nextId) }));
  await request();
  expect(published).not.toHaveBeenCalled();
  expect(completed).toHaveBeenCalledOnce();
  expect(previous.getStore().getSource().get(nextId)).toBeUndefined();
  expect(previous.getStore().getSource().get("late-first-viewer")).toBeUndefined();
  expect(nextEnv.getStore().getSource().get("late-first-viewer")).toBeUndefined();
  expect(nextEnv.getStore().getSource().get(firstId)).toBeUndefined();
  expect(queryClient.getQueryData(queryKeys.tokens.list())).toBeUndefined();
  expect(getCsrfToken()).toBeNull();
  expect(rememberActiveUser(firstId, epoch)).toBeNull();
  expect(confirmedRelayEnvironment()).toBe(nextEnv);
  subscription.unsubscribe();

  fetch.mockImplementationOnce(() => new Promise<Response>(() => {}));
  const lost = vi.fn();
  const lostValues = vi.fn();
  const lostSource = fetchQuery<BootstrapQuery>(nextEnv, BootstrapDocument, variables, {
    fetchPolicy: "network-only",
  });
  const lostSubscription = lostSource.subscribe({
    next: lostValues,
    error: lostValues,
    complete: lost,
  });
  const lostRequest = lostSource.toPromise();
  const lostSignal = fetch.mock.calls.at(-1)?.[1]?.signal;
  forgetActiveUser();
  expect(lostSignal?.aborted).toBe(true);
  await vi.waitFor(() => {
    expect(lost).toHaveBeenCalledOnce();
  });
  await expect(lostRequest).resolves.toBeUndefined();
  expect(lostValues).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
  lostSubscription.unsubscribe();

  const aborted = new AbortController();
  aborted.abort();
  fetch.mockClear();
  const alreadyCompleted = vi.fn();
  await expect(
    graphqlNetwork(getRequest(BootstrapDocument).params, variables, aborted.signal)
      .do({ complete: alreadyCompleted, next: lostValues, error: lostValues })
      .toPromise(),
  ).resolves.toBeUndefined();
  expect(alreadyCompleted).toHaveBeenCalledOnce();
  expect(lostValues).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
