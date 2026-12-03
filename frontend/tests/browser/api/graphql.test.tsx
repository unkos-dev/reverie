import { afterEach, expect, test, vi } from "vite-plus/test";
import { fetchQuery, getRequest } from "relay-runtime";

import { GraphQLExecutionError, graphqlNetwork } from "@/api/graphql";
import { ApiError } from "@/api/errors";
import ThemeDocument from "@/lib/relay/__generated__/ThemeProviderMutation.graphql";
import CsrfDocument from "@/lib/relay/__generated__/csrfTokenQuery.graphql";
import { __resetCsrfTokenForTesting } from "@/api/csrf";
import { forgetActiveUser, rememberActiveUser } from "@/lib/active-user";
import { setUnauthenticatedHandler } from "@/lib/query/client";
import { relayEnvironment } from "@/lib/relay/environment";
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

test("GraphQL network validates responses and requires CSRF only for mutations", async () => {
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
  rememberActiveUser("second-account");
  fetch.mockResolvedValueOnce(
    json({ errors: [{ message: "Forbidden", extensions: { code: "forbidden" } }] }),
  );
  await expect(request()).rejects.toBeInstanceOf(GraphQLExecutionError);
  expect(navigate).toHaveBeenCalledTimes(1);
});
