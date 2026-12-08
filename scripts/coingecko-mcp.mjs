import { access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dataDirectory = process.argv[2] ?? process.env.LOCALAPPDATA;
if (!dataDirectory) {
  console.error('The CoinGecko MCP runtime is configured for the Windows host.');
  process.exit(1);
}

const entry = join(dataDirectory, 'CodexCoinGeckoMcp', 'node_modules', '@coingecko', 'coingecko-mcp', 'index.js');
await access(entry);
process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));

const key = process.env.COINGECKO_API?.trim();
if (!key) {
  console.error('Set COINGECKO_API in the local .env file.');
  process.exit(1);
}

const serverEnv = { ...process.env, COINGECKO_PRO_API_KEY: key, COINGECKO_ENVIRONMENT: 'pro' };
delete serverEnv.COINGECKO_API;
const server = spawn(process.execPath, ['--use-system-ca', entry], {
  stdio: 'inherit',
  env: serverEnv,
  windowsHide: true,
});
server.once('error', (error) => {
  console.error('Could not start the CoinGecko MCP process:', error.code);
  process.exitCode = 1;
});
server.once('exit', (code) => {
  process.exitCode = code ?? 1;
});
