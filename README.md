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
| `src/walletconnect.js` | Connection to Ledger's desktop app |
| `js/*.bundle.js` | Built from `src/`; don't edit by hand |
| `server/` | Server where the owner sets the receiving wallet address |
| `js/land.js` | Coastlines for the map (Natural Earth, public domain) |

After changing anything in `src/`, rebuild the bundles and commit them:

    npm install
    npm run build

Before committing any change to CSS or JavaScript, run `npm run stamp`. It updates the version in each file's address, so visitors never get a mix of old and new files.

## Payments

Payments use Sepolia, an Ethereum test network, so the ETH has no value. The network is set in one place, at the top of `src/wallet.js`. The preview exchange rate is at the top of `js/app.js`. The receiving address comes from the [wallet settings server](server/README.md) once `WALLET_SETTINGS_URL` is set there; until then it is `DEFAULT_RECIPIENT`.

There are two ways to pay with a Ledger:

- **By USB**, in Chrome, Edge or Opera on a computer. Unlock the device, open the Ethereum app, and close Ledger's desktop app.
- **Through Ledger's desktop app**, in any browser, using WalletConnect. Any Ethereum account can connect; paying needs an Ethereum Sepolia account, because the site never requests real ETH. The WalletConnect project ID is at the top of `js/app.js`; its allowed domains are managed at https://dashboard.reown.com.

## Messages

The contact and jet request forms are emailed through [Web3Forms](https://web3forms.com). `WEB3FORMS_ACCESS_KEY`, at the top of `js/app.js`, decides which inbox receives them. The key is public by design; the inbox address stays in the Web3Forms account.

## Photos

Aircraft photos come from Wikimedia Commons, cropped and resized. Authors and licenses are listed under "Photo credits" in the site footer; keep that list in step with `img/`.
