/**
 * @generated SignedSource<<243f4bbdec0d737f883beb6c61edef01>>
 * @relayHash 2a7b47b50d74f425667338e1c4026bf0
 * @lightSyntaxTransform
 */

/* tslint:disable */
/* eslint-disable */
// @ts-nocheck

// @relayRequestID ba5a74e3cd78e01179aff22224c438e51f3217a9fc373296888fa34ea6809fb9

import { ConcreteRequest } from "relay-runtime";
export type ChangeOwnPasswordInput = {
  currentPassword: string;
  newPassword: string;
};
export type accountPasswordMutation$variables = {
  input: ChangeOwnPasswordInput;
};
export type accountPasswordMutation$data = {
  readonly changeOwnPassword:
    | {
        readonly __typename: "AuthBusy";
        readonly message: string;
      }
    | {
        readonly __typename: "PasswordChangeRefused";
        readonly message: string;
      }
    | {
        readonly __typename: "PasswordChanged";
        readonly changed: boolean;
      }
    | {
        // This will never be '%other', but we need some
        // value in case none of the concrete values match.
        readonly __typename: "%other";
      };
};
export type accountPasswordMutation = {
  response: accountPasswordMutation$data;
  variables: accountPasswordMutation$variables;
};

const node: ConcreteRequest = (function () {
  var v0 = [
      {
        defaultValue: null,
        kind: "LocalArgument",
        name: "input",
      },
    ],
    v1 = [
      {
        alias: null,
        args: null,
        kind: "ScalarField",
        name: "message",
        storageKey: null,
      },
    ],
    v2 = [
      {
        alias: null,
        args: [
          {
            kind: "Variable",
            name: "input",
            variableName: "input",
          },
        ],
        concreteType: null,
        kind: "LinkedField",
        name: "changeOwnPassword",
        plural: false,
        selections: [
          {
            alias: null,
            args: null,
            kind: "ScalarField",
            name: "__typename",
            storageKey: null,
          },
          {
            kind: "InlineFragment",
            selections: [
              {
                alias: null,
                args: null,
                kind: "ScalarField",
                name: "changed",
                storageKey: null,
              },
            ],
            type: "PasswordChanged",
            abstractKey: null,
          },
          {
            kind: "InlineFragment",
            selections: v1 /*:: as any*/,
            type: "PasswordChangeRefused",
            abstractKey: null,
          },
          {
            kind: "InlineFragment",
            selections: v1 /*:: as any*/,
            type: "AuthBusy",
            abstractKey: null,
          },
        ],
        storageKey: null,
      },
    ];
  return {
    fragment: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Fragment",
      metadata: null,
      name: "accountPasswordMutation",
      selections: v2 /*:: as any*/,
      type: "Mutation",
      abstractKey: null,
    },
    kind: "Request",
    operation: {
      argumentDefinitions: v0 /*:: as any*/,
      kind: "Operation",
      name: "accountPasswordMutation",
      selections: v2 /*:: as any*/,
    },
    params: {
      id: "ba5a74e3cd78e01179aff22224c438e51f3217a9fc373296888fa34ea6809fb9",
      metadata: {},
      name: "accountPasswordMutation",
      operationKind: "mutation",
      text: null,
    },
  };
})();

(node as any).hash = "9a691bafd449672cc49983741c44b101";

export default node;
