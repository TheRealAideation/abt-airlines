# AB&T Airlines

The AB&T Airlines website, by Addison and Tommy, from Boyer, LLC, the company behind [Aideation](https://therealaideation.github.io/aideation-platform/): flight schedule, private jet charter, route map and a crypto checkout, in English and Italian. The site is under construction: bookings aren't open, and no tickets are sold yet.

Live site: https://therealaideation.github.io/abt-airlines/

## Run it locally

Serve the folder over HTTP and open the address it prints:

    npx serve .

Wallets need HTTPS or `localhost`; opening `index.html` directly from disk is not enough.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page |
| `css/` | Styles, by atomic design layer: Material 3 tokens, atoms, molecules, organisms, templates |
| `js/app.js` | Flights, jets, map and checkout |
| `js/i18n.js` | Italian text, and script text in both languages |
| `src/wallet.js` | Wallet code: MetaMask and Ledger |
| `src/coins.js` | Bitcoin and Zcash payment requests |
| `src/walletconnect.js` | Connection to Ledger's desktop app |
| `js/*.bundle.js` | Built from `src/`; don't edit by hand |
| `server/` | Server where the owner sets the receiving wallet address |
| `js/land.js` | Coastlines for the map (Natural Earth, public domain) |

After changing anything in `src/`, rebuild the bundles and commit them:

    npm install
    npm run build

Before committing any change to CSS or JavaScript, run `npm run stamp`. It updates the version in each file's address, so visitors never get a mix of old and new files.

## Payments

Every payment uses a test network, so the coins have no value: Sepolia for Ethereum, Testnet4 for Bitcoin, and Zcash's testnet. Preview rates are at the top of `js/app.js` and in `src/coins.js`.

The receiving addresses come from the [wallet settings server](server/README.md) at `WALLET_SETTINGS_URL`, in `js/app.js`. Bitcoin and Zcash show as opening soon until they have an address there.

Bitcoin and Zcash payments are made by QR code from the visitor's own wallet. Each request has a slightly different amount, and the page looks for exactly that amount, through mempool.space for Bitcoin and Cipherscan for transparent Zcash addresses. Shielded Zcash payments can't be seen from outside, so the visitor confirms those and the reference in the memo identifies them in the owner's wallet. These checks run in the visitor's browser: before real tickets are sold, a server must confirm payments.

There are two ways to pay in Ethereum with a Ledger:

- **By USB**, in Chrome, Edge or Opera on a computer. Unlock the device, open the Ethereum app, and close Ledger's desktop app.
- **Through Ledger's desktop app**, in any browser, using WalletConnect. Any Ethereum account can connect; paying needs an Ethereum Sepolia account, because the site never requests real ETH. The WalletConnect project ID is at the top of `js/app.js`; its allowed domains are managed at https://dashboard.reown.com.

## Messages

The contact and jet request forms are emailed through [Web3Forms](https://web3forms.com). `WEB3FORMS_ACCESS_KEY`, at the top of `js/app.js`, decides which inbox receives them. The key is public by design; the inbox address stays in the Web3Forms account.

## Photos

Aircraft photos come from Wikimedia Commons, cropped and resized. Authors and licenses are listed under "Photo credits" in the site footer; keep that list in step with `img/`.
