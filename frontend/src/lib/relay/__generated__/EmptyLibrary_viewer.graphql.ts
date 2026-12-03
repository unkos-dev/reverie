/**
 * @generated SignedSource<<7e640a554706c1767971fe898b208ff1>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type UserRole = "ADMIN" | "ADULT" | "CHILD" | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type EmptyLibrary_viewer$data = {
  readonly role: UserRole;
  readonly " $fragmentType": "EmptyLibrary_viewer";
};
export type EmptyLibrary_viewer$key = {
  readonly " $data"?: EmptyLibrary_viewer$data;
  readonly " $fragmentSpreads": FragmentRefs<"EmptyLibrary_viewer">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "EmptyLibrary_viewer",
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

(node as any).hash = "1bec04e1d0cd14b37690b652561b57b1";

export default node;
