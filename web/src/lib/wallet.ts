import { useEffect, useState } from 'react';

/**
 * Read-only wallet connection through the Wallet Standard (Phantom, Solflare, Backpack …).
 * Token Pulse asks only for the public address: no RPC, no transaction, no signature, nothing saved in the browser.
 */
interface StandardAccount { address: string; chains: readonly string[] }
export interface StandardWallet {
  name: string;
  icon: string;
  chains: readonly string[];
  accounts: readonly StandardAccount[];
  features: Record<string, unknown>;
}
interface ConnectFeature { connect(input?: { silent?: boolean }): Promise<{ accounts: readonly StandardAccount[] }> }
interface DisconnectFeature { disconnect(): Promise<void> }

const registered = new Set<StandardWallet>();
const listeners = new Set<() => void>();
let started = false;

function register(...wallets: StandardWallet[]) {
  for (const wallet of wallets) registered.add(wallet);
  listeners.forEach((listener) => listener());
  return () => { for (const wallet of wallets) registered.delete(wallet); listeners.forEach((listener) => listener()); };
}

/** The Wallet Standard handshake: wallets announce themselves, and the app tells late wallets it is ready. */
function start() {
  if (started || typeof window === 'undefined') return;
  started = true;
  const api = Object.freeze({ register });
  window.addEventListener('wallet-standard:register-wallet', (event) => (event as CustomEvent<(api: { register: typeof register }) => void>).detail(api));
  window.dispatchEvent(Object.assign(new Event('wallet-standard:app-ready', { bubbles: false, cancelable: false, composed: false }), { detail: api }));
}

const solanaWallet = (wallet: StandardWallet) =>
  wallet.chains.some((chain) => chain.startsWith('solana:')) && 'standard:connect' in wallet.features;

/** Solana wallets installed in this browser. */
export function useWallets() {
  const [wallets, setWallets] = useState<StandardWallet[]>([]);
  useEffect(() => {
    start();
    const update = () => setWallets([...registered].filter(solanaWallet));
    listeners.add(update);
    update();
    return () => { listeners.delete(update); };
  }, []);
  return wallets;
}

/** Asks the wallet for its public address. The user approves the request in the wallet. */
export async function connectAddress(wallet: StandardWallet): Promise<string> {
  const { accounts } = await (wallet.features['standard:connect'] as ConnectFeature).connect();
  const account = accounts.find((item) => item.chains.some((chain) => chain === 'solana:mainnet')) ?? accounts[0];
  if (!account) throw new Error(`${wallet.name} shared no account.`);
  return account.address;
}

export async function disconnect(wallet: StandardWallet) {
  await (wallet.features['standard:disconnect'] as DisconnectFeature | undefined)?.disconnect().catch(() => undefined);
}
