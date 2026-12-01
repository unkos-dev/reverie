/**
 * @generated SignedSource<<85ad9072e5ec793583eb8d33b2a45d12>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type BookPage_membership$data = {
  readonly id: string;
  readonly manualShelfIds: ReadonlyArray<string>;
  readonly " $fragmentType": "BookPage_membership";
};
export type BookPage_membership$key = {
  readonly " $data"?: BookPage_membership$data;
  readonly " $fragmentSpreads": FragmentRefs<"BookPage_membership">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "BookPage_membership",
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
      name: "manualShelfIds",
      storageKey: null,
    },
  ],
  type: "Manifestation",
  abstractKey: null,
};

(node as any).hash = "51fb1b74a1f8ec368323e7854355bf51";

export default node;
