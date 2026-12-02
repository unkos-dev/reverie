/**
 * @generated SignedSource<<b4fbebc2b6354963887d1fa533a8f757>>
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
export type BookPage_overview$data = {
  readonly fileFormat: ManifestationFormat;
  readonly pages: number | null | undefined;
  readonly publicationDate: string | null | undefined;
  readonly publisher: string | null | undefined;
  readonly work:
    | {
        readonly description: string | null | undefined;
        readonly language: string | null | undefined;
      }
    | null
    | undefined;
  readonly " $fragmentSpreads": FragmentRefs<"BookPage_tags">;
  readonly " $fragmentType": "BookPage_overview";
};
export type BookPage_overview$key = {
  readonly " $data"?: BookPage_overview$data;
  readonly " $fragmentSpreads": FragmentRefs<"BookPage_overview">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "BookPage_overview",
  selections: [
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
      concreteType: "Work",
      kind: "LinkedField",
      name: "work",
      plural: false,
      selections: [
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
      ],
      storageKey: null,
    },
    {
      args: null,
      kind: "FragmentSpread",
      name: "BookPage_tags",
    },
  ],
  type: "Manifestation",
  abstractKey: null,
};

(node as any).hash = "faf4072479be75a011d4f30cad8aac40";

export default node;
