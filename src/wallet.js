// Wallet access for the checkout. Bundled to js/wallet.bundle.js (npm run build).
// Two kinds of wallet are supported:
//   - a browser wallet (MetaMask or any other extension that sets window.ethereum)
//   - a Ledger device, over USB, through WebHID
import { JsonRpcProvider, Transaction, Signature, getAddress, toBeHex, formatEther } from 'ethers';
import TransportWebHID from '@ledgerhq/hw-transport-webhid';
import Eth from '@ledgerhq/hw-app-eth';

// Payments run on Sepolia, Ethereum's test network, where ETH has no value.
export const network = {
  chainId: 11155111,
  name: 'Sepolia',
  rpc: 'https://ethereum-sepolia-rpc.publicnode.com',
  explorer: 'https://sepolia.etherscan.io',
};

let provider;
const rpc = () => (provider ??= new JsonRpcProvider(network.rpc, network.chainId, { staticNetwork: true }));

// Errors carry a code; the page turns codes into text in the visitor's language.
const fail = (code, cause) => Object.assign(new Error(code), { code, cause });

export const hasBrowserWallet = () => Boolean(window.ethereum);
export const hasLedgerSupport = () => Boolean(navigator.hid) && window.isSecureContext;
export const balanceOf = (address) => rpc().getBalance(address);
export { formatEther, getAddress };

async function waitFor(hash) {
  const receipt = await rpc().waitForTransaction(hash, 1, 180000);
  if (receipt && receipt.status === 0) throw fail('reverted');
  return receipt;
}
export { waitFor as waitForReceipt };

/* ---------- Browser wallet ---------- */

function browserError(e) {
  if (e?.code === 4001 || e?.code === 'ACTION_REJECTED') return fail('rejected', e);
  if (e?.code === -32002) return fail('walletPending', e);
  return e?.code && typeof e.code === 'string' ? e : fail('walletFailed', e);
}

async function useNetwork(eth) {
  const chainId = toBeHex(network.chainId).replace(/^0x0+/, '0x');
  if (parseInt(await eth.request({ method: 'eth_chainId' }), 16) === network.chainId) return;
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
  } catch (e) {
    if (e.code !== 4902 && e?.data?.originalError?.code !== 4902) throw e;
    await eth.request({
      method: 'wallet_addEthereumChain',
      params: [{
        chainId, chainName: network.name, rpcUrls: [network.rpc], blockExplorerUrls: [network.explorer],
        nativeCurrency: { name: 'Sepolia ETH', symbol: 'ETH', decimals: 18 },
      }],
    });
  }
  // Never continue on a network other than the one configured above.
  if (parseInt(await eth.request({ method: 'eth_chainId' }), 16) !== network.chainId) throw fail('wrongNetwork');
}

export async function connectBrowserWallet() {
  const eth = window.ethereum;
  if (!eth) throw fail('noBrowserWallet');
  try {
    const [account] = await eth.request({ method: 'eth_requestAccounts' });
    if (!account) throw fail('rejected');
    const address = getAddress(account);
    return {
      kind: 'browser',
      address,
      async send(to, wei) {
        try {
          await useNetwork(eth);
          return await eth.request({
            method: 'eth_sendTransaction',
            params: [{ from: address, to: getAddress(to), value: '0x' + wei.toString(16) }],
          });
        } catch (e) { throw browserError(e); }
      },
    };
  } catch (e) { throw browserError(e); }
}

export function onBrowserAccountChange(callback) {
  window.ethereum?.on?.('accountsChanged', callback);
}

/* ---------- Ledger ---------- */

function ledgerError(e) {
  if (typeof e?.code === 'string' && !e.statusCode) return e;
  const status = e?.statusCode;
  if (status === 0x6985 || status === 0x5501 || e?.name === 'UserRefusedOnDevice') return fail('rejected', e);
  if (status === 0x5515 || status === 0x6b0c || e?.name === 'LockedDeviceError') return fail('ledgerLocked', e);
  if ([0x6d00, 0x6d02, 0x6e00, 0x6e01, 0x6511, 0x650f].includes(status)) return fail('ledgerApp', e);
  if (e?.name === 'TransportOpenUserCancelled') return fail('ledgerNotChosen', e);
  if (/Disconnected/.test(e?.name)) return fail('ledgerUnplugged', e);
  if (e?.name === 'InvalidStateError' || e?.name === 'NotAllowedError') return fail('ledgerBusy', e);
  return fail('ledgerFailed', e);
}

// One transport per operation, always closed, so Ledger's own app can use the device afterwards.
async function withLedger(work) {
  if (!hasLedgerSupport()) throw fail('ledgerUnsupported');
  let transport;
  try {
    transport = await TransportWebHID.openConnected();
    if (!transport) {
      const [device] = await navigator.hid.requestDevice({ filters: [{ vendorId: 0x2c97 }] });
      if (!device) throw fail('ledgerNotChosen');
      transport = await TransportWebHID.open(device);
    }
    return await work(new Eth(transport));
  } catch (e) {
    throw ledgerError(e);
  } finally {
    await transport?.close().catch(() => {});
  }
}

// Ledger's own account layout: account n lives at 44'/60'/n'/0/0.
const pathFor = (index) => `44'/60'/${index}'/0/0`;

export const listLedgerAccounts = (count = 5) => withLedger(async (eth) => {
  const accounts = [];
  for (let index = 0; index < count; index++) {
    const path = pathFor(index);
    accounts.push({ index, path, address: getAddress((await eth.getAddress(path)).address) });
  }
  return accounts;
});

export function useLedgerAccount({ path, address }) {
  return {
    kind: 'ledger',
    address,
    async send(to, wei) {
      const p = rpc();
      let nonce, fees, balance;
      try {
        [nonce, fees, balance] = await Promise.all([
          p.getTransactionCount(address, 'pending'), p.getFeeData(), p.getBalance(address),
        ]);
      } catch (e) { throw fail('networkDown', e); }
      const gasLimit = 21000n;
      if (balance < wei + gasLimit * fees.maxFeePerGas) throw fail('insufficientFunds');

      const tx = Transaction.from({
        type: 2, chainId: network.chainId, nonce, to: getAddress(to), value: wei, gasLimit,
        maxFeePerGas: fees.maxFeePerGas, maxPriorityFeePerGas: fees.maxPriorityFeePerGas,
      });

      await withLedger(async (eth) => {
        // A different device or recovery phrase would sign for another account.
        if (getAddress((await eth.getAddress(path)).address) !== address) throw fail('ledgerMismatch');
        const nothingToResolve = { domains: [], plugin: [], externalPlugin: [], nfts: [], erc20Tokens: [] };
        const { v, r, s } = await eth.signTransaction(path, tx.unsignedSerialized.slice(2), nothingToResolve);
        const parity = parseInt(v, 16);
        tx.signature = Signature.from({ r: '0x' + r, s: '0x' + s, yParity: parity > 1 ? (parity + 1) % 2 : parity });
      });
      if (tx.from !== address) throw fail('ledgerMismatch');

      try {
        await p.broadcastTransaction(tx.serialized);
      } catch (e) {
        // The network may have accepted it even though the reply was lost.
        const seen = await p.getTransaction(tx.hash).catch(() => null);
        if (!seen) throw Object.assign(fail('broadcastFailed', e), { hash: tx.hash });
      }
      return tx.hash;
    },
  };
}
