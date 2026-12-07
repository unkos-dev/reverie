/**
 * @generated SignedSource<<bc58800f60282265f216ef3573670936>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type VersionsTab_viewer$data = {
  readonly metadataReviewPreferences: {
    readonly highlightChanges: boolean;
  };
  readonly " $fragmentType": "VersionsTab_viewer";
};
export type VersionsTab_viewer$key = {
  readonly " $data"?: VersionsTab_viewer$data;
  readonly " $fragmentSpreads": FragmentRefs<"VersionsTab_viewer">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "VersionsTab_viewer",
  selections: [
    {
      alias: null,
      args: null,
      concreteType: "MetadataReviewPreferences",
      kind: "LinkedField",
      name: "metadataReviewPreferences",
      plural: false,
      selections: [
        {
          alias: null,
          args: null,
          kind: "ScalarField",
          name: "highlightChanges",
          storageKey: null,
        },
      ],
      storageKey: null,
    },
  ],
  type: "Viewer",
  abstractKey: null,
};

(node as any).hash = "101e39d4adea4afb2deaf57675fee19d";

export default node;
