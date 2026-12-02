/**
 * @generated SignedSource<<bfe3a2b317da660e8a6e1534b53ec6bf>>
 * @relayHash ae8339b32fbe889b82635bb7db765e6a
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID d9dff7146dfd9305ac7b90b7f24898b5f271c9dd822145372dd6d2d1fae5975f

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type BookPageShelvesQuery$variables = {
  id: string;
};
export type BookPageShelvesQuery$data = {
  readonly manifestation:
    | {
        readonly " $fragmentSpreads": FragmentRefs<"BookPage_membership">;
      }
    | null
    | undefined;
  readonly " $fragmentSpreads": FragmentRefs<"ShelvesListPage_shelves">;
};
export type BookPageShelvesQuery = {
  response: BookPageShelvesQuery$data;
  variables: BookPageShelvesQuery$variables;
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
      name: "id",
      storageKey: null,
    },
    v3 = [
      {
        kind: "Literal",
        name: "first",
        value: 50,
      },
    ],
    v4 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "name",
      storageKey: null,
    },
    v5 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "__typename",
      storageKey: null,
    },
    v6 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "cursor",
      storageKey: null,
    },
    v7 = {
      alias: null,
      args: null,
      concreteType: "PageInfo",
      kind: "LinkedField",
      name: "pageInfo",
      plural: false,
      selections: [
        {
          alias: null,
          args: null,
          kind: "ScalarField",
          name: "endCursor",
          storageKey: null,
        },
        {
          alias: null,
          args: null,
          kind: "ScalarField",
          name: "hasNextPage",
          storageKey: null,
        },
      ],
      storageKey: null,
    };
  return {
    fragment: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Fragment",
      metadata: {
        throwOnFieldError: true,
      },
      name: "BookPageShelvesQuery",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: "Manifestation",
          kind: "LinkedField",
          name: "manifestation",
          plural: false,
          selections: [
            {
              args: null,
              kind: "FragmentSpread",
              name: "BookPage_membership",
            },
          ],
          storageKey: null,
        },
        {
          args: null,
          kind: "FragmentSpread",
          name: "ShelvesListPage_shelves",
        },
      ],
      type: "Query",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Operation",
      name: "BookPageShelvesQuery",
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
              args: v3 /*:: as any*/,
              concreteType: "ShelfConnection",
              kind: "LinkedField",
              name: "manualShelves",
              plural: false,
              selections: [
                {
                  alias: null,
                  args: null,
                  concreteType: "ShelfEdge",
                  kind: "LinkedField",
                  name: "edges",
                  plural: true,
                  selections: [
                    {
                      alias: null,
                      args: null,
                      concreteType: "Shelf",
                      kind: "LinkedField",
                      name: "node",
                      plural: false,
                      selections: [v2 /*:: as any*/, v4 /*:: as any*/, v5 /*:: as any*/],
                      storageKey: null,
                    },
                    v6 /*:: as any*/,
                  ],
                  storageKey: null,
                },
                v7 /*:: as any*/,
              ],
              storageKey: "manualShelves(first:50)",
            },
            {
              alias: null,
              args: v3 /*:: as any*/,
              filters: null,
              handle: "connection",
              key: "BookPage_manualShelves",
              kind: "LinkedHandle",
              name: "manualShelves",
            },
          ],
          storageKey: null,
        },
        {
          alias: null,
          args: v3 /*:: as any*/,
          concreteType: "ShelfConnection",
          kind: "LinkedField",
          name: "shelves",
          plural: false,
          selections: [
            {
              alias: null,
              args: null,
              concreteType: "ShelfEdge",
              kind: "LinkedField",
              name: "edges",
              plural: true,
              selections: [
                {
                  alias: null,
                  args: null,
                  concreteType: "Shelf",
                  kind: "LinkedField",
                  name: "node",
                  plural: false,
                  selections: [
                    v2 /*:: as any*/,
                    v4 /*:: as any*/,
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
                    v5 /*:: as any*/,
                  ],
                  storageKey: null,
                },
                v6 /*:: as any*/,
              ],
              storageKey: null,
            },
            v7 /*:: as any*/,
          ],
          storageKey: "shelves(first:50)",
        },
        {
          alias: null,
          args: v3 /*:: as any*/,
          filters: null,
          handle: "connection",
          key: "ShelvesListPage_shelves",
          kind: "LinkedHandle",
          name: "shelves",
        },
      ],
    },
    params: {
      id: "d9dff7146dfd9305ac7b90b7f24898b5f271c9dd822145372dd6d2d1fae5975f",
      metadata: {},
      name: "BookPageShelvesQuery",
      operationKind: "query",
      text: null,
    },
  };
})();

(node as any).hash = "6731efefc0e166d2c3fee752b6d060b4";

export default node;
