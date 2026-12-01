/**
 * @generated SignedSource<<e7586779391906536d9186c8a59b16a5>>
 * @relayHash b789f6971cae294148b6125afdca9445
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID de2d6c8bcb91323aef016ff7513dc2cc4203bac65f6f14e52c8289d9211b1cc9

import { ConcreteRequest } from "relay-runtime";
export type UnlockMetadataFieldInput = {
  fieldName: string;
  id: string;
};
export type VersionsTabUnlockMutation$variables = {
  input: UnlockMetadataFieldInput;
};
export type VersionsTabUnlockMutation$data = {
  readonly unlockMetadataField:
    | {
        readonly __typename: "MetadataFieldLockRemoved";
        readonly manifestation: {
          readonly id: string;
          readonly lockedFields: ReadonlyArray<string>;
        };
      }
    | {
        readonly __typename: "MetadataInvalid";
        readonly message: string;
      }
    | {
        readonly __typename: "NotFound";
        readonly message: string;
      }
    | {
        // This will never be '%other', but we need some
        // value in case none of the concrete values match.
        readonly __typename: "%other";
      };
};
export type VersionsTabUnlockMutation = {
  response: VersionsTabUnlockMutation$data;
  variables: VersionsTabUnlockMutation$variables;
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
        args: null,
        kind: "ScalarField",
        name: "message",
        storageKey: null,
      },
    ],
    v2 = [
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
        name: "unlockMetadataField",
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
                concreteType: "Manifestation",
                kind: "LinkedField",
                name: "manifestation",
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
                    name: "lockedFields",
                    storageKey: null,
                  },
                ],
                storageKey: null,
              },
            ],
            type: "MetadataFieldLockRemoved",
            abstractKey: null,
          },
          {
            kind: "InlineFragment",
            selections: v1 /*:: as any*/,
            type: "MetadataInvalid",
            abstractKey: null,
          },
          {
            kind: "InlineFragment",
            selections: v1 /*:: as any*/,
            type: "NotFound",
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
      name: "VersionsTabUnlockMutation",
      selections: v2 /*:: as any*/,
      type: "Mutation",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Operation",
      name: "VersionsTabUnlockMutation",
      selections: v2 /*:: as any*/,
    },
    params: {
      id: "de2d6c8bcb91323aef016ff7513dc2cc4203bac65f6f14e52c8289d9211b1cc9",
      metadata: {},
      name: "VersionsTabUnlockMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "56fb51255eedcc0df2c67c9f4a396ad9";

export default node;
