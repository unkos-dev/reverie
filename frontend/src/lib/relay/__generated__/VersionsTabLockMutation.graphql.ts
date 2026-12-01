/**
 * @generated SignedSource<<da4f74bc8b6ef9391cea428638deef3c>>
 * @relayHash 91916f9b8e333b895025dc38c6243c3a
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 38894c7c807286c912fe80bc5670a08a719513816c756315c96f040befea9af3

import { ConcreteRequest } from "relay-runtime";
export type LockMetadataFieldInput = {
  fieldName: string;
  id: string;
};
export type VersionsTabLockMutation$variables = {
  input: LockMetadataFieldInput;
};
export type VersionsTabLockMutation$data = {
  readonly lockMetadataField:
    | {
        readonly __typename: "MetadataFieldLockAdded";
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
export type VersionsTabLockMutation = {
  response: VersionsTabLockMutation$data;
  variables: VersionsTabLockMutation$variables;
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
        name: "lockMetadataField",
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
            type: "MetadataFieldLockAdded",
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
      name: "VersionsTabLockMutation",
      selections: v2 /*:: as any*/,
      type: "Mutation",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Operation",
      name: "VersionsTabLockMutation",
      selections: v2 /*:: as any*/,
    },
    params: {
      id: "38894c7c807286c912fe80bc5670a08a719513816c756315c96f040befea9af3",
      metadata: {},
      name: "VersionsTabLockMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "e0221582d3c7f054e64478affade203d";

export default node;
