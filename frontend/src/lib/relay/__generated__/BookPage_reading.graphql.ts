/**
 * @generated SignedSource<<8780e0b7c41dbc4f975c95f885191e40>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type ReadingStatus =
  | "ABANDONED"
  | "FINISHED"
  | "ON_HOLD"
  | "READING"
  | "WANT_TO_READ"
  | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type BookPage_reading$data = {
  readonly id: string;
  readonly readingState: {
    readonly etag: string;
    readonly finishedAt: string | null | undefined;
    readonly lastReadAt: string | null | undefined;
    readonly progressPct: number | null | undefined;
    readonly rating: number | null | undefined;
    readonly startedAt: string | null | undefined;
    readonly status: ReadingStatus | null | undefined;
  };
  readonly " $fragmentType": "BookPage_reading";
};
export type BookPage_reading$key = {
  readonly " $data"?: BookPage_reading$data;
  readonly " $fragmentSpreads": FragmentRefs<"BookPage_reading">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "BookPage_reading",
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
      concreteType: "ReadingRevision",
      kind: "LinkedField",
      name: "readingState",
      plural: false,
      selections: [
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
          name: "status",
          storageKey: null,
        },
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
      ],
      storageKey: null,
    },
  ],
  type: "Manifestation",
  abstractKey: null,
};

(node as any).hash = "a044f5f42b017c28af867b69be69cf25";

export default node;
