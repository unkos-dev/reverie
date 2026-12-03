import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { getRequest } from "relay-runtime";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { cleanup, render } from "vitest-browser-react";

import { __seedCsrfTokenForTesting, getCsrfToken } from "@/api/csrf";
import { confirmActiveAccount, forgetActiveUser } from "@/lib/active-user";
import { queryClient } from "@/lib/query/client";
import { queryKeys } from "@/lib/query/keys";
import ActiveUserDocument from "@/lib/relay/__generated__/activeUserQuery.graphql";
import PasswordDocument from "@/lib/relay/__generated__/accountPasswordMutation.graphql";
import { confirmedRelayEnvironment } from "@/lib/relay/environment";
import { ThemeProvider } from "@/lib/theme/ThemeProvider";
import { Component as AccountPassword } from "@/routes/account-password";

const id = "user_01h455vb4pex5vsknk084sn02q";
const current = "fixture-current-password";
const next = "fixture-new-password";

afterEach(async () => {
  await cleanup();
  forgetActiveUser();
  queryClient.clear();
  vi.restoreAllMocks();
});

test.each([
  { __typename: "PasswordChanged", changed: true },
  { __typename: "PasswordChangeRefused", message: "Current password is incorrect." },
] as const)("account password handles $__typename without storing credentials", async (result) => {
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({
        data: {
          viewer: {
            id,
            role: "ADULT",
            isChild: false,
            displayName: "Reader",
            email: null,
            themePreference: "SYSTEM",
            hasLocalPassword: true,
          },
        },
      }),
    )
    .mockResolvedValueOnce(Response.json({ data: { changeOwnPassword: result } }));
  const account = await confirmActiveAccount();
  if (account.status !== "confirmed") throw new Error("Test account not confirmed.");
  const source = account.environment.getStore().getSource();
  expect(source.get(id)).toBeDefined();
  queryClient.setQueryData(queryKeys.auth.setupStatus(), {
    setup_required: false,
    local_auth_enabled: true,
    oidc_enabled: false,
    email_recovery_enabled: false,
    password_min_length: 15,
    password_max_length: 256,
  });
  queryClient.setQueryData(queryKeys.tokens.list(), ["private token list"]);
  queryClient.getMutationCache().build(queryClient, { mutationKey: ["private token"] });
  __seedCsrfTokenForTesting("old-csrf");
  function Login() {
    expect(confirmedRelayEnvironment()).toBeNull();
    expect(source.get(id)).toBeUndefined();
    expect(getCsrfToken()).toBeNull();
    expect(queryClient.getQueryData(queryKeys.tokens.list())).toBeUndefined();
    expect(queryClient.getMutationCache().getAll()).toHaveLength(0);
    return <h1>Sign in again</h1>;
  }
  const router = createMemoryRouter(
    [
      { path: "/account/password", element: <AccountPassword /> },
      { path: "/login", element: <Login /> },
    ],
    { initialEntries: ["/account/password"] },
  );
  await render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await userEvent.fill(page.getByLabelText("Current password"), current);
  await userEvent.fill(page.getByLabelText("New password"), next);
  await userEvent.click(page.getByRole("button", { name: "Change password" }));
  if (result.__typename === "PasswordChanged") {
    await expect.element(page.getByRole("heading", { name: "Sign in again" })).toBeVisible();
    expect(router.state.location.search).toBe("?outcome=password-changed");
  } else {
    await expect.element(page.getByText(result.message)).toBeVisible();
    expect(confirmedRelayEnvironment()).toBe(account.environment);
    expect(JSON.stringify(source.toJSON())).not.toContain(current);
    expect(JSON.stringify(source.toJSON())).not.toContain(next);
  }
  expect(fetchSpy.mock.calls[0]?.[1]?.body).toBe(
    JSON.stringify({ id: getRequest(ActiveUserDocument).params.id, variables: {} }),
  );
  expect(fetchSpy.mock.calls[1]?.[1]?.body).toBe(
    JSON.stringify({
      id: getRequest(PasswordDocument).params.id,
      variables: { input: { currentPassword: current, newPassword: next } },
    }),
  );
});
