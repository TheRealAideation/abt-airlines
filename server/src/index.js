// Holds the wallet addresses that receive payments, one per currency. Anyone can read them;
// changing one needs the owner's passkey, which signs that exact currency and address. There are no passwords
// or sign-in sessions, so there is nothing to steal and reuse.
import { DurableObject } from 'cloudflare:workers';
import { verifyRegistrationResponse, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { currencies, readAddress } from './addresses.js';

const MINUTES = 5 * 60 * 1000;
const MIN_CODE_LENGTH = 24;

const text = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const unb64 = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const sha256 = async (s) => b64(await crypto.subtle.digest('SHA-256', text.encode(s)));

class Refused extends Error {
  constructor(code, status = 400) { super(code); this.code = code; this.status = status; }
}
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });

export default {
  fetch: (request, env) => env.SETTINGS.get(env.SETTINGS.idFromName('main')).fetch(request),
};

// A single instance keeps all the state, so two changes can never overlap.
export class Settings extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.kv = ctx.storage.kv;
    if (!this.kv.get('key')) this.kv.put('key', b64(crypto.getRandomValues(new Uint8Array(32))));
  }

  // `addresses` maps a currency to { address, changedAt }.
  get state() { return this.kv.get('state') ?? { version: 0, addresses: {}, passkey: null, usedCode: null }; }

  async fetch(request) {
    const url = new URL(request.url);
    try {
      if (request.method === 'GET' && url.pathname === '/config') {
        const { addresses = {}, passkey } = this.state;
        return json({ hasOwner: Boolean(passkey), addresses: Object.fromEntries(currencies.map((c) => [c, addresses[c] ?? null])) }, 200, { 'Access-Control-Allow-Origin': '*' });
      }
      const work = request.method === 'POST' && {
        '/api/enroll/start': this.enrollStart, '/api/enroll/finish': this.enrollFinish,
        '/api/change/start': this.changeStart, '/api/change/finish': this.changeFinish,
      }[url.pathname];
      if (!work) throw new Refused('notFound', 404);
      if (request.headers.get('Origin') !== url.origin) throw new Refused('wrongOrigin', 403);
      const raw = await request.text();
      if (raw.length > 20000) throw new Refused('badRequest', 413);
      let body;
      try { body = JSON.parse(raw); } catch { throw new Refused('badRequest'); }
      if (!body || typeof body !== 'object') throw new Refused('badRequest');
      return json(await work.call(this, body, url));
    } catch (e) {
      if (e instanceof Refused) return json({ error: e.code }, e.status);
      console.error(e);
      return json({ error: 'serverError' }, 500);
    }
  }

  // The challenge a passkey signs. It covers the action, its subject (the currency and new address),
  // an expiry and the state version. Every change raises the version, so none works twice.
  async challenge(action, subject, expires, version) {
    const key = await crypto.subtle.importKey('raw', unb64(this.kv.get('key')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return b64(await crypto.subtle.sign('HMAC', key, text.encode(JSON.stringify([action, subject, expires, version]))));
  }

  checkExpiry(expires) {
    if (!Number.isSafeInteger(expires) || expires < Date.now() || expires > Date.now() + MINUTES) throw new Refused('expired');
  }

  /* ---------- Owner's passkey: added with the one-time setup code ---------- */

  async checkCode(code) {
    const expected = this.env.SETUP_CODE;
    if (typeof expected !== 'string' || expected.length < MIN_CODE_LENGTH) throw new Refused('noSetupCode', 503);
    if (typeof code !== 'string') throw new Refused('wrongCode', 403);
    // Comparing hashes keeps the timing independent of how much of the code matches.
    const [given, wanted] = await Promise.all([sha256(code), sha256(expected)]);
    if (given !== wanted) throw new Refused('wrongCode', 403);
    if (this.state.usedCode === wanted) throw new Refused('codeUsed', 403);
    return wanted;
  }

  async enrollStart({ code }, url) {
    const hash = await this.checkCode(code);
    const expires = Date.now() + MINUTES;
    return {
      expires,
      options: {
        challenge: await this.challenge('enroll', hash, expires, this.state.version),
        rp: { id: url.hostname, name: 'AB&T Airlines wallet settings' },
        user: { id: b64(crypto.getRandomValues(new Uint8Array(16))), name: 'owner', displayName: 'AB&T owner' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
        attestation: 'none', timeout: MINUTES,
      },
    };
  }

  async enrollFinish({ code, expires, response }, url) {
    const hash = await this.checkCode(code);
    this.checkExpiry(expires);
    const { version } = this.state;
    const expectedChallenge = await this.challenge('enroll', hash, expires, version);
    const result = await verifyRegistrationResponse({
      response, expectedChallenge, expectedOrigin: url.origin, expectedRPID: url.hostname, requireUserVerification: true, supportedAlgorithmIDs: [-7, -257],
    }).catch(() => null);
    if (!result?.verified) throw new Refused('passkeyRefused', 403);
    const { id, publicKey, counter } = result.registrationInfo.credential;
    // A new setup code replaces the previous passkey, for a lost or stolen device.
    this.save(version, { passkey: { id, publicKey: b64(publicKey), counter }, usedCode: hash });
    return { ok: true };
  }

  /* ---------- Changing an address ---------- */

  readChange({ currency, address }) {
    try { return { currency, address: readAddress(currency, address) }; } catch (e) { throw new Refused(e.code); }
  }

  async changeStart(body, url) {
    const { currency, address } = this.readChange(body);
    const { passkey, version } = this.state;
    if (!passkey) throw new Refused('noOwner', 409);
    const expires = Date.now() + MINUTES;
    return {
      currency, address, expires,
      options: {
        challenge: await this.challenge('change', [currency, address], expires, version), rpId: url.hostname,
        allowCredentials: [{ type: 'public-key', id: passkey.id }], userVerification: 'required', timeout: MINUTES,
      },
    };
  }

  async changeFinish(body, url) {
    const { currency, address } = this.readChange(body);
    const { expires, response } = body;
    this.checkExpiry(expires);
    const { passkey, version, addresses } = this.state;
    if (!passkey) throw new Refused('noOwner', 409);
    if (response?.id !== passkey.id) throw new Refused('passkeyRefused', 403);
    const expectedChallenge = await this.challenge('change', [currency, address], expires, version);
    const result = await verifyAuthenticationResponse({
      response, expectedChallenge, expectedOrigin: url.origin, expectedRPID: url.hostname, requireUserVerification: true,
      credential: { id: passkey.id, publicKey: unb64(passkey.publicKey), counter: passkey.counter },
    }).catch(() => null);
    if (!result?.verified) throw new Refused('passkeyRefused', 403);
    this.save(version, {
      addresses: { ...addresses, [currency]: { address, changedAt: new Date().toISOString() } },
      passkey: { ...passkey, counter: result.authenticationInfo.newCounter },
    });
    return { ok: true };
  }

  // Nothing here waits, so no other request can slip in between the check and the write.
  save(expectedVersion, changes) {
    const now = this.state;
    if (now.version !== expectedVersion) throw new Refused('expired', 409);
    this.kv.put('state', { ...now, ...changes, version: now.version + 1 });
  }
}
