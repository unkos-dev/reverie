/**
 * @generated SignedSource<<a04c69c409998f3524b8aa250404fbdc>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type ContributorRole =
  | "AUTHOR"
  | "EDITOR"
  | "NARRATOR"
  | "TRANSLATOR"
  | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type CurrentValueEditor_opening$data = {
  readonly contributors: {
    readonly edges: ReadonlyArray<{
      readonly node: {
        readonly name: string;
      };
      readonly role: ContributorRole;
    }>;
  };
  readonly description: string | null | undefined;
  readonly etag: string;
  readonly id: string;
  readonly isbn10: string | null | undefined;
  readonly isbn13: string | null | undefined;
  readonly language: string | null | undefined;
  readonly manifestationIdentifiers: {
    readonly edges: ReadonlyArray<{
      readonly node: {
        readonly scheme: string;
        readonly value: string;
      };
    }>;
  };
  readonly pages: number | null | undefined;
  readonly publicationDate: string | null | undefined;
  readonly publisher: string | null | undefined;
  readonly subtitle: string | null | undefined;
  readonly tags: {
    readonly edges: ReadonlyArray<{
      readonly node: {
        readonly name: string;
      };
    }>;
  };
  readonly title: string;
  readonly workIdentifiers: {
    readonly edges: ReadonlyArray<{
      readonly node: {
        readonly scheme: string;
        readonly value: string;
      };
    }>;
  };
  readonly " $fragmentType": "CurrentValueEditor_opening";
};
export type CurrentValueEditor_opening$key = {
  readonly " $data"?: CurrentValueEditor_opening$data;
  readonly " $fragmentSpreads": FragmentRefs<"CurrentValueEditor_opening">;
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
        kind: "ScalarField",
        name: "name",
        storageKey: null,
      },
    ],
    v2 = [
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
    argumentDefinitions: [],
    kind: "Fragment",
    metadata: {
      throwOnFieldError: true,
    },
    name: "CurrentValueEditor_opening",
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
        args: v0 /*:: as any*/,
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
                selections: v1 /*:: as any*/,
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
                selections: v1 /*:: as any*/,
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
        args: v0 /*:: as any*/,
        concreteType: "ExternalIdentifierConnection",
        kind: "LinkedField",
        name: "workIdentifiers",
        plural: false,
        selections: v2 /*:: as any*/,
        storageKey: "workIdentifiers(first:20)",
      },
      {
        alias: null,
        args: v0 /*:: as any*/,
        concreteType: "ExternalIdentifierConnection",
        kind: "LinkedField",
        name: "manifestationIdentifiers",
        plural: false,
        selections: v2 /*:: as any*/,
        storageKey: "manifestationIdentifiers(first:20)",
      },
    ],
    type: "MetadataRevision",
    abstractKey: null,
  };
})();

(node as any).hash = "f6245abece486acd211f8641ef3a8c1a";

export default node;
