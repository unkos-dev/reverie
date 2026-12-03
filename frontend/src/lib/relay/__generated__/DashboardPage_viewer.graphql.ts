/**
 * @generated SignedSource<<f046a8f8648daf2594d0ce5facea0599>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type UserRole = "ADMIN" | "ADULT" | "CHILD" | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type DashboardPage_viewer$data = {
  readonly role: UserRole;
  readonly " $fragmentType": "DashboardPage_viewer";
};
export type DashboardPage_viewer$key = {
  readonly " $data"?: DashboardPage_viewer$data;
  readonly " $fragmentSpreads": FragmentRefs<"DashboardPage_viewer">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "DashboardPage_viewer",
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

(node as any).hash = "1c6c380a5b326df55d5a289793305090";

export default node;
