const loadButton = document.querySelector('#load');
const statusLine = document.querySelector('#status');
const poolRows = document.querySelector('#pools');
const results = document.querySelector('.results');
const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

function formatDollars(value) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—';
  return dollars.format(Number(value));
}

loadButton.addEventListener('click', async () => {
  loadButton.disabled = true;
  statusLine.textContent = 'Loading Solana pools…';
  try {
    const response = await fetch('/api/pools');
    const sample = await response.json();
    if (!response.ok) throw new Error(sample.error);

    const rows = sample.pools.map((pool) => {
      const row = document.createElement('tr');
      const link = document.createElement('a');
      link.href = 'https://www.geckoterminal.com/solana/pools/' + encodeURIComponent(pool.address);
      link.textContent = pool.name ?? pool.address;
      row.insertCell().append(link);
      row.insertCell().textContent = formatDollars(pool.reserve);
      row.insertCell().textContent = formatDollars(pool.volume);
      return row;
    });
    poolRows.replaceChildren(...rows);
    results.hidden = rows.length === 0;
    statusLine.textContent = rows.length + ' pools · Retrieved ' + new Date(sample.asOf).toLocaleString();
  } catch (error) {
    poolRows.replaceChildren();
    results.hidden = true;
    statusLine.textContent = error.message;
  } finally {
    loadButton.disabled = false;
  }
});
