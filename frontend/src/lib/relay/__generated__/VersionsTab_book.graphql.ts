/**
 * @generated SignedSource<<90f4d1c7c0b3d90f385bf771146492c3>>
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
  readonly isbnMismatch: boolean;
  readonly lockedFields: ReadonlyArray<string>;
  readonly validationStatus: ValidationStatus;
  readonly work:
    | {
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
      ],
      storageKey: null,
    },
  ],
  type: "Manifestation",
  abstractKey: null,
};

(node as any).hash = "10bbee5e42a9e3eeab8e8abace05fc70";

export default node;
