# Wallet settings server

Holds the Ethereum, Bitcoin and Zcash addresses that receive payments. The checkout reads it from `/config`; the owner changes them on the server's home page with a passkey (fingerprint, face or PIN).

It runs on Cloudflare Workers, using one SQLite-backed Durable Object.

## Install

From this folder, with a Cloudflare account:

    npm install
    npx wrangler login
    npx wrangler deploy
    npx wrangler secret put SETUP_CODE

`SETUP_CODE` is a one-time code of at least 24 characters. Generate it with a password manager and never commit it. Then:

1. Open the address that `deploy` printed, enter the setup code and create your passkey.
2. Enter each wallet address and save it with the passkey. Bitcoin (Testnet4) and Zcash addresses must be test network ones.
3. Put the server's address in `WALLET_SETTINGS_URL`, at the top of `../js/app.js`, run `npm run stamp` in the main folder, and publish the site.

## How it stays safe

- Each change is signed by the passkey for that exact currency and address. The signature works once and expires after five minutes.
- The setup code works once. To replace a lost passkey, set a new code with `npx wrangler secret put SETUP_CODE` and create a new passkey; the old one stops working.
- If the server can't be reached the checkout refuses to take a payment. A currency without an address is shown as not open yet; Ethereum uses `DEFAULT_RECIPIENT` until one is saved.
- Anyone who controls the Cloudflare account controls the address, so turn on two-factor sign-in there.

## Run it locally

Put `SETUP_CODE=...` in `.dev.vars`, then `npm run dev`.
