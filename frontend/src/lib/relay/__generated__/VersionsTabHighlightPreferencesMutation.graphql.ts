/**
 * @generated SignedSource<<5d9192a7c666841d5408f646cfbb7498>>
 * @relayHash a034ba76eb092ba9bc34d7873a4d57ac
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 550fb3faf7eeb6e099237818c73e5f95ff39e3b8853da74a7716b5d271d05999

import { ConcreteRequest } from "relay-runtime";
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
          readonly id: string;
          readonly metadataReviewPreferences: {
            readonly highlightChanges: boolean;
          };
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
        name: "updateMetadataReviewPreferences",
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
    ];
  return {
    fragment: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Fragment",
      metadata: null,
      name: "VersionsTabHighlightPreferencesMutation",
      selections: v1 /*:: as any*/,
      type: "Mutation",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Operation",
      name: "VersionsTabHighlightPreferencesMutation",
      selections: v1 /*:: as any*/,
    },
    params: {
      id: "550fb3faf7eeb6e099237818c73e5f95ff39e3b8853da74a7716b5d271d05999",
      metadata: {},
      name: "VersionsTabHighlightPreferencesMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "c8d1e8eb33fec9d8b76165d5fe6646e9";

export default node;
