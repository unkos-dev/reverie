/**
 * @generated SignedSource<<2a85172103d1579151a70936d1ba8d4d>>
 * @relayHash e01e11be738b53c8bbc904e78a62a21e
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 1c695823e168c0170b781bdd39b155c81254605302a17bde2aaf68a89700da7d

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type AcceptMetadataVersionsInput = {
  id: string;
  versionIds: ReadonlyArray<string>;
};
export type MetadataMatrixAcceptBatchMutation$variables = {
  input: AcceptMetadataVersionsInput;
};
export type MetadataMatrixAcceptBatchMutation$data = {
  readonly acceptMetadataVersions:
    | {
        readonly __typename: "FieldsLocked";
        readonly fields: ReadonlyArray<string>;
        readonly message: string;
      }
    | {
        readonly __typename: "MetadataInvalid";
        readonly fieldErrors: ReadonlyArray<{
          readonly field: string;
          readonly message: string;
        }>;
        readonly message: string;
      }
    | {
        readonly __typename: "MetadataVersionsAccepted";
        readonly manifestation: {
          readonly metadata: {
            readonly " $fragmentSpreads": FragmentRefs<"CurrentValueEditor_opening">;
          };
          readonly " $fragmentSpreads": FragmentRefs<
            "BookPage_book" | "LibraryTable_cell" | "MetadataMatrix_manifestation"
          >;
        };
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
export type MetadataMatrixAcceptBatchMutation = {
  response: MetadataMatrixAcceptBatchMutation$data;
  variables: MetadataMatrixAcceptBatchMutation$variables;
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
    },
    v3 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "message",
      storageKey: null,
    },
    v4 = {
      kind: "InlineFragment",
      selections: [
        v3 /*:: as any*/,
        {
          alias: null,
          args: null,
          kind: "ScalarField",
          name: "fields",
          storageKey: null,
        },
      ],
      type: "FieldsLocked",
      abstractKey: null,
    },
    v5 = {
      kind: "InlineFragment",
      selections: [
        v3 /*:: as any*/,
        {
          alias: null,
          args: null,
          concreteType: "FieldError",
          kind: "LinkedField",
          name: "fieldErrors",
          plural: true,
          selections: [
            {
              alias: null,
              args: null,
              kind: "ScalarField",
              name: "field",
              storageKey: null,
            },
            v3 /*:: as any*/,
          ],
          storageKey: null,
        },
      ],
      type: "MetadataInvalid",
      abstractKey: null,
    },
    v6 = {
      kind: "InlineFragment",
      selections: [v3 /*:: as any*/],
      type: "NotFound",
      abstractKey: null,
    },
    v7 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "id",
      storageKey: null,
    },
    v8 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "etag",
      storageKey: null,
    },
    v9 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "title",
      storageKey: null,
    },
    v10 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "subtitle",
      storageKey: null,
    },
    v11 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "description",
      storageKey: null,
    },
    v12 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "language",
      storageKey: null,
    },
    v13 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "publisher",
      storageKey: null,
    },
    v14 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "publicationDate",
      storageKey: null,
    },
    v15 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "isbn10",
      storageKey: null,
    },
    v16 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "isbn13",
      storageKey: null,
    },
    v17 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "pages",
      storageKey: null,
    },
    v18 = [
      {
        kind: "Literal",
        name: "first",
        value: 20,
      },
    ],
    v19 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "name",
      storageKey: null,
    },
    v20 = [v19 /*:: as any*/],
    v21 = [
      {
        kind: "Literal",
        name: "first",
        value: 50,
      },
    ],
    v22 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "scheme",
      storageKey: null,
    },
    v23 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "value",
      storageKey: null,
    },
    v24 = [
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
            selections: [v22 /*:: as any*/, v23 /*:: as any*/],
            storageKey: null,
          },
        ],
        storageKey: null,
      },
    ],
    v25 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "position",
      storageKey: null,
    },
    v26 = [v19 /*:: as any*/, v7 /*:: as any*/],
    v27 = [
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
            selections: v26 /*:: as any*/,
            storageKey: null,
          },
        ],
        storageKey: null,
      },
    ],
    v28 = [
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
              v22 /*:: as any*/,
              v23 /*:: as any*/,
            ],
            storageKey: null,
          },
        ],
        storageKey: null,
      },
    ],
    v29 = [v7 /*:: as any*/, v19 /*:: as any*/, v2 /*:: as any*/],
    v30 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "cursor",
      storageKey: null,
    },
    v31 = {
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
    v32 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "fieldName",
      storageKey: null,
    },
    v33 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "status",
      storageKey: null,
    };
  return {
    fragment: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Fragment",
      metadata: null,
      name: "MetadataMatrixAcceptBatchMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "acceptMetadataVersions",
          plural: false,
          selections: [
            v2 /*:: as any*/,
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
                      concreteType: "MetadataRevision",
                      kind: "LinkedField",
                      name: "metadata",
                      plural: false,
                      selections: [
                        {
                          args: null,
                          kind: "FragmentSpread",
                          name: "CurrentValueEditor_opening",
                        },
                      ],
                      storageKey: null,
                    },
                    {
                      args: null,
                      kind: "FragmentSpread",
                      name: "MetadataMatrix_manifestation",
                    },
                    {
                      args: null,
                      kind: "FragmentSpread",
                      name: "BookPage_book",
                    },
                    {
                      args: null,
                      kind: "FragmentSpread",
                      name: "LibraryTable_cell",
                    },
                  ],
                  storageKey: null,
                },
              ],
              type: "MetadataVersionsAccepted",
              abstractKey: null,
            },
            v4 /*:: as any*/,
            v5 /*:: as any*/,
            v6 /*:: as any*/,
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
      name: "MetadataMatrixAcceptBatchMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "acceptMetadataVersions",
          plural: false,
          selections: [
            v2 /*:: as any*/,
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
                      concreteType: "MetadataRevision",
                      kind: "LinkedField",
                      name: "metadata",
                      plural: false,
                      selections: [
                        v7 /*:: as any*/,
                        v8 /*:: as any*/,
                        v9 /*:: as any*/,
                        v10 /*:: as any*/,
                        v11 /*:: as any*/,
                        v12 /*:: as any*/,
                        v13 /*:: as any*/,
                        v14 /*:: as any*/,
                        v15 /*:: as any*/,
                        v16 /*:: as any*/,
                        v17 /*:: as any*/,
                        {
                          alias: null,
                          args: v18 /*:: as any*/,
                          concreteType: "RevisionContributorConnection",
                          kind: "LinkedField",
                          name: "authors",
                          plural: false,
                          selections: [
                            {
                              alias: null,
                              args: null,
                              concreteType: "RevisionContributorEdge",
                              kind: "LinkedField",
                              name: "edges",
                              plural: true,
                              selections: [
                                {
                                  alias: null,
                                  args: null,
                                  concreteType: "RevisionContributor",
                                  kind: "LinkedField",
                                  name: "node",
                                  plural: false,
                                  selections: v20 /*:: as any*/,
                                  storageKey: null,
                                },
                              ],
                              storageKey: null,
                            },
                          ],
                          storageKey: "authors(first:20)",
                        },
                        {
                          alias: null,
                          args: v21 /*:: as any*/,
                          concreteType: "RevisionTagConnection",
                          kind: "LinkedField",
                          name: "tags",
                          plural: false,
                          selections: [
                            {
                              alias: null,
                              args: null,
                              concreteType: "RevisionTagEdge",
                              kind: "LinkedField",
                              name: "edges",
                              plural: true,
                              selections: [
                                {
                                  alias: null,
                                  args: null,
                                  concreteType: "RevisionTag",
                                  kind: "LinkedField",
                                  name: "node",
                                  plural: false,
                                  selections: v20 /*:: as any*/,
                                  storageKey: null,
                                },
                              ],
                              storageKey: null,
                            },
                          ],
                          storageKey: "tags(first:50)",
                        },
                        {
                          alias: null,
                          args: v18 /*:: as any*/,
                          concreteType: "ExternalIdentifierConnection",
                          kind: "LinkedField",
                          name: "workIdentifiers",
                          plural: false,
                          selections: v24 /*:: as any*/,
                          storageKey: "workIdentifiers(first:20)",
                        },
                        {
                          alias: null,
                          args: v18 /*:: as any*/,
                          concreteType: "ExternalIdentifierConnection",
                          kind: "LinkedField",
                          name: "manifestationIdentifiers",
                          plural: false,
                          selections: v24 /*:: as any*/,
                          storageKey: "manifestationIdentifiers(first:20)",
                        },
                      ],
                      storageKey: null,
                    },
                    v7 /*:: as any*/,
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
                    v13 /*:: as any*/,
                    v14 /*:: as any*/,
                    v17 /*:: as any*/,
                    v16 /*:: as any*/,
                    v15 /*:: as any*/,
                    {
                      alias: null,
                      args: null,
                      concreteType: "Work",
                      kind: "LinkedField",
                      name: "work",
                      plural: false,
                      selections: [
                        v7 /*:: as any*/,
                        v9 /*:: as any*/,
                        v10 /*:: as any*/,
                        v11 /*:: as any*/,
                        v12 /*:: as any*/,
                        {
                          alias: null,
                          args: null,
                          concreteType: "SelectedSeries",
                          kind: "LinkedField",
                          name: "selectedSeries",
                          plural: false,
                          selections: [
                            v25 /*:: as any*/,
                            {
                              alias: null,
                              args: null,
                              concreteType: "Series",
                              kind: "LinkedField",
                              name: "node",
                              plural: false,
                              selections: v26 /*:: as any*/,
                              storageKey: null,
                            },
                          ],
                          storageKey: null,
                        },
                        {
                          alias: "matrixAuthors",
                          args: v18 /*:: as any*/,
                          concreteType: "AuthorConnection",
                          kind: "LinkedField",
                          name: "authors",
                          plural: false,
                          selections: v27 /*:: as any*/,
                          storageKey: "authors(first:20)",
                        },
                        {
                          alias: "matrixWorkIdentifiers",
                          args: v18 /*:: as any*/,
                          concreteType: "ExternalIdentifierConnection",
                          kind: "LinkedField",
                          name: "identifiers",
                          plural: false,
                          selections: v28 /*:: as any*/,
                          storageKey: "identifiers(first:20)",
                        },
                        {
                          alias: "detailAuthors",
                          args: v18 /*:: as any*/,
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
                                  selections: v29 /*:: as any*/,
                                  storageKey: null,
                                },
                                v30 /*:: as any*/,
                              ],
                              storageKey: null,
                            },
                            v31 /*:: as any*/,
                          ],
                          storageKey: "authors(first:20)",
                        },
                        {
                          alias: "detailAuthors",
                          args: v18 /*:: as any*/,
                          filters: null,
                          handle: "connection",
                          key: "BookPage_detailAuthors",
                          kind: "LinkedHandle",
                          name: "authors",
                        },
                        {
                          alias: null,
                          args: [
                            {
                              kind: "Literal",
                              name: "first",
                              value: 5,
                            },
                          ],
                          concreteType: "AuthorConnection",
                          kind: "LinkedField",
                          name: "authors",
                          plural: false,
                          selections: v27 /*:: as any*/,
                          storageKey: "authors(first:5)",
                        },
                      ],
                      storageKey: null,
                    },
                    {
                      alias: "matrixTags",
                      args: v21 /*:: as any*/,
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
                              selections: v26 /*:: as any*/,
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
                      args: v18 /*:: as any*/,
                      concreteType: "ExternalIdentifierConnection",
                      kind: "LinkedField",
                      name: "identifiers",
                      plural: false,
                      selections: v28 /*:: as any*/,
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
                        v32 /*:: as any*/,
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
                        v19 /*:: as any*/,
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
                                v7 /*:: as any*/,
                                v32 /*:: as any*/,
                                v33 /*:: as any*/,
                                {
                                  alias: null,
                                  args: null,
                                  concreteType: null,
                                  kind: "LinkedField",
                                  name: "newValue",
                                  plural: false,
                                  selections: [
                                    v2 /*:: as any*/,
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
                                      selections: [v19 /*:: as any*/, v25 /*:: as any*/],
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
                                          selections: v20 /*:: as any*/,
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
                      kind: "ScalarField",
                      name: "fileFormat",
                      storageKey: null,
                    },
                    {
                      alias: null,
                      args: v18 /*:: as any*/,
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
                              selections: v29 /*:: as any*/,
                              storageKey: null,
                            },
                            v30 /*:: as any*/,
                          ],
                          storageKey: null,
                        },
                        v31 /*:: as any*/,
                      ],
                      storageKey: "tags(first:20)",
                    },
                    {
                      alias: null,
                      args: v18 /*:: as any*/,
                      filters: null,
                      handle: "connection",
                      key: "BookPage_tags",
                      kind: "LinkedHandle",
                      name: "tags",
                    },
                    {
                      alias: null,
                      args: null,
                      concreteType: "ReadingRevision",
                      kind: "LinkedField",
                      name: "readingState",
                      plural: false,
                      selections: [
                        v8 /*:: as any*/,
                        v33 /*:: as any*/,
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "rating",
                          storageKey: null,
                        },
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "progressPct",
                          storageKey: null,
                        },
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "startedAt",
                          storageKey: null,
                        },
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "lastReadAt",
                          storageKey: null,
                        },
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "finishedAt",
                          storageKey: null,
                        },
                        v7 /*:: as any*/,
                      ],
                      storageKey: null,
                    },
                    v2 /*:: as any*/,
                    {
                      alias: null,
                      args: null,
                      kind: "ScalarField",
                      name: "isbnMismatch",
                      storageKey: null,
                    },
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
                      concreteType: "MetadataVersions",
                      kind: "LinkedField",
                      name: "versions",
                      plural: false,
                      selections: [
                        {
                          alias: null,
                          args: null,
                          kind: "ScalarField",
                          name: "pendingCount",
                          storageKey: null,
                        },
                        {
                          kind: "ClientExtension",
                          selections: [
                            {
                              alias: null,
                              args: null,
                              kind: "ScalarField",
                              name: "__id",
                              storageKey: null,
                            },
                          ],
                        },
                        {
                          alias: null,
                          args: null,
                          concreteType: "PendingField",
                          kind: "LinkedField",
                          name: "pendingFields",
                          plural: true,
                          selections: [
                            v32 /*:: as any*/,
                            {
                              alias: null,
                              args: null,
                              kind: "ScalarField",
                              name: "count",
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
                      name: "createdAt",
                      storageKey: null,
                    },
                  ],
                  storageKey: null,
                },
              ],
              type: "MetadataVersionsAccepted",
              abstractKey: null,
            },
            v4 /*:: as any*/,
            v5 /*:: as any*/,
            v6 /*:: as any*/,
          ],
          storageKey: null,
        },
      ],
    },
    params: {
      id: "1c695823e168c0170b781bdd39b155c81254605302a17bde2aaf68a89700da7d",
      metadata: {},
      name: "MetadataMatrixAcceptBatchMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "ced11985f2eab04a2f786b492ef75d5a";

export default node;
