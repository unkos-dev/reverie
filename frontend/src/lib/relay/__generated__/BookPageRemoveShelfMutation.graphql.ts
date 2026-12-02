/**
 * @generated SignedSource<<61086d1ee6eea2905cf0cd235ebf0a03>>
 * @relayHash 07ad8c16cee57c12f361a39ffe1e878e
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID f2b04a41c3d6f6308199332e67bf356041b32a7838092f9e06331f0b2bc5c12f

import { ConcreteRequest } from "relay-runtime";
export type RemoveShelfItemInput = {
  manifestationId: string;
  shelfId: string;
};
export type BookPageRemoveShelfMutation$variables = {
  connections: ReadonlyArray<string>;
  input: RemoveShelfItemInput;
};
export type BookPageRemoveShelfMutation$data = {
  readonly removeShelfItem:
    | {
        readonly __typename: "ShelfItemRemoved";
        readonly shelf: {
          readonly id: string;
          readonly itemCount: number;
          readonly updatedAt: string;
        };
      }
    | {
        // This will never be '%other', but we need some
        // value in case none of the concrete values match.
        readonly __typename: "%other";
      };
};
export type BookPageRemoveShelfMutation = {
  response: BookPageRemoveShelfMutation$data;
  variables: BookPageRemoveShelfMutation$variables;
};

const node: ConcreteRequest = (function () {
  var v0 = {
      defaultValue: null,
      kind: "LocalArgument",
      name: "connections",
    },
    v1 = {
      defaultValue: null,
      kind: "LocalArgument",
      name: "input",
    },
    v2 = [
      {
        kind: "Variable",
        name: "input",
        variableName: "input",
      },
    ],
    v3 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "__typename",
      storageKey: null,
    },
    v4 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "id",
      storageKey: null,
    },
    v5 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "itemCount",
      storageKey: null,
    },
    v6 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "updatedAt",
      storageKey: null,
    };
  return {
    fragment: {
      argumentDefinitions: [v0 /*:: as any*/, v1 /*:: as any*/],
      kind: "Fragment",
      metadata: null,
      name: "BookPageRemoveShelfMutation",
      selections: [
        {
          alias: null,
          args: v2 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "removeShelfItem",
          plural: false,
          selections: [
            v3 /*:: as any*/,
            {
              kind: "InlineFragment",
              selections: [
                {
                  alias: null,
                  args: null,
                  concreteType: "Shelf",
                  kind: "LinkedField",
                  name: "shelf",
                  plural: false,
                  selections: [v4 /*:: as any*/, v5 /*:: as any*/, v6 /*:: as any*/],
                  storageKey: null,
                },
              ],
              type: "ShelfItemRemoved",
              abstractKey: null,
            },
          ],
          storageKey: null,
        },
      ],
      type: "Mutation",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: [v1 /*:: as any*/, v0 /*:: as any*/],
      kind: "Operation",
      name: "BookPageRemoveShelfMutation",
      selections: [
        {
          alias: null,
          args: v2 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "removeShelfItem",
          plural: false,
          selections: [
            v3 /*:: as any*/,
            {
              kind: "InlineFragment",
              selections: [
                {
                  alias: null,
                  args: null,
                  concreteType: "Shelf",
                  kind: "LinkedField",
                  name: "shelf",
                  plural: false,
                  selections: [
                    v4 /*:: as any*/,
                    {
                      alias: null,
                      args: null,
                      filters: null,
                      handle: "deleteEdge",
                      key: "",
                      kind: "ScalarHandle",
                      name: "id",
                      handleArgs: [
                        {
                          kind: "Variable",
                          name: "connections",
                          variableName: "connections",
                        },
                      ],
                    },
                    v5 /*:: as any*/,
                    v6 /*:: as any*/,
                  ],
                  storageKey: null,
                },
              ],
              type: "ShelfItemRemoved",
              abstractKey: null,
            },
          ],
          storageKey: null,
        },
      ],
    },
    params: {
      id: "f2b04a41c3d6f6308199332e67bf356041b32a7838092f9e06331f0b2bc5c12f",
      metadata: {},
      name: "BookPageRemoveShelfMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "61bbc6b4f9c4288cb847c4e87d34599f";

export default node;
