/**
 * @generated SignedSource<<a569fda08196c621f905a730017c0d6d>>
 * @relayHash 4f0891d13317ddcf35d3eda56c5cf024
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID b32e0fbdb9424f12ae05886551bb6f2149034a23731cfd3c5c026cee6e6881ec

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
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
          readonly " $fragmentSpreads": FragmentRefs<"ShelvesListPage_shelf">;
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
                  selections: [
                    v4 /*:: as any*/,
                    {
                      args: null,
                      kind: "FragmentSpread",
                      name: "ShelvesListPage_shelf",
                    },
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
                    v4 /*:: as any*/,
                    {
                      alias: null,
                      args: null,
                      kind: "ScalarField",
                      name: "name",
                      storageKey: null,
                    },
                    {
                      alias: null,
                      args: null,
                      kind: "ScalarField",
                      name: "isSystem",
                      storageKey: null,
                    },
                    {
                      alias: null,
                      args: null,
                      kind: "ScalarField",
                      name: "itemCount",
                      storageKey: null,
                    },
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
      id: "b32e0fbdb9424f12ae05886551bb6f2149034a23731cfd3c5c026cee6e6881ec",
      metadata: {},
      name: "BookPageRemoveShelfMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "9103885da198c0f9ca6e3d93217f2a06";

export default node;
