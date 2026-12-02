/**
 * @generated SignedSource<<cf6d1762b55e3df92f0841fd59a335ff>>
 * @relayHash 0cfdb6291ebb08998c2f4acb63c3bc66
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID befc451bef1633878e08c8cb250de5cb64b755381daa43e84fa482e5c2169768

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type AddShelfItemInput = {
  manifestationId: string;
  shelfId: string;
};
export type BookPageAddShelfMutation$variables = {
  connections: ReadonlyArray<string>;
  input: AddShelfItemInput;
};
export type BookPageAddShelfMutation$data = {
  readonly addShelfItem:
    | {
        readonly __typename: "ShelfItemAdded";
        readonly shelf: {
          readonly " $fragmentSpreads": FragmentRefs<"ShelvesListPage_shelf">;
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
    };
  return {
    fragment: {
      argumentDefinitions: [v0 /*:: as any*/, v1 /*:: as any*/],
      kind: "Fragment",
      metadata: null,
      name: "BookPageAddShelfMutation",
      selections: [
        {
          alias: null,
          args: v2 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "addShelfItem",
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
                    {
                      args: null,
                      kind: "FragmentSpread",
                      name: "ShelvesListPage_shelf",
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
      argumentDefinitions: [v1 /*:: as any*/, v0 /*:: as any*/],
      kind: "Operation",
      name: "BookPageAddShelfMutation",
      selections: [
        {
          alias: null,
          args: v2 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "addShelfItem",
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
                {
                  alias: null,
                  args: null,
                  filters: null,
                  handle: "appendNode",
                  key: "",
                  kind: "LinkedHandle",
                  name: "shelf",
                  handleArgs: [
                    {
                      kind: "Variable",
                      name: "connections",
                      variableName: "connections",
                    },
                    {
                      kind: "Literal",
                      name: "edgeTypeName",
                      value: "ShelfEdge",
                    },
                  ],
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
      id: "befc451bef1633878e08c8cb250de5cb64b755381daa43e84fa482e5c2169768",
      metadata: {},
      name: "BookPageAddShelfMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "8ef0123be1ff4af2aa367d2fa6333062";

export default node;
