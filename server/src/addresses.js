// Checks an address, checksum included, and returns it in its standard form.
// Bitcoin and Zcash addresses must belong to their test networks: the site takes no real money yet.
import { getAddress } from 'ethers/address';
import { bech32, bech32m, createBase58check } from '@scure/base';
import { sha256 } from '@noble/hashes/sha2.js';

const base58 = createBase58check(sha256);
const bad = (code) => { throw Object.assign(new Error(code), { code }); };

function decodeBase58(value, prefixes, length) {
  const bytes = base58.decode(value);
  if (bytes.length !== length || !prefixes.some((p) => p.every((b, i) => bytes[i] === b))) bad('badAddress');
  return value;
}

function bitcoin(value) {
  if (/^(bc1|[13])/i.test(value)) bad('realNetwork');
  if (!/^tb1/i.test(value)) return decodeBase58(value, [[0x6f], [0xc4]], 21);
  const address = value.toLowerCase();
  const version = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'.indexOf(address[3]);
  const coder = version === 0 ? bech32 : bech32m;
  const { prefix, words } = coder.decode(address);
  const size = coder.fromWords(words.slice(1)).length;
  if (prefix !== 'tb' || !(version === 0 ? size === 20 || size === 32 : version === 1 && size === 32)) bad('badAddress');
  return address;
}

function zcash(value) {
  if (/^(u1|t[13]|zs1|tex1)/i.test(value)) bad('realNetwork');
  if (!/^utest1/i.test(value)) return decodeBase58(value, [[0x1d, 0x25], [0x1c, 0xba]], 22);
  const address = value.toLowerCase();
  if (bech32m.decode(address, false).prefix !== 'utest') bad('badAddress');
  return address;
}

function ethereum(value) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(value) || /^0x0{40}$/.test(value)) bad('badAddress');
  return getAddress(value);
}

const readers = { eth: ethereum, btc: bitcoin, zec: zcash };
export const currencies = Object.keys(readers);

export function readAddress(currency, value) {
  if (!currencies.includes(currency)) bad('badRequest');
  if (typeof value !== 'string' || value.length > 512) bad('badAddress');
  try { return readers[currency](value); } catch (e) { return bad(e.code === 'realNetwork' ? e.code : 'badAddress'); }
}
