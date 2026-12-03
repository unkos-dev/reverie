/**
 * @generated SignedSource<<a0641bf7465af623885330328293d004>>
 * @relayHash a1b3d097b3bf66a2a9c9db07aec72d2f
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID f2110af4948619c5e0d6456aca133b405f5dff2437bfa12902ec6718221afe85

import { ConcreteRequest } from "relay-runtime";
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
          readonly email: string | null | undefined;
          readonly emailVerified: boolean;
          readonly id: string;
          readonly mailEnabled: boolean;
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
  var v0 = [
      {
        alias: null,
        args: null,
        kind: "ScalarField",
        name: "message",
        storageKey: null,
      },
    ],
    v1 = [
      {
        alias: null,
        args: null,
        concreteType: null,
        kind: "LinkedField",
        name: "requestEmailVerification",
        plural: false,
        selections: [
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "__typename",
            storageKey: null,
          },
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
                    name: "id",
                    storageKey: null,
                  },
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
                ],
                storageKey: null,
              },
            ],
            type: "EmailVerificationRequested",
            abstractKey: null,
          },
          {
            kind: "InlineFragment",
            selections: v0 /*:: as any*/,
            type: "MailUnavailable",
            abstractKey: null,
          },
          {
            kind: "InlineFragment",
            selections: v0 /*:: as any*/,
            type: "EmailVerificationRefused",
            abstractKey: null,
          },
        ],
        storageKey: null,
      },
    ];
  return {
    fragment: {
      argumentDefinitions: [],
      kind: "Fragment",
      metadata: null,
      name: "accountEmailRequestMutation",
      selections: v1 /*:: as any*/,
      type: "Mutation",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: [],
      kind: "Operation",
      name: "accountEmailRequestMutation",
      selections: v1 /*:: as any*/,
    },
    params: {
      id: "f2110af4948619c5e0d6456aca133b405f5dff2437bfa12902ec6718221afe85",
      metadata: {},
      name: "accountEmailRequestMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "595ced5d3e97815f21b2deee05ab8720";

export default node;
