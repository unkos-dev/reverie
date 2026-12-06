/**
 * @generated SignedSource<<d83209149307767ce447b895cb33ed99>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type IdentifierLevel = "MANIFESTATION" | "WORK" | "%future added value";
export type MetadataComparison = "DIFFERENT" | "LESS_PRECISE" | "SAME" | "%future added value";
export type MetadataVersionStatus = "PENDING" | "REJECTED" | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type VersionsTab_counts$data = {
  readonly countIdentifiers: {
    readonly edges: ReadonlyArray<{
      readonly node: {
        readonly level: IdentifierLevel;
        readonly scheme: string;
      };
    }>;
  };
  readonly metadataSources: ReadonlyArray<{
    readonly values: ReadonlyArray<{
      readonly comparison: MetadataComparison;
      readonly version: {
        readonly fieldName: string;
        readonly status: MetadataVersionStatus;
      };
    }>;
  }>;
  readonly work:
    | {
        readonly countWorkIdentifiers: {
          readonly edges: ReadonlyArray<{
            readonly node: {
              readonly level: IdentifierLevel;
              readonly scheme: string;
            };
          }>;
        };
      }
    | null
    | undefined;
  readonly " $fragmentType": "VersionsTab_counts";
};
export type VersionsTab_counts$key = {
  readonly " $data"?: VersionsTab_counts$data;
  readonly " $fragmentSpreads": FragmentRefs<"VersionsTab_counts">;
};

const node: ReaderFragment = (function () {
  var v0 = [
      {
        kind: "Literal",
        name: "first",
        value: 20,
      },
    ],
    v1 = [
      {
        alias: null,
        args: null,
        concreteType: "ExternalIdentifierEdge",
        kind: "LinkedField",
        name: "edges",
        plural: true,
        selections: [
          {
            alias: null,
            args: null,
            concreteType: "ExternalIdentifier",
            kind: "LinkedField",
            name: "node",
            plural: false,
            selections: [
              {
                alias: null,
                args: null,
                kind: "ScalarField",
                name: "level",
                storageKey: null,
              },
              {
                alias: null,
                args: null,
                kind: "ScalarField",
                name: "scheme",
                storageKey: null,
              },
            ],
            storageKey: null,
          },
        ],
        storageKey: null,
      },
    ];
  return {
    argumentDefinitions: [],
    kind: "Fragment",
    metadata: {
      throwOnFieldError: true,
    },
    name: "VersionsTab_counts",
    selections: [
      {
        alias: "countIdentifiers",
        args: v0 /*:: as any*/,
        concreteType: "ExternalIdentifierConnection",
        kind: "LinkedField",
        name: "identifiers",
        plural: false,
        selections: v1 /*:: as any*/,
        storageKey: "identifiers(first:20)",
      },
      {
        alias: null,
        args: null,
        concreteType: "Work",
        kind: "LinkedField",
        name: "work",
        plural: false,
        selections: [
          {
            alias: "countWorkIdentifiers",
            args: v0 /*:: as any*/,
            concreteType: "ExternalIdentifierConnection",
            kind: "LinkedField",
            name: "identifiers",
            plural: false,
            selections: v1 /*:: as any*/,
            storageKey: "identifiers(first:20)",
          },
        ],
        storageKey: null,
      },
      {
        alias: null,
        args: null,
        concreteType: "MetadataSource",
        kind: "LinkedField",
        name: "metadataSources",
        plural: true,
        selections: [
          {
            alias: null,
            args: null,
            concreteType: "MetadataSourceValue",
            kind: "LinkedField",
            name: "values",
            plural: true,
            selections: [
              {
                alias: null,
                args: null,
                kind: "ScalarField",
                name: "comparison",
                storageKey: null,
              },
              {
                alias: null,
                args: null,
                concreteType: "MetadataVersion",
                kind: "LinkedField",
                name: "version",
                plural: false,
                selections: [
                  {
                    alias: null,
                    args: null,
                    kind: "ScalarField",
                    name: "fieldName",
                    storageKey: null,
                  },
                  {
                    alias: null,
                    args: null,
                    kind: "ScalarField",
                    name: "status",
                    storageKey: null,
                  },
                ],
                storageKey: null,
              },
            ],
            storageKey: null,
          },
        ],
        storageKey: null,
      },
    ],
    type: "Manifestation",
    abstractKey: null,
  };
})();

(node as any).hash = "282645a7e7c3f4b16483b750bfd11614";

export default node;
