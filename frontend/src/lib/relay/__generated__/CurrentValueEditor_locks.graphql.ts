/**
 * @generated SignedSource<<552dcab414f59cea66139cf7e87268fa>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type CurrentValueEditor_locks$data = {
  lockedFields: ReadonlyArray<string>;
  readonly " $fragmentType": "CurrentValueEditor_locks";
};
export type CurrentValueEditor_locks$key = {
  readonly " $data"?: CurrentValueEditor_locks$data;
  readonly $updatableFragmentSpreads: FragmentRefs<"CurrentValueEditor_locks">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: null,
  name: "CurrentValueEditor_locks",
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

(node as any).hash = "1e6464c3371047150b3ce35a7a4c5f02";

export default node;
