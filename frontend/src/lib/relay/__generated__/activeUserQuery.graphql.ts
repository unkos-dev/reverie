/**
 * @generated SignedSource<<a48e51bf2c1b25110940a2a49ea900ba>>
 * @relayHash a3cec65dc8b2ca14345ff1f4f4e56929
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID ea4a3e7e32532addcb1c5e9c52a44d416d7f9c42e4eb6d867bab60bda40065fc

import { ConcreteRequest } from "relay-runtime";
import { FragmentRefs } from "relay-runtime";
export type UserRole = "ADMIN" | "ADULT" | "CHILD" | "%future added value";
export type activeUserQuery$variables = Record<PropertyKey, never>;
export type activeUserQuery$data = {
  readonly viewer: {
    readonly id: string;
    readonly isChild: boolean;
    readonly role: UserRole;
    readonly " $fragmentSpreads": FragmentRefs<
      | "DashboardPage_viewer"
      | "SettingsPage_viewer"
      | "ThemeSync_viewer"
      | "TokensPage_viewer"
      | "TopBar_viewer"
      | "UsersPage_viewer"
    >;
  };
};
export type activeUserQuery = {
  response: activeUserQuery$data;
  variables: activeUserQuery$variables;
};

const node: ConcreteRequest = (function () {
  var v0 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "id",
      storageKey: null,
    },
    v1 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "role",
      storageKey: null,
    },
    v2 = {
      alias: null,
      args: null,
      kind: "ScalarField",
      name: "isChild",
      storageKey: null,
    };
  return {
    fragment: {
      argumentDefinitions: [],
      kind: "Fragment",
      metadata: {
        throwOnFieldError: true,
      },
      name: "activeUserQuery",
      selections: [
        {
          alias: null,
          args: null,
          concreteType: "Viewer",
          kind: "LinkedField",
          name: "viewer",
          plural: false,
          selections: [
            v0 /*:: as any*/,
            v1 /*:: as any*/,
            v2 /*:: as any*/,
            {
              args: null,
              kind: "FragmentSpread",
              name: "TopBar_viewer",
            },
            {
              args: null,
              kind: "FragmentSpread",
              name: "ThemeSync_viewer",
            },
            {
              args: null,
              kind: "FragmentSpread",
              name: "UsersPage_viewer",
            },
            {
              args: null,
              kind: "FragmentSpread",
              name: "DashboardPage_viewer",
            },
            {
              args: null,
              kind: "FragmentSpread",
              name: "SettingsPage_viewer",
            },
            {
              args: null,
              kind: "FragmentSpread",
              name: "TokensPage_viewer",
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
      name: "activeUserQuery",
      selections: [
        {
          alias: null,
          args: null,
          concreteType: "Viewer",
          kind: "LinkedField",
          name: "viewer",
          plural: false,
          selections: [
            v0 /*:: as any*/,
            v1 /*:: as any*/,
            v2 /*:: as any*/,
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
              name: "hasLocalPassword",
              storageKey: null,
            },
            {
              alias: null,
              args: null,
              kind: "ScalarField",
              name: "themePreference",
              storageKey: null,
            },
          ],
          storageKey: null,
        },
      ],
    },
    params: {
      id: "ea4a3e7e32532addcb1c5e9c52a44d416d7f9c42e4eb6d867bab60bda40065fc",
      metadata: {},
      name: "activeUserQuery",
      operationKind: "query",
      text: null,
    },
  };
})();

(node as any).hash = "ca57494174f9d0c1c285bc59c700170f";

export default node;
