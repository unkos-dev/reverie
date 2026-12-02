/**
 * @generated SignedSource<<4519ee4334a9d9e997e946d569fb454b>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type ShelvesListPage_shelf$data = ReadonlyArray<{
  readonly id: string;
  readonly isSystem: boolean;
  readonly itemCount: number;
  readonly name: string;
  readonly " $fragmentType": "ShelvesListPage_shelf";
}>;
export type ShelvesListPage_shelf$key = ReadonlyArray<{
  readonly " $data"?: ShelvesListPage_shelf$data;
  readonly " $fragmentSpreads": FragmentRefs<"ShelvesListPage_shelf">;
}>;

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    plural: true,
    throwOnFieldError: true,
  },
  name: "ShelvesListPage_shelf",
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
      name: "name",
      storageKey: null,
    },
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "isSystem",
      storageKey: null,
    },
    {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "itemCount",
      storageKey: null,
    },
  ],
  type: "Shelf",
  abstractKey: null,
};

(node as any).hash = "9c9cc206e9b39ce9205f643dc9312562";

export default node;
