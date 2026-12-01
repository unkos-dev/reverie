/**
 * @generated SignedSource<<e49da09331c244bff4d74541997e2958>>
 * @relayHash 99bb0a63492d09dfda434814f211ec35
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 22b7e8a5e2609ecf1434c86ccf6dff380f344d530b28681d8855b7a49a9bce6f

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type RemoveShelfItemInput = {
  manifestationId: string;
  shelfId: string;
};
export type BookPageRemoveShelfMutation$variables = {
  input: RemoveShelfItemInput;
};
export type BookPageRemoveShelfMutation$data = {
  readonly removeShelfItem:
    | {
        readonly __typename: "ShelfItemRemoved";
        readonly manifestation:
          | {
              readonly " $fragmentSpreads": FragmentRefs<"BookPage_membership">;
            }
          | null
          | undefined;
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
      name: "BookPageRemoveShelfMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "removeShelfItem",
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
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Operation",
      name: "BookPageRemoveShelfMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "removeShelfItem",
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
                  concreteType: "Manifestation",
                  kind: "LinkedField",
                  name: "manifestation",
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
              type: "ShelfItemRemoved",
              abstractKey: null,
            },
          ],
          storageKey: null,
        },
      ],
    },
    params: {
      id: "22b7e8a5e2609ecf1434c86ccf6dff380f344d530b28681d8855b7a49a9bce6f",
      metadata: {},
      name: "BookPageRemoveShelfMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "59233054d39f229b6b4fbab57fb78bea";

export default node;
