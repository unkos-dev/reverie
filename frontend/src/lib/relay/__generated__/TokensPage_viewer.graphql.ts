/**
 * @generated SignedSource<<b735307d9b7ec12c7dab0a3eb0390a8d>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type UserRole = "ADMIN" | "ADULT" | "CHILD" | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type TokensPage_viewer$data = {
  readonly role: UserRole;
  readonly " $fragmentType": "TokensPage_viewer";
};
export type TokensPage_viewer$key = {
  readonly " $data"?: TokensPage_viewer$data;
  readonly " $fragmentSpreads": FragmentRefs<"TokensPage_viewer">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "TokensPage_viewer",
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

(node as any).hash = "6999ea4b6d5f77b5350521d9e0703066";

export default node;
