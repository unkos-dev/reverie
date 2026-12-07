/**
 * @generated SignedSource<<f3ed6a8eddaa82a7463d8e087c9a9283>>
 * @relayHash 0187df0cad1767a80f207d2fd4f116c8
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 04abed49e0107456c33aafc9d7bca63996d14c52c16c70ae863defd37f58156d

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type VersionsTabQuery$variables = {
  id: string;
};
export type VersionsTabQuery$data = {
  readonly manifestation:
    | {
        readonly work:
          | {
              readonly " $fragmentSpreads": FragmentRefs<"VersionsTab_editions">;
            }
          | null
          | undefined;
        readonly " $fragmentSpreads": FragmentRefs<
          | "MetadataMatrix_manifestation"
          | "VersionsTab_book"
          | "VersionsTab_counts"
          | "VersionsTab_fileRecord"
        >;
      }
    | null
    | undefined;
  readonly viewer: {
    readonly " $fragmentSpreads": FragmentRefs<"VersionsTab_viewer">;
  };
};
export type VersionsTabQuery = {
  response: VersionsTabQuery$data;
  variables: VersionsTabQuery$variables;
};

const node: ConcreteRequest = (function () {
  var v0 = [
      {
        defaultValue: null,
        kind: "LocalArgument",
        name: "id",
      },
    ],
    v1 = [
      {
        kind: "Variable",
        name: "id",
        variableName: "id",
      },
    ],
    v2 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "id",
      storageKey: null,
    },
    v3 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "fileFormat",
      storageKey: null,
    },
    v4 = [
      {
        kind: "Literal",
        name: "first",
        value: 20,
      },
    ],
    v5 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "level",
      storageKey: null,
    },
    v6 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "scheme",
      storageKey: null,
    },
    v7 = [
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
            selections: [v5 /*:: as any*/, v6 /*:: as any*/],
            storageKey: null,
          },
        ],
        storageKey: null,
      },
    ],
    v8 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "position",
      storageKey: null,
    },
    v9 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "name",
      storageKey: null,
    },
    v10 = [v9 /*:: as any*/, v2 /*:: as any*/],
    v11 = [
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
              v5 /*:: as any*/,
              v6 /*:: as any*/,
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
    v12 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "publisher",
      storageKey: null,
    },
    v13 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "publicationDate",
      storageKey: null,
    },
    v14 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "isbn13",
      storageKey: null,
    },
    v15 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "sizeBytes",
      storageKey: null,
    },
    v16 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "__typename",
      storageKey: null,
    },
    v17 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "fieldName",
      storageKey: null,
    };
  return {
    fragment: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Fragment",
      metadata: {
        throwOnFieldError: true,
      },
      name: "VersionsTabQuery",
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
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: "Manifestation",
          kind: "LinkedField",
          name: "manifestation",
          plural: false,
          selections: [
            {
              args: null,
              kind: "FragmentSpread",
              name: "VersionsTab_book",
            },
            {
              args: null,
              kind: "FragmentSpread",
              name: "VersionsTab_fileRecord",
            },
            {
              args: null,
              kind: "FragmentSpread",
              name: "VersionsTab_counts",
            },
            {
              args: null,
              kind: "FragmentSpread",
              name: "MetadataMatrix_manifestation",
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
                  args: null,
                  kind: "FragmentSpread",
                  name: "VersionsTab_editions",
                },
              ],
              storageKey: null,
            },
          ],
          storageKey: null,
        },
      ],
      type: "Query",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Operation",
      name: "VersionsTabQuery",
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
            v2 /*:: as any*/,
          ],
          storageKey: null,
        },
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: "Manifestation",
          kind: "LinkedField",
          name: "manifestation",
          plural: false,
          selections: [
            v2 /*:: as any*/,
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
              name: "isbnMismatch",
              storageKey: null,
            },
            v3 /*:: as any*/,
            {
              alias: null,
              args: null,
              kind: "ScalarField",
              name: "ingestionStatus",
              storageKey: null,
            },
            {
              alias: null,
              args: null,
              kind: "ScalarField",
              name: "validationStatus",
              storageKey: null,
            },
            {
              alias: null,
              args: null,
              kind: "ScalarField",
              name: "enrichmentStatus",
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
                {
                  alias: null,
                  args: null,
                  kind: "ScalarField",
                  name: "title",
                  storageKey: null,
                },
                v2 /*:: as any*/,
                {
                  alias: "countWorkIdentifiers",
                  args: v4 /*:: as any*/,
                  concreteType: "ExternalIdentifierConnection",
                  kind: "LinkedField",
                  name: "identifiers",
                  plural: false,
                  selections: v7 /*:: as any*/,
                  storageKey: "identifiers(first:20)",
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
                    v8 /*:: as any*/,
                    {
                      alias: null,
                      args: null,
                      concreteType: "Series",
                      kind: "LinkedField",
                      name: "node",
                      plural: false,
                      selections: v10 /*:: as any*/,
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
                          selections: v10 /*:: as any*/,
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
                  selections: v11 /*:: as any*/,
                  storageKey: "identifiers(first:20)",
                },
                {
                  alias: null,
                  args: v4 /*:: as any*/,
                  concreteType: "ManifestationConnection",
                  kind: "LinkedField",
                  name: "manifestations",
                  plural: false,
                  selections: [
                    {
                      alias: null,
                      args: null,
                      concreteType: "ManifestationEdge",
                      kind: "LinkedField",
                      name: "edges",
                      plural: true,
                      selections: [
                        {
                          alias: null,
                          args: null,
                          concreteType: "Manifestation",
                          kind: "LinkedField",
                          name: "node",
                          plural: false,
                          selections: [
                            v2 /*:: as any*/,
                            v3 /*:: as any*/,
                            v12 /*:: as any*/,
                            v13 /*:: as any*/,
                            v14 /*:: as any*/,
                            {
                              alias: null,
                              args: null,
                              concreteType: "ManifestationFileRecord",
                              kind: "LinkedField",
                              name: "fileRecord",
                              plural: false,
                              selections: [v15 /*:: as any*/],
                              storageKey: null,
                            },
                            v16 /*:: as any*/,
                          ],
                          storageKey: null,
                        },
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "cursor",
                          storageKey: null,
                        },
                      ],
                      storageKey: null,
                    },
                    {
                      alias: null,
                      args: null,
                      concreteType: "PageInfo",
                      kind: "LinkedField",
                      name: "pageInfo",
                      plural: false,
                      selections: [
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "endCursor",
                          storageKey: null,
                        },
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "hasNextPage",
                          storageKey: null,
                        },
                      ],
                      storageKey: null,
                    },
                  ],
                  storageKey: "manifestations(first:20)",
                },
                {
                  alias: null,
                  args: v4 /*:: as any*/,
                  filters: null,
                  handle: "connection",
                  key: "VersionsTab_manifestations",
                  kind: "LinkedHandle",
                  name: "manifestations",
                },
              ],
              storageKey: null,
            },
            {
              alias: null,
              args: null,
              concreteType: "ManifestationFileRecord",
              kind: "LinkedField",
              name: "fileRecord",
              plural: false,
              selections: [
                v15 /*:: as any*/,
                {
                  alias: null,
                  args: null,
                  kind: "ScalarField",
                  name: "managedPath",
                  storageKey: null,
                },
              ],
              storageKey: null,
            },
            {
              alias: "countIdentifiers",
              args: v4 /*:: as any*/,
              concreteType: "ExternalIdentifierConnection",
              kind: "LinkedField",
              name: "identifiers",
              plural: false,
              selections: v7 /*:: as any*/,
              storageKey: "identifiers(first:20)",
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
                        v17 /*:: as any*/,
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "status",
                          storageKey: null,
                        },
                        v2 /*:: as any*/,
                        {
                          alias: null,
                          args: null,
                          concreteType: null,
                          kind: "LinkedField",
                          name: "newValue",
                          plural: false,
                          selections: [
                            v16 /*:: as any*/,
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
                              selections: [v9 /*:: as any*/, v8 /*:: as any*/],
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
                                  selections: [v9 /*:: as any*/],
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
                {
                  alias: null,
                  args: null,
                  kind: "ScalarField",
                  name: "sourceKey",
                  storageKey: null,
                },
                v9 /*:: as any*/,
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
              ],
              storageKey: null,
            },
            v12 /*:: as any*/,
            v13 /*:: as any*/,
            {
              alias: null,
              args: null,
              kind: "ScalarField",
              name: "pages",
              storageKey: null,
            },
            v14 /*:: as any*/,
            {
              alias: null,
              args: null,
              kind: "ScalarField",
              name: "isbn10",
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
                      selections: v10 /*:: as any*/,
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
              selections: v11 /*:: as any*/,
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
                v17 /*:: as any*/,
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
                v2 /*:: as any*/,
              ],
              storageKey: null,
            },
          ],
          storageKey: null,
        },
      ],
    },
    params: {
      id: "04abed49e0107456c33aafc9d7bca63996d14c52c16c70ae863defd37f58156d",
      metadata: {},
      name: "VersionsTabQuery",
      operationKind: "query",
      text: null,
    },
  };
})();

(node as any).hash = "7826a556175a3c02ccb0d595172a87d8";

export default node;
