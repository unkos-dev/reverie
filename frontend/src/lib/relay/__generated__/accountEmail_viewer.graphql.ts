/**
 * @generated SignedSource<<6fcdbcbb50782197962659f6cc94734e>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type accountEmail_viewer$data = {
  readonly email: string | null | undefined;
  readonly emailVerified: boolean;
  readonly mailEnabled: boolean;
  readonly " $fragmentType": "accountEmail_viewer";
};
export type accountEmail_viewer$key = {
  readonly " $data"?: accountEmail_viewer$data;
  readonly " $fragmentSpreads": FragmentRefs<"accountEmail_viewer">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "accountEmail_viewer",
  selections: [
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
      name: "emailVerified",
      storageKey: null,
    },
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "mailEnabled",
      storageKey: null,
    },
  ],
  type: "Viewer",
  abstractKey: null,
};

(node as any).hash = "13e2f22e33914261bbd442c9d313d540";

export default node;
