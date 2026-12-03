import { Suspense, useCallback, useEffect, useState, type ReactElement } from "react";
import { ErrorBoundary } from "react-error-boundary";
import {
  useMutation,
  usePreloadedQuery,
  useQueryLoader,
  useRelayEnvironment,
  type PreloadedQuery,
} from "react-relay";
import { Link, useLoaderData, useRevalidator } from "react-router";
import { fetchQuery, graphql, type Subscription } from "relay-runtime";

import { ApiError } from "@/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import type { accountEmailQuery } from "@/lib/relay/__generated__/accountEmailQuery.graphql";
import type { accountEmailRequestMutation } from "@/lib/relay/__generated__/accountEmailRequestMutation.graphql";
import { AuthShell } from "./auth-shell";

const accountEmailQueryDocument = graphql`
  query accountEmailQuery @throwOnFieldError {
    viewer {
      email
      emailVerified
      mailEnabled
    }
  }
`;

const requestMutation = graphql`
  mutation accountEmailRequestMutation {
    requestEmailVerification {
      __typename
      ... on EmailVerificationRequested {
        viewer {
          id
          email
          emailVerified
          mailEnabled
        }
      }
      ... on MailUnavailable {
        message
      }
      ... on EmailVerificationRefused {
        message
      }
    }
  }
`;

const emailFooter = (
  <Link to="/library" className="hover:text-fg underline underline-offset-4">
    Back to library
  </Link>
);

const emailBody = {
  "no-address": "Your account has no email address. Ask your administrator to add one.",
  verified: "Your email address is verified.",
  unavailable: "Email isn't set up on this server, so this address can't be verified yet.",
  sent: "Verification email requested. Open the link in it while signed in to this account. The email says when the link expires.",
  unverified: "Verify that you control this email address.",
};

export function Component(): ReactElement | null {
  const prepared = useLoaderData<PreloadedQuery<accountEmailQuery> | null>();
  const [reference] = useQueryLoader<accountEmailQuery>(accountEmailQueryDocument, prepared);
  const revalidator = useRevalidator();
  if (reference === null || reference === undefined) return null;

  return (
    <ErrorBoundary
      resetKeys={[reference]}
      fallback={
        <AuthShell title="" footer={emailFooter}>
          <FieldError>Could not load your email settings.</FieldError>
          <Button
            className="mt-4 w-full"
            isDisabled={revalidator.state === "loading"}
            onPress={() => {
              void revalidator.revalidate();
            }}
          >
            Try again
          </Button>
        </AuthShell>
      }
    >
      <Suspense
        fallback={
          <AuthShell title="" footer={emailFooter}>
            <div role="status" aria-label="Loading email settings">
              <Skeleton className="h-6 w-40" />
            </div>
          </AuthShell>
        }
      >
        <AccountEmailContent reference={reference} />
      </Suspense>
    </ErrorBoundary>
  );
}

function AccountEmailContent({
  reference,
}: Readonly<{ reference: PreloadedQuery<accountEmailQuery> }>): ReactElement {
  const { viewer } = usePreloadedQuery<accountEmailQuery>(accountEmailQueryDocument, reference);
  const { email, emailVerified } = viewer;
  const environment = useRelayEnvironment();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const view = emailView(viewer, sent);
  const focusTitle = useCallback((title: HTMLHeadingElement | null) => title?.focus(), []);

  useEffect(() => {
    if (email === null || emailVerified) return;
    let background: Subscription | undefined;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      background?.unsubscribe();
      background = fetchQuery<accountEmailQuery>(
        environment,
        accountEmailQueryDocument,
        {},
        {
          fetchPolicy: "network-only",
        },
      ).subscribe({ error: () => {} });
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      background?.unsubscribe();
    };
  }, [email, emailVerified, environment]);

  const [request, isInFlight] = useMutation<accountEmailRequestMutation>(requestMutation);

  function onCompleted(
    response: Partial<accountEmailRequestMutation["response"]> | undefined,
  ): void {
    const result = response?.requestEmailVerification;
    if (result === undefined) return;
    if (result.__typename === "EmailVerificationRequested") {
      setSent(true);
      setError(null);
    } else {
      setSent(false);
      setError(
        result.__typename === "MailUnavailable"
          ? "Email isn't available right now. Try again later."
          : "Could not confirm the request. Try again.",
      );
    }
  }

  function onError(cause: Error): void {
    setSent(false);
    setError(
      cause instanceof ApiError && cause.status === 429
        ? cause.detail
        : "Could not confirm the request. Try again.",
    );
  }

  return (
    <AuthShell
      title={
        <h1 key={view} ref={focusTitle} tabIndex={-1}>
          Email address
        </h1>
      }
      description={emailBody[view]}
      footer={emailFooter}
    >
      <div className="flex flex-col gap-4">
        {email !== null ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="break-all">{email}</span>
            <Badge variant="outline">{emailVerified ? "Verified" : "Not verified"}</Badge>
          </div>
        ) : null}
        {error !== null ? <FieldError>{error}</FieldError> : null}
        {view === "sent" || view === "unverified" ? (
          <Button
            className="w-full"
            variant={sent ? "outline" : "default"}
            isPending={isInFlight}
            onPress={() => {
              request({ variables: {}, onCompleted, onError });
            }}
          >
            {sent ? "Send again" : "Send verification email"}
          </Button>
        ) : null}
      </div>
    </AuthShell>
  );
}

function emailView(
  { email, emailVerified, mailEnabled }: accountEmailQuery["response"]["viewer"],
  sent: boolean,
): keyof typeof emailBody {
  if (email === null) return "no-address";
  if (emailVerified) return "verified";
  if (!mailEnabled) return "unavailable";
  return sent ? "sent" : "unverified";
}
