# VoteChain operations

This document covers role handover and key rotation. It does not change any contract or network.

## Roles

| Role | Held by | Can do |
| --- | --- | --- |
| `DEFAULT_ADMIN_ROLE` | Deployer account at deployment | Grant and revoke every role, manage any election |
| `ELECTION_ADMIN_ROLE` | Organisers | Create elections, and manage the elections they created while they still hold this role |

## Before any public deployment

1. Deploy a multisig wallet (for example a Safe) with at least 3 signers and a threshold of 2.
2. Grant `DEFAULT_ADMIN_ROLE` to the multisig address with `grantRole`.
3. Confirm with `hasRole(DEFAULT_ADMIN_ROLE, multisig)` that the grant took effect.
4. From the multisig, test one `grantRole` and one `revokeRole` call on a throwaway address.
5. Only then call `renounceRole(DEFAULT_ADMIN_ROLE, deployer)` from the deployer account.
6. Confirm `hasRole(DEFAULT_ADMIN_ROLE, deployer)` returns `false`.

Do not renounce the deployer role before step 4 succeeds. If the multisig cannot act, nobody can manage roles.

A timelock in front of the multisig delays admin actions so that the public can react. Add it before mainnet. This is a deployment decision and no code in this repository sets it up.

## Rotating an organiser key

1. Grant `ELECTION_ADMIN_ROLE` to the new address with `grantRole`.
2. Revoke the role from the old address with `revokeRole`.
3. Elections the old address created can then only be managed by `DEFAULT_ADMIN_ROLE`, because a creator must still hold the role.
4. If the old key may be compromised, revoke first and grant second.

## Rotating the admin multisig

1. Grant `DEFAULT_ADMIN_ROLE` to the new multisig.
2. Verify with `hasRole` that the new multisig holds it.
3. Revoke `DEFAULT_ADMIN_ROLE` from the old multisig.

## Secrets

- Keep deployer private keys and RPC keys in `contracts/.env`. The file is ignored by git.
- Never put a key in `frontend/.env`. Variables prefixed with `NEXT_PUBLIC_` are sent to every browser.
- If a key was ever committed or pasted into a chat, treat it as compromised and rotate it.

## Sealed ballots

- The voter's receipt file is the only copy of the reveal salt. The app does not store it in the browser.
- A sealed vote that is not revealed is not counted. The contract has no separate count for unrevealed ballots.

## Adding a public network

1. Deploy with the Hardhat deploy script for that network.
2. Add the chain ID, contract address and deploy block to `frontend/src/contracts/addresses.json`, using the real values from the deployment output.
3. Run `npx hardhat test` on Linux or in WSL before deploying.