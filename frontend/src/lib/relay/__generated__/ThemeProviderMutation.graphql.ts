/**
 * @generated SignedSource<<7a99f9221927e63e55b44daf30482564>>
 * @relayHash d3cdab9720e2d8b1ef67134f70e50257
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 60b914611812c50eb3e50f6f63749716ad9058e8a410caabf7313213f0ff8598

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type ThemePreference = "DARK" | "LIGHT" | "SYSTEM" | "%future added value";
export type UpdateThemePreferenceInput = {
  themePreference: ThemePreference;
};
export type ThemeProviderMutation$variables = {
  input: UpdateThemePreferenceInput;
};
export type ThemeProviderMutation$data = {
  readonly updateThemePreference:
    | {
        readonly __typename: "ThemePreferenceUpdated";
        readonly viewer: {
          readonly " $fragmentSpreads": FragmentRefs<"ThemeSync_viewer">;
        };
      }
    | {
        // This will never be '%other', but we need some
        // value in case none of the concrete values match.
        readonly __typename: "%other";
      };
};
export type ThemeProviderMutation = {
  response: ThemeProviderMutation$data;
  variables: ThemeProviderMutation$variables;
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
    };
  return {
    fragment: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Fragment",
      metadata: null,
      name: "ThemeProviderMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "updateThemePreference",
          plural: false,
          selections: [
            v2 /*:: as any*/,
            {
              kind: "InlineFragment",
              selections: [
                {
                  alias: null,
                  args: null,
                  concreteType: "Viewer",
                  kind: "LinkedField",
                  name: "viewer",
                  plural: false,
                  selections: [
                    {
                      args: null,
                      kind: "FragmentSpread",
                      name: "ThemeSync_viewer",
                    },
                  ],
                  storageKey: null,
                },
              ],
              type: "ThemePreferenceUpdated",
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
      name: "ThemeProviderMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "updateThemePreference",
          plural: false,
          selections: [
            v2 /*:: as any*/,
            {
              kind: "InlineFragment",
              selections: [
                {
                  alias: null,
                  args: null,
                  concreteType: "Viewer",
                  kind: "LinkedField",
                  name: "viewer",
                  plural: false,
                  selections: [
                    {
                      alias: null,
                      args: null,
                      kind: "ScalarField",
                      name: "themePreference",
                      storageKey: null,
                    },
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
              type: "ThemePreferenceUpdated",
              abstractKey: null,
            },
          ],
          storageKey: null,
        },
      ],
    },
    params: {
      id: "60b914611812c50eb3e50f6f63749716ad9058e8a410caabf7313213f0ff8598",
      metadata: {},
      name: "ThemeProviderMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "37f2a8ef67d31e42fa02dc8f25fb11f2";

export default node;
