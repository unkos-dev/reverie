/**
 * @generated SignedSource<<6680e993ced08113d7229109f85bf2de>>
 * @relayHash 225c6f4bc32ef1b3ff7278cc5087299d
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID f8081ac40389525fc270663d5a850ee849b089c53e4c917b5a920fea93c3292c

import { ConcreteRequest } from "relay-runtime";
export type accountEmailQuery$variables = Record<PropertyKey, never>;
export type accountEmailQuery$data = {
  readonly viewer: {
    readonly email: string | null | undefined;
    readonly emailVerified: boolean;
    readonly mailEnabled: boolean;
  };
};
export type accountEmailQuery = {
  response: accountEmailQuery$data;
  variables: accountEmailQuery$variables;
};

const node: ConcreteRequest = (function () {
  var v0 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "email",
      storageKey: null,
    },
    v1 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "emailVerified",
      storageKey: null,
    },
    v2 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "mailEnabled",
      storageKey: null,
    };
  return {
    fragment: {
      argumentDefinitions: [],
      kind: "Fragment",
      metadata: {
        throwOnFieldError: true,
      },
      name: "accountEmailQuery",
      selections: [
        {
          alias: null,
          args: null,
          concreteType: "Viewer",
          kind: "LinkedField",
          name: "viewer",
          plural: false,
          selections: [v0 /*:: as any*/, v1 /*:: as any*/, v2 /*:: as any*/],
          storageKey: null,
        },
      ],
      type: "Query",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: [],
      kind: "Operation",
      name: "accountEmailQuery",
      selections: [
        {
          alias: null,
          args: null,
          concreteType: "Viewer",
          kind: "LinkedField",
          name: "viewer",
          plural: false,
          selections: [
            v0 /*:: as any*/,
            v1 /*:: as any*/,
            v2 /*:: as any*/,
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
    },
    params: {
      id: "f8081ac40389525fc270663d5a850ee849b089c53e4c917b5a920fea93c3292c",
      metadata: {},
      name: "accountEmailQuery",
      operationKind: "query",
      text: null,
    },
  };
})();

(node as any).hash = "c6ef3bf6f1bcc038f1c7efedd6482fac";

export default node;
