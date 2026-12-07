/**
 * @generated SignedSource<<b58dc214cc61035923d5261cdecac9a0>>
 * @relayHash fd5690a3d381501f705a97ecfe0378bc
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID f2dcb6abc9f85a79f3ee53b0519f3ef2a9789330e8c06fa2801d42254f1a5046

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type ContentRatingInput =
  | "ADULT"
  | "EVERYONE"
  | "EXPLICIT"
  | "MATURE"
  | "TEEN"
  | "%future added value";
export type UpdateMetadataInput = {
  baseline: string;
  id: string;
  patch: MetadataPatch;
};
export type MetadataPatch = {
  contentRating?: ContentRatingInput | null | undefined;
  contributors?: ContributorPatch | null | undefined;
  description?: string | null | undefined;
  genres?: ReadonlyArray<string> | null | undefined;
  isbn10?: string | null | undefined;
  isbn13?: string | null | undefined;
  language?: string | null | undefined;
  manifestationIdentifiers?: ReadonlyArray<IdentifierPatch> | null | undefined;
  moods?: ReadonlyArray<string> | null | undefined;
  pages?: number | null | undefined;
  publicationDate?: string | null | undefined;
  publisher?: string | null | undefined;
  subtitle?: string | null | undefined;
  tags?: ReadonlyArray<string> | null | undefined;
  title?: string | null | undefined;
  workIdentifiers?: ReadonlyArray<IdentifierPatch> | null | undefined;
};
export type ContributorPatch = {
  author?: ReadonlyArray<string> | null | undefined;
  editor?: ReadonlyArray<string> | null | undefined;
  translator?: ReadonlyArray<string> | null | undefined;
};
export type IdentifierPatch = {
  scheme: string;
  value?: string | null | undefined;
};
export type MetadataMatrixPartialSaveMutation$variables = {
  input: UpdateMetadataInput;
};
export type MetadataMatrixPartialSaveMutation$data = {
  readonly updateMetadata:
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
        readonly __typename: "MetadataSaved";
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
        readonly __typename: "StaleBaseline";
        readonly message: string;
      }
    | {
        // This will never be '%other', but we need some
        // value in case none of the concrete values match.
        readonly __typename: "%other";
      };
};
export type MetadataMatrixPartialSaveMutation = {
  response: MetadataMatrixPartialSaveMutation$data;
  variables: MetadataMatrixPartialSaveMutation$variables;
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
    v4 = [v3 /*:: as any*/],
    v5 = {
      kind: "InlineFragment",
      selections: v4 /*:: as any*/,
      type: "StaleBaseline",
      abstractKey: null,
    },
    v6 = {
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
    v7 = {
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
    v8 = {
      kind: "InlineFragment",
      selections: v4 /*:: as any*/,
      type: "NotFound",
      abstractKey: null,
    },
    v9 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "id",
      storageKey: null,
    },
    v10 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "etag",
      storageKey: null,
    },
    v11 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "title",
      storageKey: null,
    },
    v12 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "subtitle",
      storageKey: null,
    },
    v13 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "description",
      storageKey: null,
    },
    v14 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "language",
      storageKey: null,
    },
    v15 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "publisher",
      storageKey: null,
    },
    v16 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "publicationDate",
      storageKey: null,
    },
    v17 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "isbn10",
      storageKey: null,
    },
    v18 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "isbn13",
      storageKey: null,
    },
    v19 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "pages",
      storageKey: null,
    },
    v20 = [
      {
        kind: "Literal",
        name: "first",
        value: 20,
      },
    ],
    v21 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "name",
      storageKey: null,
    },
    v22 = [v21 /*:: as any*/],
    v23 = [
      {
        kind: "Literal",
        name: "first",
        value: 50,
      },
    ],
    v24 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "scheme",
      storageKey: null,
    },
    v25 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "value",
      storageKey: null,
    },
    v26 = [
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
            selections: [v24 /*:: as any*/, v25 /*:: as any*/],
            storageKey: null,
          },
        ],
        storageKey: null,
      },
    ],
    v27 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "position",
      storageKey: null,
    },
    v28 = [v21 /*:: as any*/, v9 /*:: as any*/],
    v29 = [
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
            selections: v28 /*:: as any*/,
            storageKey: null,
          },
        ],
        storageKey: null,
      },
    ],
    v30 = [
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
              v24 /*:: as any*/,
              v25 /*:: as any*/,
            ],
            storageKey: null,
          },
        ],
        storageKey: null,
      },
    ],
    v31 = [v9 /*:: as any*/, v21 /*:: as any*/, v2 /*:: as any*/],
    v32 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "cursor",
      storageKey: null,
    },
    v33 = {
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
    v34 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "fieldName",
      storageKey: null,
    },
    v35 = {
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
      name: "MetadataMatrixPartialSaveMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "updateMetadata",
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
              type: "MetadataSaved",
              abstractKey: null,
            },
            v5 /*:: as any*/,
            v6 /*:: as any*/,
            v7 /*:: as any*/,
            v8 /*:: as any*/,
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
      name: "MetadataMatrixPartialSaveMutation",
      selections: [
        {
          alias: null,
          args: v1 /*:: as any*/,
          concreteType: null,
          kind: "LinkedField",
          name: "updateMetadata",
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
                        v9 /*:: as any*/,
                        v10 /*:: as any*/,
                        v11 /*:: as any*/,
                        v12 /*:: as any*/,
                        v13 /*:: as any*/,
                        v14 /*:: as any*/,
                        v15 /*:: as any*/,
                        v16 /*:: as any*/,
                        v17 /*:: as any*/,
                        v18 /*:: as any*/,
                        v19 /*:: as any*/,
                        {
                          alias: null,
                          args: v20 /*:: as any*/,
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
                                  selections: v22 /*:: as any*/,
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
                          args: v23 /*:: as any*/,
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
                                  selections: v22 /*:: as any*/,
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
                          args: v20 /*:: as any*/,
                          concreteType: "ExternalIdentifierConnection",
                          kind: "LinkedField",
                          name: "workIdentifiers",
                          plural: false,
                          selections: v26 /*:: as any*/,
                          storageKey: "workIdentifiers(first:20)",
                        },
                        {
                          alias: null,
                          args: v20 /*:: as any*/,
                          concreteType: "ExternalIdentifierConnection",
                          kind: "LinkedField",
                          name: "manifestationIdentifiers",
                          plural: false,
                          selections: v26 /*:: as any*/,
                          storageKey: "manifestationIdentifiers(first:20)",
                        },
                      ],
                      storageKey: null,
                    },
                    v9 /*:: as any*/,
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
                    v15 /*:: as any*/,
                    v16 /*:: as any*/,
                    v19 /*:: as any*/,
                    v18 /*:: as any*/,
                    v17 /*:: as any*/,
                    {
                      alias: null,
                      args: null,
                      concreteType: "Work",
                      kind: "LinkedField",
                      name: "work",
                      plural: false,
                      selections: [
                        v9 /*:: as any*/,
                        v11 /*:: as any*/,
                        v12 /*:: as any*/,
                        v13 /*:: as any*/,
                        v14 /*:: as any*/,
                        {
                          alias: null,
                          args: null,
                          concreteType: "SelectedSeries",
                          kind: "LinkedField",
                          name: "selectedSeries",
                          plural: false,
                          selections: [
                            v27 /*:: as any*/,
                            {
                              alias: null,
                              args: null,
                              concreteType: "Series",
                              kind: "LinkedField",
                              name: "node",
                              plural: false,
                              selections: v28 /*:: as any*/,
                              storageKey: null,
                            },
                          ],
                          storageKey: null,
                        },
                        {
                          alias: "matrixAuthors",
                          args: v20 /*:: as any*/,
                          concreteType: "AuthorConnection",
                          kind: "LinkedField",
                          name: "authors",
                          plural: false,
                          selections: v29 /*:: as any*/,
                          storageKey: "authors(first:20)",
                        },
                        {
                          alias: "matrixWorkIdentifiers",
                          args: v20 /*:: as any*/,
                          concreteType: "ExternalIdentifierConnection",
                          kind: "LinkedField",
                          name: "identifiers",
                          plural: false,
                          selections: v30 /*:: as any*/,
                          storageKey: "identifiers(first:20)",
                        },
                        {
                          alias: "detailAuthors",
                          args: v20 /*:: as any*/,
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
                                  selections: v31 /*:: as any*/,
                                  storageKey: null,
                                },
                                v32 /*:: as any*/,
                              ],
                              storageKey: null,
                            },
                            v33 /*:: as any*/,
                          ],
                          storageKey: "authors(first:20)",
                        },
                        {
                          alias: "detailAuthors",
                          args: v20 /*:: as any*/,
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
                          selections: v29 /*:: as any*/,
                          storageKey: "authors(first:5)",
                        },
                      ],
                      storageKey: null,
                    },
                    {
                      alias: "matrixTags",
                      args: v23 /*:: as any*/,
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
                              selections: v28 /*:: as any*/,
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
                      args: v20 /*:: as any*/,
                      concreteType: "ExternalIdentifierConnection",
                      kind: "LinkedField",
                      name: "identifiers",
                      plural: false,
                      selections: v30 /*:: as any*/,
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
                        v34 /*:: as any*/,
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
                        v21 /*:: as any*/,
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
                                v9 /*:: as any*/,
                                v34 /*:: as any*/,
                                v35 /*:: as any*/,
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
                                      selections: [v21 /*:: as any*/, v27 /*:: as any*/],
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
                                          selections: v22 /*:: as any*/,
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
                      args: v20 /*:: as any*/,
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
                              selections: v31 /*:: as any*/,
                              storageKey: null,
                            },
                            v32 /*:: as any*/,
                          ],
                          storageKey: null,
                        },
                        v33 /*:: as any*/,
                      ],
                      storageKey: "tags(first:20)",
                    },
                    {
                      alias: null,
                      args: v20 /*:: as any*/,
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
                        v10 /*:: as any*/,
                        v35 /*:: as any*/,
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
                        v9 /*:: as any*/,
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
                            v34 /*:: as any*/,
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
              type: "MetadataSaved",
              abstractKey: null,
            },
            v5 /*:: as any*/,
            v6 /*:: as any*/,
            v7 /*:: as any*/,
            v8 /*:: as any*/,
          ],
          storageKey: null,
        },
      ],
    },
    params: {
      id: "f2dcb6abc9f85a79f3ee53b0519f3ef2a9789330e8c06fa2801d42254f1a5046",
      metadata: {},
      name: "MetadataMatrixPartialSaveMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "71a8a56778b894d2d1ea372c705bafa6";

export default node;
