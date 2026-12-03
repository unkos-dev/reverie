/**
 * @generated SignedSource<<74fdce83cba71a2d85dcc08db369647c>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
export type UserRole = "ADMIN" | "ADULT" | "CHILD" | "%future added value";
import { FragmentRefs } from "relay-runtime";
export type UserMenu_viewer$data = {
  readonly displayName: string;
  readonly email: string | null | undefined;
  readonly hasLocalPassword: boolean;
  readonly role: UserRole;
  readonly " $fragmentSpreads": FragmentRefs<"useShellIngestion_viewer">;
  readonly " $fragmentType": "UserMenu_viewer";
};
export type UserMenu_viewer$key = {
  readonly " $data"?: UserMenu_viewer$data;
  readonly " $fragmentSpreads": FragmentRefs<"UserMenu_viewer">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "UserMenu_viewer",
  selections: [
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "displayName",
      storageKey: null,
    },
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "email",
      storageKey: null,
    },
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "role",
      storageKey: null,
    },
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "hasLocalPassword",
      storageKey: null,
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

(node as any).hash = "741feb9cdc77303718708865707b9501";

export default node;
