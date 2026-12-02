/**
 * @generated SignedSource<<3af8ff6799ad0da95b876601875d4260>>
 * @relayHash 549493e0a4b36dc6766c21a65fe52eda
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 2d799a7cf823bbabecdf9609b37be4a581e46b0d6dfd9b09c28d01aabdf0c43c

import { ConcreteRequest } from "relay-runtime";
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
          readonly id: string;
          readonly itemCount: number;
          readonly name: string;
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
              selections: [v4 /*:: as any*/],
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
                v4 /*:: as any*/,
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
      id: "2d799a7cf823bbabecdf9609b37be4a581e46b0d6dfd9b09c28d01aabdf0c43c",
      metadata: {},
      name: "BookPageAddShelfMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "f217912735c9b7922f05f03ede2cc638";

export default node;
