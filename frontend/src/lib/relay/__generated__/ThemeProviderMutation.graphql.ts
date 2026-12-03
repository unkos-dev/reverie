/**
 * @generated SignedSource<<5f5815f410d5b07855a437e71405d2ef>>
 * @relayHash 0dfe3688b1039748bf22adafdb09f8ff
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID fbf39f2f6b6218af425988754a40690aec308a15d3b3273e070db6499c026b28

import { ConcreteRequest } from "relay-runtime";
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
          readonly id: string;
          readonly themePreference: ThemePreference;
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
        alias: null,
        args: [
          {
            kind: "Variable",
            name: "input",
            variableName: "input",
          },
        ],
        concreteType: null,
        kind: "LinkedField",
        name: "updateThemePreference",
        plural: false,
        selections: [
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "__typename",
            storageKey: null,
          },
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
                    name: "id",
                    storageKey: null,
                  },
                  {
                    alias: null,
                    args: null,
                    kind: "ScalarField",
                    name: "themePreference",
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
    ];
  return {
    fragment: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Fragment",
      metadata: null,
      name: "ThemeProviderMutation",
      selections: v1 /*:: as any*/,
      type: "Mutation",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Operation",
      name: "ThemeProviderMutation",
      selections: v1 /*:: as any*/,
    },
    params: {
      id: "fbf39f2f6b6218af425988754a40690aec308a15d3b3273e070db6499c026b28",
      metadata: {},
      name: "ThemeProviderMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "64ee56016fcb01e44e5b450bd0d3222b";

export default node;
