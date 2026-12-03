/**
 * @generated SignedSource<<0bc8f38b1d7658cb62f582d1c5cf4899>>
 * @relayHash 4190d87c006b01fa1038563feae9d84f
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 65b7b318af3c1b04e6d102eacc0e7019f47943854494d9702ea70b91cde1cb2e

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type accountEmailRequestMutation$variables = Record<PropertyKey, never>;
export type accountEmailRequestMutation$data = {
  readonly requestEmailVerification:
    | {
        readonly __typename: "EmailVerificationRefused";
        readonly message: string;
      }
    | {
        readonly __typename: "EmailVerificationRequested";
        readonly viewer: {
          readonly " $fragmentSpreads": FragmentRefs<"accountEmail_viewer">;
        };
      }
    | {
        readonly __typename: "MailUnavailable";
        readonly message: string;
      }
    | {
        // This will never be '%other', but we need some
        // value in case none of the concrete values match.
        readonly __typename: "%other";
      };
};
export type accountEmailRequestMutation = {
  response: accountEmailRequestMutation$data;
  variables: accountEmailRequestMutation$variables;
};

const node: ConcreteRequest = (function () {
  var v0 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "__typename",
      storageKey: null,
    },
    v1 = [
      {
        alias: null,
        args: null,
        kind: "ScalarField",
        name: "message",
        storageKey: null,
      },
    ],
    v2 = {
      kind: "InlineFragment",
      selections: v1 /*:: as any*/,
      type: "MailUnavailable",
      abstractKey: null,
    },
    v3 = {
      kind: "InlineFragment",
      selections: v1 /*:: as any*/,
      type: "EmailVerificationRefused",
      abstractKey: null,
    };
  return {
    fragment: {
      argumentDefinitions: [],
      kind: "Fragment",
      metadata: null,
      name: "accountEmailRequestMutation",
      selections: [
        {
          alias: null,
          args: null,
          concreteType: null,
          kind: "LinkedField",
          name: "requestEmailVerification",
          plural: false,
          selections: [
            v0 /*:: as any*/,
            {
              kind: "InlineFragment",
              selections: [
                {
                  alias: null,
                  args: null,
                  concreteType: "Viewer",
                  kind: "LinkedField",
                  name: "viewer",
                  plural: false,
                  selections: [
                    {
                      args: null,
                      kind: "FragmentSpread",
                      name: "accountEmail_viewer",
                    },
                  ],
                  storageKey: null,
                },
              ],
              type: "EmailVerificationRequested",
              abstractKey: null,
            },
            v2 /*:: as any*/,
            v3 /*:: as any*/,
          ],
          storageKey: null,
        },
      ],
      type: "Mutation",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: [],
      kind: "Operation",
      name: "accountEmailRequestMutation",
      selections: [
        {
          alias: null,
          args: null,
          concreteType: null,
          kind: "LinkedField",
          name: "requestEmailVerification",
          plural: false,
          selections: [
            v0 /*:: as any*/,
            {
              kind: "InlineFragment",
              selections: [
                {
                  alias: null,
                  args: null,
                  concreteType: "Viewer",
                  kind: "LinkedField",
                  name: "viewer",
                  plural: false,
                  selections: [
                    {
                      alias: null,
                      args: null,
                      kind: "ScalarField",
                      name: "email",
                      storageKey: null,
                    },
                    {
                      alias: null,
                      args: null,
                      kind: "ScalarField",
                      name: "emailVerified",
                      storageKey: null,
                    },
                    {
                      alias: null,
                      args: null,
                      kind: "ScalarField",
                      name: "mailEnabled",
                      storageKey: null,
                    },
                    {
                      alias: null,
                      args: null,
                      kind: "ScalarField",
                      name: "id",
                      storageKey: null,
                    },
                  ],
                  storageKey: null,
                },
              ],
              type: "EmailVerificationRequested",
              abstractKey: null,
            },
            v2 /*:: as any*/,
            v3 /*:: as any*/,
          ],
          storageKey: null,
        },
      ],
    },
    params: {
      id: "65b7b318af3c1b04e6d102eacc0e7019f47943854494d9702ea70b91cde1cb2e",
      metadata: {},
      name: "accountEmailRequestMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "c4e3a3113e3387e698b6978408d31e52";

export default node;
