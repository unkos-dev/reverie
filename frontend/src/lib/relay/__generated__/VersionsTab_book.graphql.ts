/**
 * @generated SignedSource<<3f10707f76eb885a8322b7bd1f0f23dd>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type EnrichmentStatus =
  | "COMPLETE"
  | "FAILED"
  | "IN_PROGRESS"
  | "PENDING"
  | "SKIPPED"
  | "%future added value";
export type IngestionStatus =
  | "COMPLETE"
  | "FAILED"
  | "PENDING"
  | "PROCESSING"
  | "SKIPPED"
  | "%future added value";
export type ManifestationFormat =
  | "AZW3"
  | "CBR"
  | "CBZ"
  | "EPUB"
  | "MOBI"
  | "PDF"
  | "%future added value";
export type ValidationStatus =
  | "CLEAN"
  | "DEGRADED"
  | "FAILED"
  | "PENDING"
  | "REPAIRED"
  | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type VersionsTab_book$data = {
  readonly coverUrl: string;
  readonly enrichmentStatus: EnrichmentStatus;
  readonly fileFormat: ManifestationFormat;
  readonly id: string;
  readonly ingestionStatus: IngestionStatus;
  readonly isbn10: string | null | undefined;
  readonly isbn13: string | null | undefined;
  readonly isbnMismatch: boolean;
  readonly lockedFields: ReadonlyArray<string>;
  readonly pages: number | null | undefined;
  readonly publicationDate: string | null | undefined;
  readonly publisher: string | null | undefined;
  readonly validationStatus: ValidationStatus;
  readonly work:
    | {
        readonly description: string | null | undefined;
        readonly language: string | null | undefined;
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
  readonly " $fragmentType": "VersionsTab_book";
};
export type VersionsTab_book$key = {
  readonly " $data"?: VersionsTab_book$data;
  readonly " $fragmentSpreads": FragmentRefs<"VersionsTab_book">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "VersionsTab_book",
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
      name: "coverUrl",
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
      args: null,
      kind: "ScalarField",
      name: "isbnMismatch",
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
      name: "ingestionStatus",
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
      kind: "ScalarField",
      name: "validationStatus",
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
            {
              alias: null,
              args: null,
              concreteType: "Series",
              kind: "LinkedField",
              name: "node",
              plural: false,
              selections: [
                {
                  alias: null,
                  args: null,
                  kind: "ScalarField",
                  name: "name",
                  storageKey: null,
                },
              ],
              storageKey: null,
            },
            {
              alias: null,
              args: null,
              kind: "ScalarField",
              name: "position",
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

(node as any).hash = "9e7a56204b244af2dcc028216532f3e6";

export default node;
