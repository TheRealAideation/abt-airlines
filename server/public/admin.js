'use strict';
const $ = (id) => document.getElementById(id);
const errors = {
  badAddress: 'That isn’t a valid Ethereum address. Copy it again from your wallet.',
  wrongCode: 'That setup code is wrong.',
  codeUsed: 'That setup code has already been used. To replace the passkey, set a new SETUP_CODE on the server first.',
  noSetupCode: 'The server has no setup code yet. Set SETUP_CODE, with at least 24 characters.',
  noOwner: 'Create a passkey first, under Set up this page.',
  passkeyRefused: 'That passkey wasn’t accepted. Nothing was changed.',
  expired: 'That took too long, or the address was changed elsewhere. Try again.',
  cancelled: 'The passkey request was closed. Nothing was changed.',
  exists: 'This device couldn’t create a passkey. Try another device or browser.',
  offline: 'Couldn’t reach the server. Check your connection and try again.',
};
const bytes = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const fail = (code) => Object.assign(new Error(code), { code });

function say(text, error = false) {
  $('msg').hidden = !text;
  $('msg').textContent = text;
  $('msg').className = error ? 'msg error' : 'msg';
}
async function call(path, body) {
  let r;
  try { r = await fetch(path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw fail('offline'); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw fail(data.error);
  return data;
}
async function show() {
  const { address, changedAt, hasOwner } = await call('/config');
  $('current').textContent = address ?? 'No address yet. The checkout can’t take payments until you add one.';
  $('changed').textContent = changedAt ? `Last changed ${new Date(changedAt).toLocaleString()}` : '';
  $('change').hidden = !hasOwner;
  $('setup').open = !hasOwner;
  $('setup-title').textContent = hasOwner ? 'Replace the passkey' : 'Set up this page';
  if (hasOwner) $('setup-note').textContent = 'Lost the device? Set a new setup code on the server, then enter it here. The old passkey stops working.';
}
const passkeyError = (e) => fail(e.name === 'NotAllowedError' || e.name === 'AbortError' ? 'cancelled' : 'exists');

function onSubmit(form, work) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const buttons = document.querySelectorAll('button');
    buttons.forEach((b) => { b.disabled = true; });
    say('');
    try { const done = await work(); await show(); say(done); } catch (err) { say(errors[err.code] ?? 'Something went wrong. Nothing was changed.', true); }
    buttons.forEach((b) => { b.disabled = false; });
  });
}

onSubmit($('enroll'), async () => {
  const code = $('code').value;
  const { options, expires } = await call('/api/enroll/start', { code });
  const c = await navigator.credentials.create({ publicKey: { ...options, challenge: bytes(options.challenge), user: { ...options.user, id: bytes(options.user.id) } } }).catch((e) => { throw passkeyError(e); });
  await call('/api/enroll/finish', { code, expires, response: {
    id: c.id, rawId: b64(c.rawId), type: c.type, clientExtensionResults: {},
    response: { clientDataJSON: b64(c.response.clientDataJSON), attestationObject: b64(c.response.attestationObject) },
  } });
  $('code').value = '';
  return 'Passkey created. Only it can change the address now.';
});

onSubmit($('change'), async () => {
  const start = await call('/api/change/start', { address: $('address').value.trim() });
  if (!confirm(`Send all payments to this address?\n\n${start.address}`)) throw fail('cancelled');
  const { options } = start;
  const c = await navigator.credentials.get({ publicKey: { ...options, challenge: bytes(options.challenge), allowCredentials: options.allowCredentials.map((a) => ({ ...a, id: bytes(a.id) })) } }).catch((e) => { throw passkeyError(e); });
  await call('/api/change/finish', { address: start.address, expires: start.expires, response: {
    id: c.id, rawId: b64(c.rawId), type: c.type, clientExtensionResults: {},
    response: { clientDataJSON: b64(c.response.clientDataJSON), authenticatorData: b64(c.response.authenticatorData), signature: b64(c.response.signature) },
  } });
  $('address').value = '';
  return 'Address saved. New payments go there.';
});

show().catch((e) => { $('current').textContent = 'Unavailable'; say(errors[e.code] ?? 'Something went wrong. Reload the page.', true); });
