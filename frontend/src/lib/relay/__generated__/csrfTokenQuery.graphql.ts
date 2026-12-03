/**
 * @generated SignedSource<<6934d4963dff8e2c3a81c75067a7ad44>>
 * @relayHash 24f1837681713b9d463a12fb3b9d7893
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID d743554cbc654f73206d8539fc40895965c54942ec16c4300cf4786ee9932371

import { ConcreteRequest } from "relay-runtime";
export type csrfTokenQuery$variables = Record<PropertyKey, never>;
export type csrfTokenQuery$data = {
  readonly viewer: {
    readonly csrfToken: string | null | undefined;
  };
};
export type csrfTokenQuery = {
  response: csrfTokenQuery$data;
  variables: csrfTokenQuery$variables;
};

const node: ConcreteRequest = (function () {
  var v0 = {
    alias: null,
    args: null,
    kind: "ScalarField",
    name: "csrfToken",
    storageKey: null,
  };
  return {
    fragment: {
      argumentDefinitions: [],
      kind: "Fragment",
      metadata: {
        throwOnFieldError: true,
      },
      name: "csrfTokenQuery",
      selections: [
        {
          alias: null,
          args: null,
          concreteType: "Viewer",
          kind: "LinkedField",
          name: "viewer",
          plural: false,
          selections: [v0 /*:: as any*/],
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
      name: "csrfTokenQuery",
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
      id: "d743554cbc654f73206d8539fc40895965c54942ec16c4300cf4786ee9932371",
      metadata: {},
      name: "csrfTokenQuery",
      operationKind: "query",
      text: null,
    },
  };
})();

(node as any).hash = "733858e681a60b63623915b624b7b809";

export default node;
