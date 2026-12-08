export async function fetchSnapshot(refresh = false) {
  const response = refresh
    ? await fetch('/api/pools/refresh', { method: 'POST' })
    : await fetch('/api/pools');
  const snapshot = await response.json();
  if (!response.ok) throw new Error(snapshot.error);
  return snapshot;
}
