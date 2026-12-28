// Connects to Ledger's desktop app (Ledger Wallet, formerly Ledger Live) through WalletConnect.
// Bundled to js/walletconnect.bundle.js and loaded only when a visitor chooses it.
import { SignClient } from '@walletconnect/sign-client';
import { getAddress } from 'ethers';

const fail = (code, cause) => Object.assign(new Error(code), { code, cause });
const MAINNET = 'eip155:1';
const REASON = { code: 6000, message: 'User disconnected.' };
let ready;

function translate(e) {
  if (typeof e?.code === 'string') return e;
  const text = String(e?.message ?? e);
  if (e?.code === 4001 || (e?.code >= 5000 && e?.code <= 5003) || /reject|declin|denied|cancel/i.test(text)) return fail('rejected', e);
  if (/expired/i.test(text)) return fail('appExpired', e);
  if (e?.code >= 5100 && e?.code <= 5104) return fail('appNoSepolia', e);
  return fail('appFailed', e);
}

// Resolves to { uri, approved }. `approved` settles when the visitor answers in Ledger's app.
export async function connectLedgerApp({ projectId, chainId, testOnly, onEnd }) {
  // Accepting regular Ethereum accounts lets visitors connect one they already have.
  // Payments are only ever requested on `chain`, the test network. With `testOnly`,
  // Ledger's app lists only test accounts and offers to create one.
  const chain = `eip155:${chainId}`;
  let client, uri, approval;
  try {
    ready ??= SignClient.init({
      projectId,
      metadata: {
        name: 'AB&T Airlines', description: 'Missoula to Milan, nonstop',
        url: location.origin, icons: [new URL('favicon.svg', location.href).href],
      },
    });
    client = await ready;
    // One wallet at a time: close sessions left from earlier visits.
    await Promise.all(client.session.getAll().map((s) => client.disconnect({ topic: s.topic, reason: REASON }).catch(() => {})));
    ({ uri, approval } = await client.connect({
      optionalNamespaces: { eip155: { chains: testOnly ? [chain] : [MAINNET, chain], methods: ['eth_sendTransaction'], events: ['accountsChanged', 'chainChanged'] } },
    }));
  } catch (e) {
    if (!client) ready = undefined;
    throw fail('appOffline', e);
  }

  const finish = async () => {
    let s;
    try { s = await approval(); } catch (e) { throw translate(e); }
    const close = () => client.disconnect({ topic: s.topic, reason: REASON }).catch(() => {});
    const shared = s.namespaces.eip155?.accounts ?? [];
    const on = (c) => shared.find((a) => a.startsWith(c + ':'));
    const account = on(chain) ?? on(MAINNET);
    if (!account) { close(); throw fail('appNoAccount'); }
    const address = getAddress(account.split(':')[2]);
    const canPay = Boolean(on(chain));
    client.on('session_delete', ({ topic }) => { if (topic === s.topic) onEnd?.(); });
    return {
      kind: 'ledgerApp',
      address,
      close,
      canPay,
      async send(to, wei) {
        if (!canPay) throw fail('appNoSepolia');
        try {
          return await client.request({
            topic: s.topic, chainId: chain,
            request: { method: 'eth_sendTransaction', params: [{ from: address, to: getAddress(to), value: '0x' + wei.toString(16) }] },
          });
        } catch (e) { throw translate(e); }
      },
    };
  };
  return { uri, approved: finish() };
}
