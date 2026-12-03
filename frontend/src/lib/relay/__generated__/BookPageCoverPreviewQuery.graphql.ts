/**
 * @generated SignedSource<<8a1014e389f9d65a11af2ba7b20ffc6f>>
 * @relayHash ad98cd9ea5576d77f485f91aeede713b
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID dfaa7a2811ab69aaae77c2069e2e1ffbda8076875f83c863b36145a785cf3e6b

import { ConcreteRequest } from "relay-runtime";
export type BookPageCoverPreviewQuery$variables = {
  id: string;
};
export type BookPageCoverPreviewQuery$data = {
  readonly manifestation:
    | {
        readonly coverUrl: string;
      }
    | null
    | undefined;
};
export type BookPageCoverPreviewQuery = {
  response: BookPageCoverPreviewQuery$data;
  variables: BookPageCoverPreviewQuery$variables;
};

const node: ConcreteRequest = (function () {
  var v0 = [
      {
        defaultValue: null,
        kind: "LocalArgument",
        name: "id",
      },
    ],
    v1 = [
      {
        kind: "Variable",
        name: "id",
        variableName: "id",
      },
    ],
    v2 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "coverUrl",
      storageKey: null,
    };
  return {
    fragment: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Fragment",
      metadata: null,
      name: "BookPageCoverPreviewQuery",
      selections: [
        {
          kind: "CatchField",
          field: {
            alias: null,
            args: v1 /*:: as any*/,
            concreteType: "Manifestation",
            kind: "LinkedField",
            name: "manifestation",
            plural: false,
            selections: [v2 /*:: as any*/],
            storageKey: null,
          },
          to: "NULL",
        },
      ],
      type: "Query",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Operation",
      name: "BookPageCoverPreviewQuery",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: "Manifestation",
          kind: "LinkedField",
          name: "manifestation",
          plural: false,
          selections: [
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
      id: "dfaa7a2811ab69aaae77c2069e2e1ffbda8076875f83c863b36145a785cf3e6b",
      metadata: {},
      name: "BookPageCoverPreviewQuery",
      operationKind: "query",
      text: null,
    },
  };
})();

(node as any).hash = "a25de83e3967e651d41cfeb4568f76f7";

export default node;
