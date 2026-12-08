import { icon } from './state.js';
export const modules = {
  overview: ['Overview', 'layout-dashboard'],
  narratives: ['Narrative Pulse', 'layers'],
  dex: ['Live DEX Radar', 'chart-candlestick'],
  intelligence: ['Risk & Holders', 'scan-line'],
  wallet: ['Wallet Alignment', 'wallet'],
  media: ['Media Studio', 'image'],
};
export const currentPage = () => location.pathname.startsWith('/report/') ? 'report'
  : Object.hasOwn(modules, location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
export function navigation(page) {
  document.querySelector('#navigation').innerHTML = '<div class="nav-label">Terminal</div>' +
    Object.entries(modules).map(([id, [name, glyph]]) =>
      `<a class="nav-link" data-module="${id}" href="/#${id}" title="${name}" ${id === page ? 'aria-current="page"' : ''}>
        <span class="nav-icon">${icon(glyph)}</span><span class="nav-name">${name}</span></a>`).join('');
  document.querySelector('#breadcrumb').textContent = modules[page]?.[0] ?? 'Published recap';
}
