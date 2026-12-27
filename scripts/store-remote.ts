import { execFileSync } from 'node:child_process';
import { storeDir } from '../server/storage/files.ts';

/** Branch that holds the published store as a single commit, apart from the code history. */
export const branch = 'snapshots';
/** The commit the local store was pulled from. A push replaces that commit only. */
export const baseFile = () => `${storeDir()}.base`;

/** Repository of the store: SNAPSHOT_REPO, the repository Vercel builds, or this checkout's origin. */
export function storeRemote(): string {
  const { SNAPSHOT_REPO, VERCEL_GIT_REPO_OWNER: owner, VERCEL_GIT_REPO_SLUG: slug } = process.env;
  if (SNAPSHOT_REPO?.trim()) return SNAPSHOT_REPO.trim();
  if (owner && slug) return `https://github.com/${owner}/${slug}.git`;
  return execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
}
