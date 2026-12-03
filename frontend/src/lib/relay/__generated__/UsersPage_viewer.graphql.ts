/**
 * @generated SignedSource<<f01ca6d2a402a3a518daa9efb71f6384>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type UserRole = "ADMIN" | "ADULT" | "CHILD" | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type UsersPage_viewer$data = {
  readonly id: string;
  readonly role: UserRole;
  readonly " $fragmentType": "UsersPage_viewer";
};
export type UsersPage_viewer$key = {
  readonly " $data"?: UsersPage_viewer$data;
  readonly " $fragmentSpreads": FragmentRefs<"UsersPage_viewer">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "UsersPage_viewer",
  selections: [
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "id",
      storageKey: null,
    },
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

(node as any).hash = "9200e26c03c4932b3407d376bd651997";

export default node;
