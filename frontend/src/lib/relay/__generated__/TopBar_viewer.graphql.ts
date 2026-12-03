/**
 * @generated SignedSource<<681f54c87c9d1b80375b26491386d82c>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type UserRole = "ADMIN" | "ADULT" | "CHILD" | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type TopBar_viewer$data = {
  readonly role: UserRole;
  readonly " $fragmentSpreads": FragmentRefs<"UserMenu_viewer" | "useShellIngestion_viewer">;
  readonly " $fragmentType": "TopBar_viewer";
};
export type TopBar_viewer$key = {
  readonly " $data"?: TopBar_viewer$data;
  readonly " $fragmentSpreads": FragmentRefs<"TopBar_viewer">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "TopBar_viewer",
  selections: [
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "role",
      storageKey: null,
    },
    {
      args: null,
      kind: "FragmentSpread",
      name: "UserMenu_viewer",
    },
    {
      args: null,
      kind: "FragmentSpread",
      name: "useShellIngestion_viewer",
    },
  ],
  type: "Viewer",
  abstractKey: null,
};

(node as any).hash = "0775df28a6de71c4dd505eb69208804a";

export default node;
