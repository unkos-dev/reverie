/**
 * @generated SignedSource<<09fc8961f4e25bca6756d6f4ab7138c0>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type ManifestationFormat =
  | "AZW3"
  | "CBR"
  | "CBZ"
  | "EPUB"
  | "MOBI"
  | "PDF"
  | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type VersionsTab_editions$data = {
  readonly id: string;
  readonly manifestations: {
    readonly edges: ReadonlyArray<{
      readonly node: {
        readonly fileFormat: ManifestationFormat;
        readonly fileRecord: {
          readonly sizeBytes: number;
        };
        readonly id: string;
        readonly isbn13: string | null | undefined;
        readonly publicationDate: string | null | undefined;
        readonly publisher: string | null | undefined;
      };
    }>;
  };
  readonly " $fragmentType": "VersionsTab_editions";
};
export type VersionsTab_editions$key = {
  readonly " $data"?: VersionsTab_editions$data;
  readonly " $fragmentSpreads": FragmentRefs<"VersionsTab_editions">;
};

import VersionsTabEditionsPaginationQuery_graphql from "./VersionsTabEditionsPaginationQuery.graphql";

const node: ReaderFragment = (function () {
  var v0 = ["manifestations"],
    v1 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "id",
      storageKey: null,
    };
  return {
    argumentDefinitions: [
      {
        defaultValue: 20,
        kind: "LocalArgument",
        name: "count",
      },
      {
        defaultValue: null,
        kind: "LocalArgument",
        name: "cursor",
      },
    ],
    kind: "Fragment",
    metadata: {
      connection: [
        {
          count: "count",
          cursor: "cursor",
          direction: "forward",
          path: v0 /*:: as any*/,
        },
      ],
      refetch: {
        connection: {
          forward: {
            count: "count",
            cursor: "cursor",
          },
          backward: null,
          path: v0 /*:: as any*/,
        },
        fragmentPathInResult: ["fetch__Work"],
        operation: VersionsTabEditionsPaginationQuery_graphql,
        identifierInfo: {
          identifierField: "id",
          identifierQueryVariableName: "id",
        },
      },
      throwOnFieldError: true,
    },
    name: "VersionsTab_editions",
    selections: [
      {
        alias: "manifestations",
        args: null,
        concreteType: "ManifestationConnection",
        kind: "LinkedField",
        name: "__VersionsTab_manifestations_connection",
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
                  v1 /*:: as any*/,
                  {
                    alias: null,
                    args: null,
                    kind: "ScalarField",
                    name: "fileFormat",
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
                      {
                        alias: null,
                        args: null,
                        kind: "ScalarField",
                        name: "sizeBytes",
                        storageKey: null,
                      },
                    ],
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
                    name: "publicationDate",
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
                    name: "__typename",
                    storageKey: null,
                  },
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
        storageKey: null,
      },
      v1 /*:: as any*/,
    ],
    type: "Work",
    abstractKey: null,
  };
})();

(node as any).hash = "ba3ddf73998889a81cf7ce421908144c";

export default node;
