/**
 * @generated SignedSource<<76b365b2c6d1079e6b0fcb45c1d4085e>>
 * @relayHash af8126d557f268351040fbde8195f4e1
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID dd94a4200a8f05cb3f5f170c1004f9edc7ac14597bfd4cd4d804e26ef2037642

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type UpdateMetadataReviewPreferencesInput = {
  highlightChanges: boolean;
};
export type VersionsTabHighlightPreferencesMutation$variables = {
  input: UpdateMetadataReviewPreferencesInput;
};
export type VersionsTabHighlightPreferencesMutation$data = {
  readonly updateMetadataReviewPreferences:
    | {
        readonly __typename: "MetadataReviewPreferencesUpdated";
        readonly viewer: {
          readonly " $fragmentSpreads": FragmentRefs<"VersionsTab_viewer">;
        };
      }
    | {
        // This will never be '%other', but we need some
        // value in case none of the concrete values match.
        readonly __typename: "%other";
      };
};
export type VersionsTabHighlightPreferencesMutation = {
  response: VersionsTabHighlightPreferencesMutation$data;
  variables: VersionsTabHighlightPreferencesMutation$variables;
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
      name: "VersionsTabHighlightPreferencesMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "updateMetadataReviewPreferences",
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
                      name: "VersionsTab_viewer",
                    },
                  ],
                  storageKey: null,
                },
              ],
              type: "MetadataReviewPreferencesUpdated",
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
      name: "VersionsTabHighlightPreferencesMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "updateMetadataReviewPreferences",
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
                      concreteType: "MetadataReviewPreferences",
                      kind: "LinkedField",
                      name: "metadataReviewPreferences",
                      plural: false,
                      selections: [
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "highlightChanges",
                          storageKey: null,
                        },
                      ],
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
              type: "MetadataReviewPreferencesUpdated",
              abstractKey: null,
            },
          ],
          storageKey: null,
        },
      ],
    },
    params: {
      id: "dd94a4200a8f05cb3f5f170c1004f9edc7ac14597bfd4cd4d804e26ef2037642",
      metadata: {},
      name: "VersionsTabHighlightPreferencesMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "7c3d0dbc95cc81c886fe888981be9874";

export default node;
