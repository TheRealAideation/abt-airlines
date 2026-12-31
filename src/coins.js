// Bitcoin and Zcash payments, on their test networks. Bundled to js/coins.bundle.js.
// The visitor pays from a wallet of their own, by QR code or by copying the details.
import encodeQR from 'qr';

const WINDOW = 2 * 3600; // seconds of clock difference to allow for when matching a payment
const getJson = async (url) => {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`${new URL(url).hostname} ${r.status}`);
  return r.json();
};

const BTC = 'https://mempool.space/testnet4';
const ZEC = 'https://api.testnet.cipherscan.app/api';

export const coins = {
  btc: {
    name: 'Bitcoin', unit: 'tBTC', scheme: 'bitcoin',
    perDollar: 10n, // preview rate, in units of 0.00000001: $1 = 0.0000001 tBTC
    testAddress: /^(tb1[a-z0-9]{8,87}|[mn2][1-9A-HJ-NP-Za-km-z]{25,39})$/,
    explorer: (id) => `${BTC}/tx/${id}`,
    faucet: `${BTC}/faucet`,
    async find({ address, units, started }) {
      const tx = (await getJson(`${BTC}/api/address/${address}/txs`)).find((t) => (!t.status.confirmed || t.status.block_time >= started - WINDOW)
        && t.vout.some((o) => o.scriptpubkey_address === address && BigInt(o.value) === units));
      return tx ? { id: tx.txid, confirmed: tx.status.confirmed } : null;
    },
  },
  zec: {
    name: 'Zcash', unit: 'TAZ', scheme: 'zcash',
    perDollar: 10000n, // $1 = 0.0001 TAZ
    testAddress: /^(utest1[a-z0-9]{20,500}|t[m2][1-9A-HJ-NP-Za-km-z]{33})$/,
    explorer: (id) => `https://testnet.cipherscan.app/tx/${id}`,
    async find({ address, units, started }) {
      const tx = ((await getJson(`${ZEC}/address/${address}`)).transactions ?? []).find((t) => BigInt(t.netChange) === units && (!t.blockHeight || Number(t.blockTime) >= started - WINDOW));
      return tx ? { id: tx.txid, confirmed: Boolean(tx.blockHeight) } : null;
    },
  },
};

export const isTestAddress = (coin, address) => typeof address === 'string' && coins[coin].testAddress.test(address);
export const isShielded = (address) => address.startsWith('utest1');

export const format = (units) => {
  const s = units.toString().padStart(9, '0');
  return `${s.slice(0, -8)}.${s.slice(-8)}`.replace(/\.?0+$/, '');
};

export const price = (coin, dollars) => BigInt(dollars) * coins[coin].perDollar;

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

// Everyone pays the same address, so a few extra units make each amount recognizable.
// Shielded payments can't be looked up; those carry the reference in their private memo.
export function createRequest(coin, address, dollars) {
  const random = crypto.getRandomValues(new Uint32Array(7));
  const shielded = coin === 'zec' && isShielded(address);
  const reference = `ABT-${[...random.slice(1)].map((n) => LETTERS[n % LETTERS.length]).join('')}`;
  const units = price(coin, dollars) + (shielded ? 0n : BigInt(1 + (random[0] % 999)));
  const query = [`amount=${format(units)}`, `label=${encodeURIComponent('AB&T Airlines')}`];
  if (shielded) query.push(`memo=${btoa(reference).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`);
  return { coin, address, dollars, units, shielded, reference, started: Math.floor(Date.now() / 1000), uri: `${coins[coin].scheme}:${address}?${query.join('&')}` };
}

export function qrSvg(text) {
  const rows = encodeQR(text, 'raw', { ecc: 'medium', border: 1 });
  const path = rows.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('');
  return `<svg viewBox="-3 -3 ${rows.length + 6} ${rows.length + 6}" shape-rendering="crispEdges" aria-hidden="true"><path fill="#fff" d="M-3-3h${rows.length + 6}v${rows.length + 6}h-${rows.length + 6}z"/><path fill="#0a2547" d="${path}"/></svg>`;
}
