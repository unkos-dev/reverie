/**
 * @generated SignedSource<<17b3d1f74202f28ea5743fa7dbf7a2b4>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type ThemePreference = "DARK" | "LIGHT" | "SYSTEM" | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type ThemeSync_viewer$data = {
  readonly themePreference: ThemePreference;
  readonly " $fragmentType": "ThemeSync_viewer";
};
export type ThemeSync_viewer$key = {
  readonly " $data"?: ThemeSync_viewer$data;
  readonly " $fragmentSpreads": FragmentRefs<"ThemeSync_viewer">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "ThemeSync_viewer",
  selections: [
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "themePreference",
      storageKey: null,
    },
  ],
  type: "Viewer",
  abstractKey: null,
};

(node as any).hash = "c1dcec26c22e33231799596bcf4299cd";

export default node;
