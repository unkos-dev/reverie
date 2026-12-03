import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { cleanup, render } from "vitest-browser-react";
import { createOperationDescriptor, getRequest } from "relay-runtime";

import { __seedCsrfTokenForTesting, getCsrfToken } from "@/api/csrf";
import { AuthenticatedBoundary } from "@/components/AuthenticatedBoundary";
import { RootErrorBoundary } from "@/components/RootErrorBoundary";
import { confirmActiveAccount, forgetActiveUser, rememberActiveUser } from "@/lib/active-user";
import { invokeUnauthenticatedHandler, queryClient } from "@/lib/query/client";
import { queryKeys } from "@/lib/query/keys";
import ActiveUserDocument from "@/lib/relay/__generated__/activeUserQuery.graphql";
import { confirmedRelayEnvironment, relayEnvironment } from "@/lib/relay/environment";

beforeEach(() => {
  forgetActiveUser();
  queryClient.clear();
});

afterEach(async () => {
  await cleanup();
  forgetActiveUser();
  queryClient.clear();
  vi.restoreAllMocks();
});

async function renderBoundary(): Promise<void> {
  const router = createMemoryRouter(
    [
      {
        loader: async ({ request }) => {
          await confirmActiveAccount(request.signal);
          return null;
        },
        errorElement: <RootErrorBoundary />,
        element: <AuthenticatedBoundary />,
        children: [{ path: "/protected", element: <div>Protected account</div> }],
      },
    ],
    { initialEntries: ["/protected"] },
  );
  await render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

test("an unauthenticated Viewer clears private caches and navigates once", async () => {
  const id = "user_01h455vb4pex5vsknk084sn02q";
  rememberActiveUser(id);
  const environment = relayEnvironment();
  environment.commitPayload(createOperationDescriptor(getRequest(ActiveUserDocument), {}), {
    viewer: {
      id,
      role: "ADULT",
      isChild: false,
      displayName: "Reader",
      email: null,
      hasLocalPassword: true,
      themePreference: "SYSTEM",
    },
  });
  queryClient.setQueryData(queryKeys.tokens.list(), ["private token list"]);
  queryClient.setQueryData(queryKeys.auth.setupStatus(), { oidc_enabled: false });
  queryClient.getMutationCache().build(queryClient, { mutationKey: ["private token"] });
  __seedCsrfTokenForTesting("old-csrf");
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  const navigated = vi.fn();
  const capture = (event: NavigateEvent) => {
    if (new URL(event.destination.url).pathname !== "/login") return;
    event.preventDefault();
    navigated();
  };
  navigation.addEventListener("navigate", capture);
  try {
    await renderBoundary();
    await expect.poll(() => navigated.mock.calls.length).toBe(1);
    invokeUnauthenticatedHandler();
    expect(navigated).toHaveBeenCalledOnce();
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(fetchSpy.mock.calls[0]?.[0]).toBe("/api/graphql");
    expect(fetchSpy.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({
        id: getRequest(ActiveUserDocument).params.id,
        variables: {},
      }),
    );
    expect(confirmedRelayEnvironment()).toBeNull();
    expect(environment.getStore().getSource().get(id)).toBeUndefined();
    expect(getCsrfToken()).toBeNull();
    expect(queryClient.getQueryData(queryKeys.tokens.list())).toBeUndefined();
    expect(queryClient.getMutationCache().getAll()).toHaveLength(0);
    expect(queryClient.getQueryData(queryKeys.auth.setupStatus())).toEqual({ oidc_enabled: false });
  } finally {
    navigation.removeEventListener("navigate", capture);
  }
});

test.each([
  ["a 403", () => Promise.resolve(new Response(null, { status: 403 }))],
  ["a 500", () => Promise.resolve(new Response(null, { status: 500 }))],
  ["a network error", () => Promise.reject(new TypeError("Failed to fetch"))],
])("%s from Viewer shows the route error without a login redirect", async (_, respond) => {
  vi.spyOn(globalThis, "fetch").mockImplementationOnce(respond);
  const navigated = vi.fn();
  const capture = (event: NavigateEvent) => {
    if (new URL(event.destination.url).pathname !== "/login") return;
    event.preventDefault();
    navigated();
  };
  navigation.addEventListener("navigate", capture);
  try {
    await renderBoundary();
    await expect.element(page.getByRole("link", { name: "Back to library" })).toBeVisible();
    expect(navigated).not.toHaveBeenCalled();
  } finally {
    navigation.removeEventListener("navigate", capture);
  }
});
