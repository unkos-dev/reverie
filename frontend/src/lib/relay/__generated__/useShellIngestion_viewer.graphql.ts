/**
 * @generated SignedSource<<7e20f809759f3de79b23d18524b9b420>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type UserRole = "ADMIN" | "ADULT" | "CHILD" | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type useShellIngestion_viewer$data = {
  readonly role: UserRole;
  readonly " $fragmentType": "useShellIngestion_viewer";
};
export type useShellIngestion_viewer$key = {
  readonly " $data"?: useShellIngestion_viewer$data;
  readonly " $fragmentSpreads": FragmentRefs<"useShellIngestion_viewer">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "useShellIngestion_viewer",
  selections: [
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "role",
      storageKey: null,
    },
  ],
  type: "Viewer",
  abstractKey: null,
};

(node as any).hash = "94363b4319d785c63f169351d5e73fd8";

export default node;
