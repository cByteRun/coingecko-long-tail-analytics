const loadButton = document.querySelector('#load');
const download = document.querySelector('#download');
const attribution = document.querySelector('#attribution');
const statusLine = document.querySelector('#status');
const poolRows = document.querySelector('#pools');
const results = document.querySelector('.results');
const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

let shownSnapshot;
function formatDollars(value) {
  return Number.isFinite(value) ? dollars.format(value) : '—';
}

function showSnapshot(snapshot) {
  const rows = snapshot.pools.map((pool) => {
    const row = document.createElement('tr');
    const link = document.createElement('a');
    link.href = 'https://www.geckoterminal.com/solana/pools/' + encodeURIComponent(pool.address);
    link.textContent = pool.name ?? pool.address;
    row.insertCell().append(link);
    row.insertCell().textContent = formatDollars(pool.reserveUsd);
    row.insertCell().textContent = formatDollars(pool.volumeUsd.h6);
    row.insertCell().textContent = formatDollars(pool.volumeUsd.h24);
    return row;
  });
  poolRows.replaceChildren(...rows);
  results.hidden = rows.length === 0;
  download.hidden = false;
  attribution.hidden = false;
  shownSnapshot = snapshot;
  statusLine.textContent = rows.length + ' pools · Retrieved ' + new Date(snapshot.asOf).toLocaleString();
}

async function loadSnapshot(refresh = false) {
  loadButton.disabled = true;
  statusLine.textContent = refresh ? 'Refreshing from CoinGecko…' : 'Loading local snapshot…';
  try {
    const response = refresh
      ? await fetch('/api/pools/refresh', { method: 'POST' })
      : await fetch('/api/pools');
    const snapshot = await response.json();
    if (!response.ok) throw new Error(snapshot.error);

    if (snapshot) showSnapshot(snapshot);
    else statusLine.textContent = 'No snapshot yet. Refresh to fetch one from CoinGecko.';
  } catch (error) {
    const previous = shownSnapshot ? ' Showing the snapshot from ' + new Date(shownSnapshot.asOf).toLocaleString() + '.' : '';
    statusLine.textContent = error.message + previous;
  } finally {
    loadButton.disabled = false;
  }
}

loadButton.addEventListener('click', () => loadSnapshot(true));
loadSnapshot();
