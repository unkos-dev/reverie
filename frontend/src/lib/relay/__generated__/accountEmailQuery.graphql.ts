/**
 * @generated SignedSource<<f53976f4a98c3bc95ad6279eff4910e3>>
 * @relayHash 9f6fdeac67e1dda1e073ca34bda3ee06
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID 69c894fc285eb8aefa9bb7fec7d52290d926df228e36a3d56a347292a34c38bb

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type accountEmailQuery$variables = Record<PropertyKey, never>;
export type accountEmailQuery$data = {
  readonly viewer: {
    readonly " $fragmentSpreads": FragmentRefs<"accountEmail_viewer">;
  };
};
export type accountEmailQuery = {
  response: accountEmailQuery$data;
  variables: accountEmailQuery$variables;
};

const node: ConcreteRequest = {
  fragment: {
    argumentDefinitions: [],
    kind: "Fragment",
    metadata: {
      throwOnFieldError: true,
    },
    name: "accountEmailQuery",
    selections: [
      {
        alias: null,
        args: null,
        concreteType: "Viewer",
        kind: "LinkedField",
        name: "viewer",
        plural: false,
        selections: [
          {
            args: null,
            kind: "FragmentSpread",
            name: "accountEmail_viewer",
          },
        ],
        storageKey: null,
      },
    ],
    type: "Query",
    abstractKey: null,
  },
  kind: "Request",
  operation: {
    argumentDefinitions: [],
    kind: "Operation",
    name: "accountEmailQuery",
    selections: [
      {
        alias: null,
        args: null,
        concreteType: "Viewer",
        kind: "LinkedField",
        name: "viewer",
        plural: false,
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
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "id",
            storageKey: null,
          },
        ],
        storageKey: null,
      },
    ],
  },
  params: {
    id: "69c894fc285eb8aefa9bb7fec7d52290d926df228e36a3d56a347292a34c38bb",
    metadata: {},
    name: "accountEmailQuery",
    operationKind: "query",
    text: null,
  },
};

(node as any).hash = "70ad6b8ef21e774d169139eb428d6e07";

export default node;
