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
| `index.html`, `css/site.css` | Page and styles |
| `js/app.js` | Flights, jets, map and checkout |
| `js/i18n.js` | Italian text, and script text in both languages |
| `src/wallet.js` | Wallet code: MetaMask and Ledger |
| `js/wallet.bundle.js` | Built from `src/wallet.js`; don't edit by hand |
| `js/land.js` | Coastlines for the map (Natural Earth, public domain) |

After changing `src/wallet.js`, rebuild the bundle and commit it:

    npm install
    npm run build

## Payments

Payments use Sepolia, an Ethereum test network, so the ETH has no value. The network is set in one place, at the top of `src/wallet.js`. The receiving address and preview exchange rate are at the top of `js/app.js`.

To pay with a Ledger you need Chrome, Edge or Opera on a computer. Connect by USB, unlock the device, open the Ethereum app, and close Ledger's desktop app.

## Photos

Aircraft photos come from Wikimedia Commons, cropped and resized. Authors and licenses are listed under "Photo credits" in the site footer; keep that list in step with `img/`.
