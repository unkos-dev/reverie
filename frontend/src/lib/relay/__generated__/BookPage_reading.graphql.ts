/**
 * @generated SignedSource<<25b991888d5ddc709c267d72bb4c8d52>>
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
  readonly $updatableFragmentSpreads: FragmentRefs<"BookPage_readingUpdatable">;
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
    {
      args: null,
      kind: "FragmentSpread",
      name: "BookPage_readingUpdatable",
    },
  ],
  type: "Manifestation",
  abstractKey: null,
};

(node as any).hash = "109a8dc2d7ebc9da01fbb4c495a0e69a";

export default node;
