/**
 * @generated SignedSource<<3045d8e9c9e11f559e247d5ead918461>>
 * @relayHash c18c0d6d4563c7e7132f57b679ace3c6
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 7d3e71e23d7270c3e83abaa24b255f5d6d5fb22f022cdcff53dd77827948a0ec

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type CurrentValueEditorQuery$variables = {
  id: string;
};
export type CurrentValueEditorQuery$data = {
  readonly manifestation:
    | {
        readonly $updatableFragmentSpreads: FragmentRefs<"CurrentValueEditor_locks">;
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
        kind: "ScalarField",
        name: "name",
        storageKey: null,
      },
    ],
    v6 = [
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
                  args: v4 /*:: as any*/,
                  concreteType: "RevisionContributorConnection",
                  kind: "LinkedField",
                  name: "contributors",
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
                          kind: "ScalarField",
                          name: "role",
                          storageKey: null,
                        },
                        {
                          alias: null,
                          args: null,
                          concreteType: "RevisionContributor",
                          kind: "LinkedField",
                          name: "node",
                          plural: false,
                          selections: v5 /*:: as any*/,
                          storageKey: null,
                        },
                      ],
                      storageKey: null,
                    },
                  ],
                  storageKey: "contributors(first:20)",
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
                          selections: v5 /*:: as any*/,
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
                  args: v4 /*:: as any*/,
                  concreteType: "ExternalIdentifierConnection",
                  kind: "LinkedField",
                  name: "workIdentifiers",
                  plural: false,
                  selections: v6 /*:: as any*/,
                  storageKey: "workIdentifiers(first:20)",
                },
                {
                  alias: null,
                  args: v4 /*:: as any*/,
                  concreteType: "ExternalIdentifierConnection",
                  kind: "LinkedField",
                  name: "manifestationIdentifiers",
                  plural: false,
                  selections: v6 /*:: as any*/,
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
      id: "7d3e71e23d7270c3e83abaa24b255f5d6d5fb22f022cdcff53dd77827948a0ec",
      metadata: {},
      name: "CurrentValueEditorQuery",
      operationKind: "query",
      text: null,
    },
  };
})();

(node as any).hash = "d66fb7e76c43261a5b3139c2739d97ff";

export default node;
