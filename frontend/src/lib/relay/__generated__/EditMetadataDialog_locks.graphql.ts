/**
 * @generated SignedSource<<1eaa9948e40fb96153d71e359ae5f4b7>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type EditMetadataDialog_locks$data = {
  lockedFields: ReadonlyArray<string>;
  readonly " $fragmentType": "EditMetadataDialog_locks";
};
export type EditMetadataDialog_locks$key = {
  readonly " $data"?: EditMetadataDialog_locks$data;
  readonly $updatableFragmentSpreads: FragmentRefs<"EditMetadataDialog_locks">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: null,
  name: "EditMetadataDialog_locks",
  selections: [
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "lockedFields",
      storageKey: null,
    },
  ],
  type: "Manifestation",
  abstractKey: null,
};

(node as any).hash = "ba147fb77da5d50b17bfc0965c2ec0f9";

export default node;
