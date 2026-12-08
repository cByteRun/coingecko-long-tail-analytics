import { address, createSolanaRpc } from '@solana/kit';
export async function readSolBalance(owner) {
  const rpc = createSolanaRpc(process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com');
  const response = await rpc.getBalance(address(owner)).send({ abortSignal: AbortSignal.timeout(8500) });
  return Number(response.value) / 1e9;
}
