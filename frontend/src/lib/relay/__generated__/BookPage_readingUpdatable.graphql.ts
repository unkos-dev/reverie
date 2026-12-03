/**
 * @generated SignedSource<<73336491ed68f0c056270d73450748d0>>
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
export type BookPage_readingUpdatable$data = {
  get readingState(): {
    rating: number | null | undefined;
    status: ReadingStatus | null | undefined;
  };
  set readingState(value: null | undefined);
  readonly " $fragmentType": "BookPage_readingUpdatable";
};
export type BookPage_readingUpdatable$key = {
  readonly " $data"?: BookPage_readingUpdatable$data;
  readonly $updatableFragmentSpreads: FragmentRefs<"BookPage_readingUpdatable">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: null,
  name: "BookPage_readingUpdatable",
  selections: [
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
      ],
      storageKey: null,
    },
  ],
  type: "Manifestation",
  abstractKey: null,
};

(node as any).hash = "25e946a3d3db123bd4ec94cc21d5a108";

export default node;
