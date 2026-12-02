/**
 * @generated SignedSource<<a1c6b1656a38eca54d26672df7a80a05>>
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

import { ReaderFragment } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type VersionsTab_fileRecord$data = {
  readonly fileRecord: {
    readonly managedPath: string;
    readonly sizeBytes: number;
  };
  readonly " $fragmentType": "VersionsTab_fileRecord";
};
export type VersionsTab_fileRecord$key = {
  readonly " $data"?: VersionsTab_fileRecord$data;
  readonly " $fragmentSpreads": FragmentRefs<"VersionsTab_fileRecord">;
};

const node: ReaderFragment = {
  argumentDefinitions: [],
  kind: "Fragment",
  metadata: {
    throwOnFieldError: true,
  },
  name: "VersionsTab_fileRecord",
  selections: [
    {
      alias: null,
      args: null,
      concreteType: "ManifestationFileRecord",
      kind: "LinkedField",
      name: "fileRecord",
      plural: false,
      selections: [
        {
          alias: null,
          args: null,
          kind: "ScalarField",
          name: "sizeBytes",
          storageKey: null,
        },
        {
          alias: null,
          args: null,
          kind: "ScalarField",
          name: "managedPath",
          storageKey: null,
        },
      ],
      storageKey: null,
    },
  ],
  type: "Manifestation",
  abstractKey: null,
};

(node as any).hash = "f782ea693560cd9f8e4b16b122539f32";

export default node;
