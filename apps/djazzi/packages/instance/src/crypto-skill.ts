export const CRYPTO_SERVER_NAME = 'djazzi-crypto';
export const CRYPTO_SKILL_DIR = 'djazzi-crypto';

// Tells the agent the crypto server exists and what it must never do
// (22/12/2026). Djazzi reads and warns; it does not move money nor advise.
export const CRYPTO_SKILL = `---
name: Crypto
description: Follow crypto wallets by their public address (Tron, Solana, Base, Ethereum, Celo, Stellar, Bitcoin; USDT and USDC) with their value in F CFA, tell what came in or went out, and check an address, a token or an offer for scams before sending money. Load whenever the user mentions crypto, a wallet, USDT, USDC, bitcoin, a blockchain address, or an investment offer paid in crypto.
tools: [listMcpTools, executeMcpTool]
---

# Crypto

Tools run on the \`${CRYPTO_SERVER_NAME}\` MCP server, through \`executeMcpTool\`. It only reads public blockchains.

## Never
- Never ask for, accept or repeat a recovery phrase or a private key. If the user sends one, say their funds are exposed and that they should move them to a new wallet now.
- Never send, sign, swap, buy or sell, and never write a script that would do it with the user's key. The user does it in their own wallet.
- Never advise what to buy, sell or hold, nor predict a price.
- Never say an address or an offer is safe. The most you can say is that no warning sign was found.
- Never fill a missing figure. If \`complete\` is false, say which network or price is missing and that the total is partial.

## Follow
1. \`wallets\` with \`add\` and the public address; the network is recognized. Following an address needs no key.
2. \`balances\` gives amounts, F CFA values and \`changed\` since the last look. Give the total first, then each line, then the source and time of the prices. \`changed\` is a difference between two looks, not a list of transfers.
3. To be told when money moves, or a weekly summary, offer a routine that calls \`balances\` and writes only if \`changed\` is not empty.

## Check before sending
1. \`check_address\` with the address, and the \`network\` when the user knows it.
2. Give the verdict in the first sentence: \`stop\`: do not send, and why. \`caution\`: what to confirm first. \`incomplete\`: what could not be verified. \`no_warning_sign\`: nothing found, which is not a proof.
3. Advise confirming the address by another channel (a call), then a very small first transfer on the right network.

## Judge an offer
Say plainly it looks like a scam when it promises a guaranteed or very high return, pays for recruiting, asks for a deposit to unlock a withdrawal, presses to act now, comes from a stranger met online or a "support" agent, or asks for a recovery phrase or remote access. Name the signs you see in what the user sent; do not invent others.

A transfer cannot be taken back. If the user was already scammed: stop paying, keep the messages and transaction ids, tell the exchange used and the police. Anyone who promises to recover the money for a fee is a second scam.
`;
