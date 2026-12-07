/**
 * @generated SignedSource<<5c4221a28d64c597486b3f036711962e>>
 * @relayHash c5b5261ef96cb1125e8626b44d58315a
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 5cfa45c50fff237353e64f9a64ab0c075a2f96f4e02b11f9b5fa32e947a6bd1b

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type CurrentValueEditorQuery$variables = {
  id: string;
};
export type CurrentValueEditorQuery$data = {
  readonly manifestation:
    | {
        readonly $updatableFragmentSpreads: FragmentRefs<"CurrentValueEditor_locks">;
        readonly currentMetadataVersions: ReadonlyArray<{
          readonly fieldName: string;
          readonly versionId: string | null | undefined;
        }>;
        readonly id: string;
        readonly metadata: {
          readonly " $fragmentSpreads": FragmentRefs<"CurrentValueEditor_opening">;
        };
        readonly work:
          | {
              readonly id: string;
            }
          | null
          | undefined;
      }
    | null
    | undefined;
  readonly " $fragmentSpreads": FragmentRefs<"TypeaheadMultiSelect_suggestions">;
};
export type CurrentValueEditorQuery = {
  response: CurrentValueEditorQuery$data;
  variables: CurrentValueEditorQuery$variables;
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
      concreteType: "Work",
      kind: "LinkedField",
      name: "work",
      plural: false,
      selections: [v2 /*:: as any*/],
      storageKey: null,
    },
    v4 = {
      alias: null,
      args: null,
      concreteType: "MetadataFieldVersion",
      kind: "LinkedField",
      name: "currentMetadataVersions",
      plural: true,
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
          name: "versionId",
          storageKey: null,
        },
      ],
      storageKey: null,
    },
    v5 = [
      {
        kind: "Literal",
        name: "first",
        value: 20,
      },
    ],
    v6 = [
      {
        alias: null,
        args: null,
        kind: "ScalarField",
        name: "name",
        storageKey: null,
      },
    ],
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
            selections: [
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
    ];
  return {
    fragment: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Fragment",
      metadata: {
        throwOnFieldError: true,
      },
      name: "CurrentValueEditorQuery",
      selections: [
        {
          args: null,
          kind: "FragmentSpread",
          name: "TypeaheadMultiSelect_suggestions",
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
              args: null,
              kind: "FragmentSpread",
              name: "CurrentValueEditor_locks",
            },
            v3 /*:: as any*/,
            v4 /*:: as any*/,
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
      name: "CurrentValueEditorQuery",
      selections: [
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
              name: "__typename",
              storageKey: null,
            },
            v3 /*:: as any*/,
            v4 /*:: as any*/,
            {
              alias: null,
              args: null,
              concreteType: "MetadataRevision",
              kind: "LinkedField",
              name: "metadata",
              plural: false,
              selections: [
                v2 /*:: as any*/,
                {
                  alias: null,
                  args: null,
                  kind: "ScalarField",
                  name: "etag",
                  storageKey: null,
                },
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
                  name: "isbn10",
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
                  name: "pages",
                  storageKey: null,
                },
                {
                  alias: null,
                  args: v5 /*:: as any*/,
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
                          selections: v6 /*:: as any*/,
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
                  args: [
                    {
                      kind: "Literal",
                      name: "first",
                      value: 50,
                    },
                  ],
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
                          selections: v6 /*:: as any*/,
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
                  args: v5 /*:: as any*/,
                  concreteType: "ExternalIdentifierConnection",
                  kind: "LinkedField",
                  name: "workIdentifiers",
                  plural: false,
                  selections: v7 /*:: as any*/,
                  storageKey: "workIdentifiers(first:20)",
                },
                {
                  alias: null,
                  args: v5 /*:: as any*/,
                  concreteType: "ExternalIdentifierConnection",
                  kind: "LinkedField",
                  name: "manifestationIdentifiers",
                  plural: false,
                  selections: v7 /*:: as any*/,
                  storageKey: "manifestationIdentifiers(first:20)",
                },
              ],
              storageKey: null,
            },
          ],
          storageKey: null,
        },
      ],
    },
    params: {
      id: "5cfa45c50fff237353e64f9a64ab0c075a2f96f4e02b11f9b5fa32e947a6bd1b",
      metadata: {},
      name: "CurrentValueEditorQuery",
      operationKind: "query",
      text: null,
    },
  };
})();

(node as any).hash = "a5cc1f0fb94d904488bc72eca1e2ebc3";

export default node;
