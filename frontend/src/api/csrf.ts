import { getRequest, graphql } from "relay-runtime";
import { z } from "zod";

const query = graphql`
  query csrfTokenQuery @throwOnFieldError {
    viewer {
      csrfToken
    }
  }
`;

const csrfResponse = z.object({
  errors: z.never().optional(),
  data: z.object({ viewer: z.object({ csrfToken: z.string().min(1).nullish() }) }),
});

let cachedToken: string | null = null;
let csrfGeneration = 0;

export function getCsrfToken(): string | null {
  return cachedToken;
}

export function clearCsrfToken(): void {
  csrfGeneration += 1;
  cachedToken = null;
}

export async function refreshCsrfTokenWithStatus(
  signal?: AbortSignal,
): Promise<{ token: string | null; unauthorizedResponse: Response | null }> {
  const gen = csrfGeneration;
  let token: string | null = null;
  let unauthorizedResponse: Response | null = null;
  try {
    // THREAT: Keep the synchronizer token outside Relay's normalised record store.
    const response = await fetch("/api/graphql", {
      method: "POST",
      body: JSON.stringify({ id: getRequest(query).params.id, variables: {} }),
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      signal,
    });
    if (response.status === 401) unauthorizedResponse = response;
    if (response.ok) {
      const parsed = csrfResponse.safeParse(await response.json());
      if (parsed.success) token = parsed.data.data.viewer.csrfToken ?? null;
    }
  } catch {
    token = null;
  }
  if (gen === csrfGeneration) {
    cachedToken = token;
    return { token, unauthorizedResponse };
  }
  return { token: null, unauthorizedResponse: null };
}

export async function refreshCsrfToken(signal?: AbortSignal): Promise<string | null> {
  return (await refreshCsrfTokenWithStatus(signal)).token;
}

export function __resetCsrfTokenForTesting(): void {
  clearCsrfToken();
}

export function __seedCsrfTokenForTesting(token: string): void {
  csrfGeneration += 1;
  cachedToken = token;
}
