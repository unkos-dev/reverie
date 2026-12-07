/**
 * @generated SignedSource<<fafb1d3b4d2a6052ff9b49f1e790ef16>>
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
export type MetadataMatrix_manifestation$data = {
  readonly coverUrl: string;
  readonly currentMetadataVersions: ReadonlyArray<{
    readonly fieldName: string;
    readonly versionId: string | null | undefined;
  }>;
  readonly id: string;
  readonly isbn10: string | null | undefined;
  readonly isbn13: string | null | undefined;
  readonly lockedFields: ReadonlyArray<string>;
  readonly matrixIdentifiers: {
    readonly edges: ReadonlyArray<{
      readonly node: {
        readonly level: IdentifierLevel;
        readonly scheme: string;
        readonly value: string;
      };
    }>;
  };
  readonly matrixTags: {
    readonly edges: ReadonlyArray<{
      readonly node: {
        readonly name: string;
      };
    }>;
  };
  readonly metadata: {
    readonly etag: string;
  };
  readonly metadataSources: ReadonlyArray<{
    readonly confidenceScore: number;
    readonly matchType: string;
    readonly name: string;
    readonly sourceKey: string;
    readonly values: ReadonlyArray<{
      readonly comparison: MetadataComparison;
      readonly version: {
        readonly fieldName: string;
        readonly id: string;
        readonly newValue:
          | {
              readonly __typename: "MetadataProposalContributors";
              readonly contributors: ReadonlyArray<{
                readonly name: string;
              }>;
            }
          | {
              readonly __typename: "MetadataProposalInteger";
              readonly integer: number;
            }
          | {
              readonly __typename: "MetadataProposalSeries";
              readonly name: string;
              readonly position: number | null | undefined;
            }
          | {
              readonly __typename: "MetadataProposalStringList";
              readonly strings: ReadonlyArray<string>;
            }
          | {
              readonly __typename: "MetadataProposalText";
              readonly text: string;
            }
          | {
              // This will never be '%other', but we need some
              // value in case none of the concrete values match.
              readonly __typename: "%other";
            };
        readonly status: MetadataVersionStatus;
      };
    }>;
  }>;
  readonly pages: number | null | undefined;
  readonly publicationDate: string | null | undefined;
  readonly publisher: string | null | undefined;
  readonly work:
    | {
        readonly description: string | null | undefined;
        readonly id: string;
        readonly language: string | null | undefined;
        readonly matrixAuthors: {
          readonly edges: ReadonlyArray<{
            readonly node: {
              readonly name: string;
            };
          }>;
        };
        readonly matrixWorkIdentifiers: {
          readonly edges: ReadonlyArray<{
            readonly node: {
              readonly level: IdentifierLevel;
              readonly scheme: string;
              readonly value: string;
            };
          }>;
        };
        readonly selectedSeries:
          | {
              readonly node: {
                readonly name: string;
              };
              readonly position: number | null | undefined;
            }
          | null
          | undefined;
        readonly subtitle: string | null | undefined;
        readonly title: string;
      }
    | null
    | undefined;
  readonly " $fragmentType": "MetadataMatrix_manifestation";
};
export type MetadataMatrix_manifestation$key = {
  readonly " $data"?: MetadataMatrix_manifestation$data;
  readonly " $fragmentSpreads": FragmentRefs<"MetadataMatrix_manifestation">;
};

const node: ReaderFragment = (function () {
  var v0 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "id",
      storageKey: null,
    },
    v1 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "position",
      storageKey: null,
    },
    v2 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "name",
      storageKey: null,
    },
    v3 = [v2 /*:: as any*/],
    v4 = [
      {
        kind: "Literal",
        name: "first",
        value: 20,
      },
    ],
    v5 = [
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
              {
                alias: null,
                args: null,
                kind: "ScalarField",
                name: "value",
                storageKey: null,
              },
            ],
            storageKey: null,
          },
        ],
        storageKey: null,
      },
    ],
    v6 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "fieldName",
      storageKey: null,
    };
  return {
    argumentDefinitions: [],
    kind: "Fragment",
    metadata: {
      throwOnFieldError: true,
    },
    name: "MetadataMatrix_manifestation",
    selections: [
      v0 /*:: as any*/,
      {
        alias: null,
        args: null,
        kind: "ScalarField",
        name: "coverUrl",
        storageKey: null,
      },
      {
        alias: null,
        args: null,
        kind: "ScalarField",
        name: "lockedFields",
        storageKey: null,
      },
      {
        alias: null,
        args: null,
        kind: "ScalarField",
        name: "publisher",
        storageKey: null,
      },
      {
        alias: null,
        args: null,
        kind: "ScalarField",
        name: "publicationDate",
        storageKey: null,
      },
      {
        alias: null,
        args: null,
        kind: "ScalarField",
        name: "pages",
        storageKey: null,
      },
      {
        alias: null,
        args: null,
        kind: "ScalarField",
        name: "isbn13",
        storageKey: null,
      },
      {
        alias: null,
        args: null,
        kind: "ScalarField",
        name: "isbn10",
        storageKey: null,
      },
      {
        alias: null,
        args: null,
        concreteType: "Work",
        kind: "LinkedField",
        name: "work",
        plural: false,
        selections: [
          v0 /*:: as any*/,
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "title",
            storageKey: null,
          },
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "subtitle",
            storageKey: null,
          },
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "description",
            storageKey: null,
          },
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "language",
            storageKey: null,
          },
          {
            alias: null,
            args: null,
            concreteType: "SelectedSeries",
            kind: "LinkedField",
            name: "selectedSeries",
            plural: false,
            selections: [
              v1 /*:: as any*/,
              {
                alias: null,
                args: null,
                concreteType: "Series",
                kind: "LinkedField",
                name: "node",
                plural: false,
                selections: v3 /*:: as any*/,
                storageKey: null,
              },
            ],
            storageKey: null,
          },
          {
            alias: "matrixAuthors",
            args: v4 /*:: as any*/,
            concreteType: "AuthorConnection",
            kind: "LinkedField",
            name: "authors",
            plural: false,
            selections: [
              {
                alias: null,
                args: null,
                concreteType: "AuthorEdge",
                kind: "LinkedField",
                name: "edges",
                plural: true,
                selections: [
                  {
                    alias: null,
                    args: null,
                    concreteType: "Author",
                    kind: "LinkedField",
                    name: "node",
                    plural: false,
                    selections: v3 /*:: as any*/,
                    storageKey: null,
                  },
                ],
                storageKey: null,
              },
            ],
            storageKey: "authors(first:20)",
          },
          {
            alias: "matrixWorkIdentifiers",
            args: v4 /*:: as any*/,
            concreteType: "ExternalIdentifierConnection",
            kind: "LinkedField",
            name: "identifiers",
            plural: false,
            selections: v5 /*:: as any*/,
            storageKey: "identifiers(first:20)",
          },
        ],
        storageKey: null,
      },
      {
        alias: "matrixTags",
        args: [
          {
            kind: "Literal",
            name: "first",
            value: 50,
          },
        ],
        concreteType: "TagConnection",
        kind: "LinkedField",
        name: "tags",
        plural: false,
        selections: [
          {
            alias: null,
            args: null,
            concreteType: "TagEdge",
            kind: "LinkedField",
            name: "edges",
            plural: true,
            selections: [
              {
                alias: null,
                args: null,
                concreteType: "Tag",
                kind: "LinkedField",
                name: "node",
                plural: false,
                selections: v3 /*:: as any*/,
                storageKey: null,
              },
            ],
            storageKey: null,
          },
        ],
        storageKey: "tags(first:50)",
      },
      {
        alias: "matrixIdentifiers",
        args: v4 /*:: as any*/,
        concreteType: "ExternalIdentifierConnection",
        kind: "LinkedField",
        name: "identifiers",
        plural: false,
        selections: v5 /*:: as any*/,
        storageKey: "identifiers(first:20)",
      },
      {
        alias: null,
        args: null,
        concreteType: "MetadataFieldVersion",
        kind: "LinkedField",
        name: "currentMetadataVersions",
        plural: true,
        selections: [
          v6 /*:: as any*/,
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "versionId",
            storageKey: null,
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
            kind: "ScalarField",
            name: "sourceKey",
            storageKey: null,
          },
          v2 /*:: as any*/,
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "matchType",
            storageKey: null,
          },
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "confidenceScore",
            storageKey: null,
          },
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
                  v0 /*:: as any*/,
                  v6 /*:: as any*/,
                  {
                    alias: null,
                    args: null,
                    kind: "ScalarField",
                    name: "status",
                    storageKey: null,
                  },
                  {
                    alias: null,
                    args: null,
                    concreteType: null,
                    kind: "LinkedField",
                    name: "newValue",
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
                            kind: "ScalarField",
                            name: "text",
                            storageKey: null,
                          },
                        ],
                        type: "MetadataProposalText",
                        abstractKey: null,
                      },
                      {
                        kind: "InlineFragment",
                        selections: [
                          {
                            alias: null,
                            args: null,
                            kind: "ScalarField",
                            name: "integer",
                            storageKey: null,
                          },
                        ],
                        type: "MetadataProposalInteger",
                        abstractKey: null,
                      },
                      {
                        kind: "InlineFragment",
                        selections: [
                          {
                            alias: null,
                            args: null,
                            kind: "ScalarField",
                            name: "strings",
                            storageKey: null,
                          },
                        ],
                        type: "MetadataProposalStringList",
                        abstractKey: null,
                      },
                      {
                        kind: "InlineFragment",
                        selections: [v2 /*:: as any*/, v1 /*:: as any*/],
                        type: "MetadataProposalSeries",
                        abstractKey: null,
                      },
                      {
                        kind: "InlineFragment",
                        selections: [
                          {
                            alias: null,
                            args: null,
                            concreteType: "MetadataProposalContributor",
                            kind: "LinkedField",
                            name: "contributors",
                            plural: true,
                            selections: v3 /*:: as any*/,
                            storageKey: null,
                          },
                        ],
                        type: "MetadataProposalContributors",
                        abstractKey: null,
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
        storageKey: null,
      },
      {
        alias: null,
        args: null,
        concreteType: "MetadataRevision",
        kind: "LinkedField",
        name: "metadata",
        plural: false,
        selections: [
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "etag",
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

(node as any).hash = "798b13def44324c7e737a2dd2c1ed490";

export default node;
