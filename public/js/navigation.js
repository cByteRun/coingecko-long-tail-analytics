import { icon } from './state.js';
export const modules = {
  overview: ['Overview', 'layout-dashboard'],
  narratives: ['Narrative Pulse', 'layers'],
  dex: ['Live DEX Radar', 'chart-candlestick'],
  intelligence: ['Risk & Holders', 'scan-line'],
  wallet: ['Wallet Alignment', 'wallet'],
  media: ['Media Studio', 'image'],
};
const groups = [
  { label: 'Market research', pages: ['overview', 'narratives', 'dex', 'intelligence'] },
  { label: 'Workspace', pages: ['wallet', 'media'] },
];
export const currentPage = () => location.pathname.startsWith('/report/') ? 'report'
  : Object.hasOwn(modules, location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
export function navigation(page) {
  document.querySelector('#navigation').innerHTML = groups.map(({ label, pages }) => {
    const links = pages.map((id) => {
      const [name, glyph] = modules[id];
      return `<a class="nav-link" data-module="${id}" href="/#${id}" title="${name}" ${id === page ? 'aria-current="page"' : ''}>
        <span class="nav-icon">${icon(glyph)}</span><span class="nav-name">${name}</span></a>`;
    }).join('');
    return `<div class="nav-group" role="group" aria-label="${label}"><div aria-hidden="true" class="nav-label">${label}</div>${links}</div>`;
  }).join('');
  document.querySelector('#breadcrumb-group').textContent = groups.find(({ pages }) => pages.includes(page))?.label ?? 'Workspace';
  document.querySelector('#breadcrumb').textContent = modules[page]?.[0] ?? 'Published recap';
}
