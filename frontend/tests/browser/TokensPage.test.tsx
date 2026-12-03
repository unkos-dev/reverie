import { RelayEnvironmentProvider, useLazyLoadQuery } from "react-relay";
import { createOperationDescriptor, getRequest } from "relay-runtime";
import { createMockEnvironment } from "relay-test-utils";

import { userGraphQLId } from "@/api/graphql";
import ActiveUserDocument, {
  type activeUserQuery,
} from "@/lib/relay/__generated__/activeUserQuery.graphql";
import { ViewerProvider } from "@/lib/relay/ViewerProvider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, cleanup } from "vitest-browser-react";
import { page, userEvent } from "vite-plus/test/browser";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { RouterProvider, createMemoryRouter, type RouteObject } from "react-router";
import type { ReactElement } from "react";

import { queryKeys } from "@/lib/query/keys";
import type { Token } from "@/api/tokens";
import * as tokensApi from "@/api/tokens";

import { TokensPage } from "@/pages/tokens/TokensPage";

vi.mock("@/api/tokens", { spy: true });

afterEach(async () => {
  await cleanup();
  vi.restoreAllMocks();
});

beforeEach(() => {
  for (const method of Object.values(tokensApi)) {
    if (vi.isMockFunction(method)) method.mockReset();
  }
  vi.clearAllMocks();
  vi.mocked(tokensApi.listTokens).mockRejectedValue(new Error("Unmocked list request"));
});

const ADULT_ME = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  display_name: "Alice",
  email: "alice@example.com",
  role: "adult" as const,
  is_child: false,
  theme_preference: "system",
  csrf_token: null,
};

function makeToken(overrides: Partial<Token> = {}): Token {
  return {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    name: "My Kindle",
    scopes: ["read"],
    expires_at: null,
    last_used_at: null,
    created_at: "2026-05-25T00:00:00Z",
    ...overrides,
  };
}

async function renderTokensPage(): Promise<void> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const environment = createMockEnvironment();
  environment.commitPayload(createOperationDescriptor(getRequest(ActiveUserDocument), {}), {
    viewer: {
      id: userGraphQLId(ADULT_ME.id),
      role: "ADULT",
      displayName: ADULT_ME.display_name,
      email: ADULT_ME.email,
      isChild: ADULT_ME.is_child,
      hasLocalPassword: true,
      themePreference: "SYSTEM",
    },
  });

  function Viewer(): ReactElement {
    const { viewer } = useLazyLoadQuery<activeUserQuery>(
      ActiveUserDocument,
      {},
      { fetchPolicy: "store-only" },
    );
    return (
      <ViewerProvider viewer={viewer}>
        <RouterProvider router={router} />
      </ViewerProvider>
    );
  }
  client.setQueryData(queryKeys.tokens.list(), []);
  const routes: RouteObject[] = [{ path: "/tokens", element: <TokensPage /> }];
  const router = createMemoryRouter(routes, { initialEntries: ["/tokens"] });

  function Wrapper(): ReactElement {
    return (
      <QueryClientProvider client={client}>
        <RelayEnvironmentProvider environment={environment}>
          <Viewer />
        </RelayEnvironmentProvider>
      </QueryClientProvider>
    );
  }

  await render(<Wrapper />);
  await expect.element(page.getByRole("heading", { name: "API tokens" })).toBeInTheDocument();
}

test("submits the chosen read-only level and 30-day expiry", async () => {
  const create = vi.spyOn(tokensApi, "createToken").mockResolvedValue({
    ...makeToken({ name: "reader" }),
    token: "rvpat_11111111-1111-4111-8111-111111111111.secretvalue",
  });
  await renderTokensPage();
  const user = userEvent;

  await user.click(page.getByRole("button", { name: "New token" }));
  await user.type(page.getByLabelText("Name"), "reader");
  await user.click(page.getByRole("button", { name: /Access level/ }));
  await user.click(page.getByRole("option", { name: /^Read-only/ }));
  await user.click(page.getByRole("button", { name: /Expires/ }));
  await user.click(page.getByRole("option", { name: "30 days" }));
  await user.click(page.getByRole("button", { name: "Create" }));

  expect(create).toHaveBeenCalledWith({
    name: "reader",
    scopes: ["read"],
    expiresInDays: 30,
  });
});
