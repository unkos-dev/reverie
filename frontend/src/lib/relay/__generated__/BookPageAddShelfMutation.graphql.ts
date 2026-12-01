/**
 * @generated SignedSource<<2cd4d47ab58557e17c85dc7fe28abdf8>>
 * @relayHash 9ca14b747963cf9f82c33d6c90c24a4e
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 860531a18337b8d97f3ebdf0863fd8cf6b77429f95b93d54be6372e3b5c8e1e0

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type AddShelfItemInput = {
  manifestationId: string;
  shelfId: string;
};
export type BookPageAddShelfMutation$variables = {
  input: AddShelfItemInput;
};
export type BookPageAddShelfMutation$data = {
  readonly addShelfItem:
    | {
        readonly __typename: "ShelfItemAdded";
        readonly edge: {
          readonly node: {
            readonly " $fragmentSpreads": FragmentRefs<"BookPage_membership">;
          };
        };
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
export type BookPageAddShelfMutation = {
  response: BookPageAddShelfMutation$data;
  variables: BookPageAddShelfMutation$variables;
};

const node: ConcreteRequest = (function () {
  var v0 = [
      {
        defaultValue: null,
        kind: "LocalArgument",
        name: "input",
      },
    ],
    v1 = [
      {
        kind: "Variable",
        name: "input",
        variableName: "input",
      },
    ],
    v2 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "__typename",
      storageKey: null,
    },
    v3 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "id",
      storageKey: null,
    },
    v4 = {
      alias: null,
      args: null,
      concreteType: "Shelf",
      kind: "LinkedField",
      name: "shelf",
      plural: false,
      selections: [
        v3 /*:: as any*/,
        {
          alias: null,
          args: null,
          kind: "ScalarField",
          name: "itemCount",
          storageKey: null,
        },
        {
          alias: null,
          args: null,
          kind: "ScalarField",
          name: "updatedAt",
          storageKey: null,
        },
      ],
      storageKey: null,
    };
  return {
    fragment: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Fragment",
      metadata: null,
      name: "BookPageAddShelfMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "addShelfItem",
          plural: false,
          selections: [
            v2 /*:: as any*/,
            {
              kind: "InlineFragment",
              selections: [
                v4 /*:: as any*/,
                {
                  alias: null,
                  args: null,
                  concreteType: "ManifestationEdge",
                  kind: "LinkedField",
                  name: "edge",
                  plural: false,
                  selections: [
                    {
                      alias: null,
                      args: null,
                      concreteType: "Manifestation",
                      kind: "LinkedField",
                      name: "node",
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
                  ],
                  storageKey: null,
                },
              ],
              type: "ShelfItemAdded",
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
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Operation",
      name: "BookPageAddShelfMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "addShelfItem",
          plural: false,
          selections: [
            v2 /*:: as any*/,
            {
              kind: "InlineFragment",
              selections: [
                v4 /*:: as any*/,
                {
                  alias: null,
                  args: null,
                  concreteType: "ManifestationEdge",
                  kind: "LinkedField",
                  name: "edge",
                  plural: false,
                  selections: [
                    {
                      alias: null,
                      args: null,
                      concreteType: "Manifestation",
                      kind: "LinkedField",
                      name: "node",
                      plural: false,
                      selections: [
                        v3 /*:: as any*/,
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "manualShelfIds",
                          storageKey: null,
                        },
                      ],
                      storageKey: null,
                    },
                  ],
                  storageKey: null,
                },
              ],
              type: "ShelfItemAdded",
              abstractKey: null,
            },
          ],
          storageKey: null,
        },
      ],
    },
    params: {
      id: "860531a18337b8d97f3ebdf0863fd8cf6b77429f95b93d54be6372e3b5c8e1e0",
      metadata: {},
      name: "BookPageAddShelfMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "448a7031df86cfb6a92e4d5758b921b0";

export default node;
