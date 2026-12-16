import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const base = process.env.MOBILE_AUDIT_URL ?? 'http://127.0.0.1:8794';
const output = process.env.MOBILE_AUDIT_OUTPUT ?? '.audit/mobile-after';
const routes = process.env.MOBILE_AUDIT_ROUTES?.split(',') ?? ['pulse', 'feed', 'screener', 'autopsy', 'wallet', 'survival', 'research', 'watchlist', 'saved', 'guide', 'proof'];
const sizes = process.env.MOBILE_AUDIT_SIZES?.split(',').map((size) => size.split('x').map(Number)) ?? [[360, 800], [390, 844]];
const profile = await mkdtemp(join(tmpdir(), 'token-pulse-mobile-'));
const chrome = spawn(process.env.CHROME_BIN ?? 'google-chrome', [
  '--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });
let socket;

async function until(read, message) {
  for (let i = 0; i < 120; i++) {
    const value = await read();
    if (value) return value;
    await sleep(250);
  }
  throw new Error(message);
}

function inspect() {
  const clipping = [];
  const small = [];
  const fixed = [];
  const wide = [];
  const verticalScroll = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const styles = new Map();
  function style(element) {
    if (!styles.has(element)) styles.set(element, getComputedStyle(element));
    return styles.get(element);
  }
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.textContent.trim();
    if (!value) continue;
    const element = node.parentElement;
    if (element.closest('script,style,title,desc,[aria-hidden="true"],.sr-only')) continue;
    if (style(element).visibility !== 'visible') continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const boxes = [...range.getClientRects()].filter(({ width, height }) => width > 1 && height > 1);
    if (!boxes.length) continue;
    let contained = false;
    let clippedText = false;
    for (let ancestor = element; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
      const computed = style(ancestor);
      if (['auto', 'scroll'].includes(computed.overflowX) && ancestor.scrollWidth > ancestor.clientWidth) {
        const bounds = ancestor.getBoundingClientRect();
        contained ||= bounds.left >= -1 && bounds.right <= innerWidth + 1;
      }
      if (computed.textOverflow === 'ellipsis' || (parseInt(computed.webkitLineClamp, 10) > 0)) clippedText = true;
    }
    const label = { text: value.slice(0, 80), element: element.className.baseVal ?? element.className };
    const svg = element.closest('svg');
    const matrix = svg && element instanceof SVGGraphicsElement ? element.getScreenCTM() : null;
    const scale = matrix ? Math.hypot(matrix.c, matrix.d) : 1;
    const font = parseFloat(style(element).fontSize) * scale;
    if (font < 10.95) small.push({ ...label, font: Math.round(font * 10) / 10 });
    if (!contained && !clippedText && boxes.some(({ left, right }) => left < -1 || right > innerWidth + 1)) clipping.push(label);
  }
  for (const element of document.querySelectorAll('body *')) {
    const computed = style(element);
    const bounds = element.getBoundingClientRect();
    if (bounds.width && bounds.right > innerWidth + 1 && !element.closest('nav, [data-slot=table-container], .overflow-x-auto, [aria-hidden=true]')) {
      wide.push({ class: element.className.baseVal ?? element.className, right: Math.round(bounds.right), text: element.textContent.trim().slice(0, 55) });
    }
    if (element.closest('main') && ['auto', 'scroll'].includes(computed.overflowY) && element.scrollHeight > element.clientHeight + 1 && bounds.width && bounds.height) {
      verticalScroll.push({ class: element.className.baseVal ?? element.className, text: element.textContent.trim().slice(0, 55) });
    }
    if (computed.position !== 'fixed' || computed.bottom === 'auto') continue;
    const rect = element.getBoundingClientRect();
    if (rect.width && rect.height && rect.top >= innerHeight / 2 && rect.bottom >= innerHeight - 2) fixed.push(element.className);
  }
  return { width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
    clippingCount: clipping.length, smallCount: small.length, clipping: clipping.slice(0, 15), small: small.slice(0, 12), wide: wide.slice(0, 12), fixed, verticalScroll };
}

try {
  const active = await until(() => readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => null), 'Chrome did not start');
  const port = active.split('\n')[0];
  const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((response) => response.json());
  socket = new WebSocket(targets.find((entry) => entry.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const pending = new Map();
  let id = 0;
  let onRequestPaused;
  socket.onmessage = ({ data }) => {
    const response = JSON.parse(data);
    if (response.method === 'Fetch.requestPaused') {
      if (onRequestPaused) void onRequestPaused(response.params);
      return;
    }
    const callbacks = pending.get(response.id);
    if (!callbacks) return;
    pending.delete(response.id);
    if (response.error) callbacks.reject(new Error(response.error.message));
    else callbacks.resolve(response.result);
  };
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  async function evaluate(expression) {
    const { result, exceptionDetails } = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? expression);
    return result.value;
  }
  await mkdir(output, { recursive: true });
  await cdp('Page.enable');
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const report = [];
  for (const route of routes) {
    for (const [width, height] of sizes) {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height, mobile: width < 1024, deviceScaleFactor: 1 });
      const url = route === 'autopsy' && process.env.MOBILE_AUDIT_AUTOPSY
        ? new URL(process.env.MOBILE_AUDIT_AUTOPSY, base).href
        : `${base}/${route}${route === 'screener' ? process.env.MOBILE_AUDIT_SCREENER_QUERY ?? '' : ''}`;
      const navigation = await cdp('Page.navigate', { url });
      if (navigation.errorText) throw new Error(navigation.errorText);
      const ready = {
        autopsy: 'main [aria-label="Token"]',
        pulse: '#daily-brief',
        feed: '#lifecycle-feed [aria-label="Feed scope"]',
        screener: '#token-filters',
        survival: '#launchpads',
        research: '#library',
      }[route] ?? 'main h1';
      const routeMatches = `location.pathname.split('/')[1] === ${JSON.stringify(route)}`;
      const loaded = await until(async () => {
        try {
          return await evaluate(`${routeMatches} && !!document.querySelector(${JSON.stringify(ready)}) && !document.querySelector('main [aria-busy=true]') && !/Loading the newest moves/.test(document.querySelector('main').innerText)`);
        } catch { return false; }
      }, `Screen did not load: ${url}`).catch(async (error) => {
        console.error(await evaluate('document.querySelector("main")?.innerText.slice(0, 1200)'));
        return error.message;
      });
      if (route === 'wallet' && process.env.MOBILE_AUDIT_SAMPLE_WALLET === '1') {
        await evaluate(`[...document.querySelectorAll('main button')].find((item) => item.textContent.includes('Try the public Pump.fun multisig')).click()`);
        await until(() => evaluate("!!document.querySelector('#holdings')"), 'Public sample wallet holdings did not load');
      }
      await evaluate('Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 2500))]).then(() => true)');
      await sleep(750);
      await evaluate(`document.querySelectorAll('.feed-tile').forEach((tile) => { tile.style.contentVisibility = 'visible' }); true`);
      const result = await evaluate(`(${inspect})()`);
      const entry = { route, viewport: `${width}x${height}`, ...(loaded === true ? {} : { loadError: loaded }), ...result };
      const interactions = [];
      async function screenshot(suffix) {
        if (process.env.MOBILE_AUDIT_DOM_ONLY) return;
        const shot = await cdp('Page.captureScreenshot', { format: 'png' });
        await writeFile(join(output, `${route}-${entry.viewport}-${suffix}.png`), Buffer.from(shot.data, 'base64'));
      }
      if (route === 'feed' && process.env.MOBILE_AUDIT_FEED_CARDS === '1') {
        if (loaded !== true) throw new Error(loaded);
        const card = `document.querySelector('.feed-tile:has(a[href*="geckoterminal.com/solana/pools/"])')`;
        const lanes = `document.querySelector('[aria-label="Lanes of the newest snapshot"]')`;
        await until(() => evaluate(`(() => {
          const tile = ${card};
          const sections = [...(${lanes}?.querySelectorAll('section') ?? [])];
          const rows = sections.flatMap(section => [...section.querySelectorAll('li')]);
          return tile && sections.length === 3 && rows.length > 0 && [tile, ...rows].every(row =>
            ['/assets/providers/geckoterminal.png', '/assets/providers/solscan.png'].every(mark => {
              const image = row.querySelector('img[src="' + mark + '"]');
              const link = image?.parentElement;
              return image?.naturalWidth > 0 && link.hasAttribute('aria-label') &&
                link.getBoundingClientRect().height === 24 && !link.textContent.trim();
            }));
        })()`), 'Feed lanes and move card did not show compact provider marks');
        if (entry.scrollWidth > width || entry.clippingCount) throw new Error(`Feed overflows at ${entry.viewport}: ${JSON.stringify(entry.clipping)}`);
        await screenshot('overview');
        await evaluate(`${lanes}.scrollIntoView({block:'start', behavior:'instant'})`);
        await screenshot('lanes');
        await evaluate(`${card}.scrollIntoView({block:'start', behavior:'instant'})`);
        await screenshot('move-card');
        const exports = {};
        for (const [label, suffix] of [['Share move', 'move'], ['Share trading', 'trading']]) {
          await evaluate(`${card}.querySelector('button[aria-label="${label}"]').click()`);
          await until(() => evaluate(`(() => {
            const dialog = document.querySelector('[role="dialog"]');
            const preview = dialog?.querySelector('img[alt="Share card"]');
            const draft = dialog?.querySelector('a[href*="x.com/intent/tweet"]');
            return preview?.naturalWidth === 1200 && preview.naturalHeight === 675 &&
              /CoinGecko/.test(new URL(draft?.href ?? location.href).searchParams.get('text') ?? '');
          })()`), `${label}: PNG and attributed X draft did not load`).catch(async (error) => {
            await screenshot(`${suffix}-share-error`);
            throw new Error(`${error.message}: ${await evaluate('document.querySelector("[role=dialog]")?.innerText ?? "dialog absent"')}`);
          });
          exports[label] = await evaluate(`(() => {
            const dialog = document.querySelector('[role="dialog"]');
            const intent = new URL(dialog.querySelector('a[href*="x.com/intent/tweet"]').href);
            const draft = intent.searchParams.get('text');
            const link = dialog.querySelector('a[href*="snapshot="]')?.href;
            return { draft, link };
          })()`);
          await screenshot(`${suffix}-share-preview`);
          await evaluate(`document.querySelector('[role="dialog"] [data-slot="dialog-close"]').click()`);
          await until(() => evaluate(`!document.querySelector('[role="dialog"]')`), 'Share dialog did not close');
        }
        entry.exports = exports;
        await evaluate(`${card}.querySelector('a[href$="#state-hold"]').click()`);
        await until(() => evaluate(`location.pathname.startsWith('/autopsy/') && new URLSearchParams(location.search).has('move') &&
          !!document.querySelector('#state-hold')?.getClientRects().length`), 'Pinned Token Autopsy did not open');
        await screenshot('pinned-autopsy');
        entry.interactions = ['Three lifecycle lanes', 'Compact provider marks', 'Attributed move and trading exports', 'Pinned Token Autopsy'];
        report.push(entry);
        await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
        console.log(route, entry.viewport, entry.interactions);
        continue;
      }
      if (process.env.MOBILE_AUDIT_SECTIONS === '1' && route !== 'feed') {
        if (loaded !== true) throw new Error(loaded);
        const layout = width < 1024 ? 'mobile' : 'desktop';
        const nav = `document.querySelector('[data-section-nav="${layout}"]')`;
        const active = `${nav}.querySelector('[aria-current="location"]')`;
        const visible = `(() => {
          const bar = ${nav}.getBoundingClientRect();
          const item = ${active}.getBoundingClientRect();
          return bar.width > 0 && item.left >= bar.left - 1 && item.right <= bar.right + 1 &&
            item.top >= Math.max(0, bar.top - 1) && item.bottom <= Math.min(innerHeight, bar.bottom + 1);
        })()`;
        const hashes = await evaluate(`[...${nav}.querySelectorAll('a')].map(link => link.hash)`);
        if (hashes.length < 2) throw new Error(`No sections registered for ${route}`);
        await until(() => evaluate(visible), 'Initial current section is hidden');
        await screenshot('sections-top');
        const required = {
          pulse: ['#liquidity-map', '#segment-moves'],
          screener: ['#screener-segment-moves', '#screener-state-distribution', '#dex-map'],
          autopsy: ['#move-evidence', '#trading-evidence', '#exit-capacity'],
          wallet: hashes.includes('#holdings') ? ['#holdings', '#wallet-regime'] : ['#wallet-start'],
          survival: ['#launchpads', '#survival-curve', '#cohort-flow', '#cohort-breakdown'],
          research: ['#edition-evidence', '#launchpad-survival', '#library'],
          watchlist: ['#watchlist-check'],
          saved: ['#saved-drafts'],
          guide: ['#routine', '#states'],
          proof: ['#forward-test', '#spec-map'],
        }[route] ?? [];
        const targets = required.length ? required : [hashes[Math.floor(hashes.length / 2)]];
        for (const target of targets) {
          if (!hashes.includes(target)) throw new Error(`Missing section ${target} on ${route}`);
          await evaluate(`[...${nav}.querySelectorAll('a')].find(link => link.hash === ${JSON.stringify(target)}).click()`);
          await until(() => evaluate(`${active}?.hash === ${JSON.stringify(target)} &&
            !!document.querySelector(${JSON.stringify(target)})?.getClientRects().length && ${visible}`),
          `Section link did not activate ${target}`);
          await screenshot(`section-${target.slice(1)}`);
        }
        const target = targets.at(-1);
        const scrolled = await evaluate(`(() => {
          const start = scrollY;
          dispatchEvent(new WheelEvent('wheel'));
          scrollTo(0, start > 0 ? 0 : document.documentElement.scrollHeight);
          return start;
        })()`);
        const canScroll = await evaluate('document.documentElement.scrollHeight > innerHeight + 2');
        if (canScroll) {
          await until(() => evaluate(`${active}?.hash !== ${JSON.stringify(target)} && ${visible}`),
          'Scrolling away did not update the current section');
          if (scrolled > 0) {
            await evaluate("scrollTo(0, document.documentElement.scrollHeight)");
            await until(() => evaluate(`${active}?.hash !== '' && ${visible}`), 'Scrolling down did not select a section');
          }
          await screenshot('sections-scrolled');
        }
        const current = await evaluate(`${active}.textContent.trim()`);
        const overview = `${nav}.querySelector('a')`;
        await evaluate(`${overview}.click()`);
        await until(() => evaluate(`!location.hash && scrollY <= 1`), 'Overview did not return to the top');
        if (canScroll) {
          await evaluate(`scrollTo(0, document.documentElement.scrollHeight)`);
          await until(() => evaluate('scrollY > 0'), 'Page did not scroll with a clean URL');
          await evaluate(`${overview}.click()`);
          await until(() => evaluate('scrollY <= 1'), 'Overview did not return to the top again');
        }
        if (route === 'screener' && layout === 'mobile') {
          for (const section of targets) {
            await evaluate(`(() => {
              const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
              const top = document.querySelector(${JSON.stringify(section)}).getBoundingClientRect().top;
              scrollTo(0, scrollY + top - inset);
            })()`);
            await until(() => evaluate(`!location.hash && ${active}?.hash === ${JSON.stringify(section)} && ${visible}`),
              `Page scrolling did not select ${section}`);
            await screenshot(`scroll-${section.slice(1)}`);
          }
        }
        if (layout === 'desktop' && ['screener', 'wallet', 'survival', 'research', 'watchlist'].includes(route)) {
          await until(() => evaluate(`(() => {
            const question = document.querySelector('aside section[aria-labelledby="rail-question-title"]');
            const header = document.querySelector('main .screen-question');
            return question && header && !${nav}.contains(question)
              && question.lastElementChild.textContent === header.lastElementChild.textContent;
          })()`), 'The screen question did not appear in its own sidebar block');
        }
        if (route === 'autopsy' && layout === 'desktop') {
          await until(() => evaluate(`(() => {
            const rail = document.querySelector('aside section[aria-labelledby="token-over-time-title"]');
            const steps = [...rail.querySelectorAll('.rail-step')];
            return !${nav}.contains(rail) && !${nav}.querySelector('.rail-step')
              && steps.map(step => step.textContent).join(',') === '1,2,3,4,5,6,7'
              && rail.querySelector('a[href$="#state-outcome"]').textContent.includes('h after reading ')
              && rail.querySelector('a[href$="#pool-depth"]').textContent.includes('→')
              && rail.querySelector('a[href$="#category-map"]').textContent.includes('depth rank');
          })()`), 'Desktop Autopsy did not show the seven steps with observation context');
          const answer = '#who-trades';
          const step = `document.querySelector('aside section[aria-labelledby="token-over-time-title"] a[href$="${answer}"]')`;
          await evaluate(`${step}.click()`);
          await until(() => evaluate(`${active}?.hash === '${answer}' && !${step}.hasAttribute('aria-current') && ${visible}`),
            'Desktop Autopsy answer did not activate in the section index');
          await evaluate(`${overview}.click()`);
          await until(() => evaluate('scrollY <= 1'), 'Overview did not return from the Autopsy answer');
        }
        if (route === 'autopsy') {
          const marks = `document.querySelector('main [aria-label="Token"]')`;
          await until(() => evaluate(`!!${marks}?.querySelector('a[href*="geckoterminal.com/solana/pools/"]')`),
            'No card with a GeckoTerminal link');
          await evaluate(`${marks}.querySelector('a[href*="geckoterminal.com/solana/pools/"]').scrollIntoView({block: 'center'})`);
          await until(() => evaluate(`(() => {
            const card = ${marks};
            return [['GeckoTerminal', 'geckoterminal.com/solana/pools/', '/assets/providers/geckoterminal.png'], ['Solscan', 'solscan.io/token/', '/assets/providers/solscan.png']]
              .every(([label, path, icon]) => {
                const link = card.querySelector('a[href*="' + path + '"]');
                const { top, bottom, left, right, height } = link.getBoundingClientRect();
                return height >= 40 && top >= 0 && bottom <= innerHeight && left >= 0 && right <= innerWidth
                  && link.target === '_blank' && link.textContent.trim() === label
                  && link.querySelector('img')?.getAttribute('src') === icon && link.querySelector('img').naturalWidth > 0;
              });
          })()`), 'The card did not show the labeled 40px provider buttons');
          await screenshot('provider-buttons');
        }
        entry.interactions = { sections: hashes, verifiedLinks: targets, afterScroll: current };
        report.push(entry);
        await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
        console.log(route, entry.viewport, entry.interactions);
        continue;
      }
      if (loaded === true && process.env.MOBILE_AUDIT_TOKEN_ACTIONS === '1' && width < 640) {
        const dialog = '[role="dialog"][data-slot="dialog-content"]';
        const topDialog = `[...document.querySelectorAll('${dialog}')].at(-1)`;
        async function tap(selector) {
          const point = await evaluate(`(() => {
            const target = document.querySelector(${JSON.stringify(selector)});
            if (!target) throw new Error('Missing tap target: ' + ${JSON.stringify(selector)});
            const { x, y, width, height } = target.getBoundingClientRect();
            return { x: x + width / 2, y: y + height / 2 };
          })()`);
          await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
          await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        }
        async function checkDialog(suffix) {
          await until(() => evaluate(`!!(${topDialog})`), `${suffix} dialog did not open`);
          await sleep(300);
          const fits = await evaluate(`(() => {
            const { left, top, right, bottom } = (${topDialog}).getBoundingClientRect();
            return left >= 0 && top >= 0 && right <= innerWidth + 1 && bottom <= innerHeight + 1;
          })()`);
          if (!fits) throw new Error(`${suffix} dialog exceeds the viewport`);
          await screenshot(suffix);
        }
        if (route === 'screener') {
          const tile = '[data-token-tile]:nth-of-type(n+2):has(a[href*="geckoterminal.com/solana/pools/"]):has(a[href*="solscan.io/token/"])';
          await until(() => evaluate(`!!document.querySelector('${tile}')`), 'Token tiles did not load');
          await evaluate(`document.querySelector('${tile}').scrollIntoView({block: 'end'})`);
          await sleep(300);
          const ready = await evaluate(`(() => {
            const card = document.querySelector('${tile}');
            const provider = (name, path) => {
              const link = card.querySelector('a[href*="' + path + '"]');
              return link?.target === '_blank' && link.querySelector('img')?.naturalWidth > 0
                && link.textContent.trim() === (name === 'solscan' ? 'Solscan' : 'GeckoTerminal')
                && link.querySelector('img').getAttribute('src') === '/' + name + '.ico';
            };
            const share = card.querySelector('button[aria-label^=Share]');
            const autopsy = card.querySelector('a[aria-label^="Open Autopsy"]');
            return scrollY > 0 && provider('geckoterminal', 'geckoterminal.com/solana/pools/') && provider('solscan', 'solscan.io/token/')
              && share.getBoundingClientRect().bottom <= innerHeight && autopsy.getBoundingClientRect().right <= innerWidth
              && getComputedStyle(share).borderTopStyle === 'solid' && getComputedStyle(autopsy).backgroundColor !== 'rgba(0, 0, 0, 0)';
          })()`);
          await screenshot('scrolled-token-actions');
          await evaluate(`scrollBy(0, document.querySelector('${tile}').getBoundingClientRect().top - 175)`);
          await screenshot('scrolled-provider-icons');
          if (!ready) throw new Error('Scrolled token tile is missing branded links or prominent actions');
          await tap(`${tile} h3 button`);
          await checkDialog('token-preview');
          await tap(`${dialog} [data-slot=dialog-close]`);
          await until(() => evaluate(`!(${topDialog})`), 'Token preview did not close');
          await evaluate(`document.querySelector('${tile}').scrollIntoView({block: 'end'})`);
          await tap(`${tile} button[aria-label^=Share]`);
          await checkDialog('share');
          await tap(`${dialog} [data-slot=dialog-close]`);
          await until(() => evaluate(`!(${topDialog})`), 'Share did not close');
          await tap(`${tile} a[aria-label^="Open Autopsy"]`);
          await until(() => evaluate("location.pathname.startsWith('/autopsy/') && !!document.querySelector('main [aria-label=Token]')"), 'Autopsy evidence did not load');
          await screenshot('autopsy-action');
          await cdp('Page.navigate', { url });
          await until(() => evaluate(`!!document.querySelector('${tile}')`), 'Token Screener did not reload');
          interactions.push('Scrolled token card shows provider marks and actions', 'Share opens dialog', 'Open Autopsy loads token evidence');
        }
        if (route === 'wallet' && process.env.MOBILE_AUDIT_SAMPLE_WALLET === '1') {
          const holding = '#holdings tbody tr:first-child';
          const trigger = `${holding} [data-holding-trigger]`;
          await evaluate(`document.querySelector('${holding}').scrollIntoView({block: 'center'})`);
          await sleep(300);
          await screenshot('holding-before-tap');
          const originalScroll = await evaluate('scrollY');
          await tap(trigger);
          await until(() => evaluate(`!!(${topDialog})?.querySelector('[aria-label="Why this grade"]')`), 'Holding evidence did not open');
          await checkDialog('holding-dialog');
          const scroller = `${dialog} aside`;
          const scrollable = await evaluate(`(() => {
            const pane = document.querySelector('${scroller}');
            pane.scrollTop = pane.scrollHeight;
            return pane.scrollTop > 0;
          })()`);
          if (!scrollable) throw new Error('Holding dialog must scroll to its evidence');
          await screenshot('holding-dialog-evidence');
          await tap(`${dialog} [data-slot=dialog-close]`);
          await until(() => evaluate(`!(${topDialog}) && document.activeElement === document.querySelector('${trigger}') && Math.abs(scrollY - ${originalScroll}) <= 1`), 'Closing the holding did not restore focus and scroll');
          await screenshot('holding-after-close');
          interactions.push('Holding opens a viewport-safe dialog', 'Evidence scrolls inside the dialog', 'Close restores list focus and scroll');
        }
      }
      if (loaded === true && route === 'pulse' && width < 640) {
        const controls = await evaluate(`[...document.querySelectorAll('.app-header button')].filter(button => button.getBoundingClientRect().width).length`);
        if (controls !== 3) throw new Error(`Expected three header buttons, got ${controls}`);
        const header = await evaluate(`(() => {
          const badge = document.querySelector('header a[href="https://www.coingecko.com/en/api"]');
          return badge?.target === '_blank' && badge.querySelector('img').naturalWidth > 0;
        })()`);
        if (!header) throw new Error('CoinGecko header badge is missing its link or icon');
        const footer = await evaluate(`(() => {
          const link = [...document.querySelectorAll('footer a')].find(item => item.textContent === 'Powered by CoinGecko API');
          return !!link && getComputedStyle(link.closest('footer')).position === 'static' &&
            link.getBoundingClientRect().top >= document.querySelector('main').getBoundingClientRect().bottom;
        })()`);
        if (!footer) throw new Error('CoinGecko attribution must follow main content in document flow');
        await evaluate('scrollTo(0, document.documentElement.scrollHeight)');
        await screenshot('footer');
        await evaluate('scrollTo(0, 0)');
        const next = '.pulse-bar button[aria-label="Show more snapshot metrics"]';
        const back = '.pulse-bar button[aria-label="Back to first snapshot metrics"]';
        await evaluate(`document.querySelector(${JSON.stringify(next)}).click()`);
        await until(() => evaluate("document.querySelector('.pulse-bar nav').scrollLeft > 0"), 'Snapshot metrics did not scroll');
        for (let i = 0; i < 8 && !await evaluate(`!!document.querySelector(${JSON.stringify(back)})`); i++) {
          await evaluate(`document.querySelector(${JSON.stringify(next)})?.click()`);
          await sleep(50);
        }
        await screenshot('snapshot-end');
        await evaluate(`document.querySelector(${JSON.stringify(back)}).click()`);
        await until(() => evaluate("document.querySelector('.pulse-bar nav').scrollLeft === 0"), 'Snapshot metrics did not return to start');
        interactions.push('CoinGecko footer in flow', 'Three header buttons', 'Snapshot metrics scroll and reset');
        for (const [label, expected] of [['Open navigation', 'Token Pulse'], ['Search tokens', 'Search tokens']]) {
          await evaluate(`document.querySelector('header button[aria-label="${label}"]').click()`);
          await until(() => evaluate(`document.querySelector('[role="dialog"] [data-slot="dialog-title"]')?.textContent === ${JSON.stringify(expected)}`), `${label} did not open`);
          const dialog = await evaluate(`(() => {
            const box = document.querySelector('[role="dialog"]').getBoundingClientRect();
            return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: innerWidth, height: innerHeight };
          })()`);
          if (dialog.left < -1 || dialog.top < -1 || dialog.right > width + 1 || dialog.bottom > height + 1) throw new Error(`${label} exceeds the viewport`);
          if (label === 'Open navigation') {
            await until(() => evaluate(`(() => {
              const insights = document.querySelector('[aria-label="Market liquidity insights"]');
              return ['#hot', '#liquidity-map'].every(hash =>
                insights?.querySelector('a[href*="snapshot="][href$="' + hash + '"]'));
            })()`), 'The drawer is missing the pinned Hot by liquidity or Liquidity Flow link');
          }
          await sleep(250);
          await screenshot(label === 'Open navigation' ? 'navigation' : 'search');
          await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
          await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
          await until(() => evaluate("!document.querySelector('[role=dialog]')"), `${label} did not close`);
          interactions.push(label);
        }
      }
      if (loaded === true && route === 'pulse' && width < 640) {
        await evaluate(`document.querySelector('header button[aria-label="Open navigation"]').click()`);
        await until(() => evaluate(`!!document.querySelector('[aria-label="Market liquidity insights"] a[href$="#hot"]')`), 'Hot by liquidity link did not open');
        await evaluate(`document.querySelector('[aria-label="Market liquidity insights"] a[href$="#hot"]').click()`);
        await until(() => evaluate(`location.hash === '#hot' && new URLSearchParams(location.search).has('snapshot') && !document.querySelector('[role="dialog"]')`), 'The drawer did not close and navigate to the pinned hot section');
        await until(() => evaluate(`(() => {
          const top = document.querySelector('#hot')?.getBoundingClientRect().top;
          return top >= 0 && top < innerHeight / 2;
        })()`), 'Pinned Hot by liquidity evidence did not scroll into view');
        await screenshot('hot-link');
        await evaluate(`document.querySelector('header button[aria-label="Open navigation"]').click()`);
        await until(() => evaluate(`!!document.querySelector('[aria-label="Market liquidity insights"] a[href$="#liquidity-map"]')`), 'Liquidity Flow link did not open');
        await evaluate(`document.querySelector('[aria-label="Market liquidity insights"] a[href$="#liquidity-map"]').click()`);
        await until(() => evaluate(`location.hash === '#liquidity-map' && !document.querySelector('[role="dialog"]')`), 'The drawer did not close and navigate to Liquidity Flow');
        await until(() => evaluate(`(() => {
          const top = document.querySelector('#liquidity-map')?.getBoundingClientRect().top;
          return top >= 0 && top < innerHeight / 2;
        })()`), 'Pinned Liquidity Flow evidence did not scroll into view');
        await screenshot('flow-link');
        await cdp('Page.navigate', { url });
        await until(() => evaluate("!location.hash && !!document.querySelector('#daily-brief')"), 'Market Pulse did not return to its default view');
        interactions.push('CoinGecko header badge', 'Pinned Hot by liquidity drawer link and dismissal', 'Pinned Liquidity Flow drawer link');
      }
      if (loaded === true && route === 'pulse' && width === 1920) {
        const desktop = await evaluate(`(() => {
          const nav = document.querySelector('header nav');
          const badges = [document.querySelector('header'), document.querySelector('.insight-ticker')];
          return nav.scrollWidth <= nav.clientWidth + 1 && badges.every(region =>
            region?.querySelector('a[href="https://www.coingecko.com/en/api"] img')?.naturalWidth > 0);
        })()`);
        if (!desktop) throw new Error('Desktop tabs or CoinGecko attribution do not fit');
        interactions.push('Desktop tabs fit with More', 'Desktop CoinGecko header and ticker badges');
      }
      if (loaded === true && route === 'autopsy' && width < 1024) {
        const metricsFit = await evaluate(`(() => {
          const grid = document.querySelector('[aria-label="Token metrics"]');
          return grid.children.length === 6 && getComputedStyle(grid).gridTemplateColumns.split(' ').length === 2
            && [...grid.children].every(cell => {
              const value = cell.children[1];
              return value.scrollWidth <= value.clientWidth + 1 && getComputedStyle(value).whiteSpace === 'nowrap';
            });
        })()`);
        if (!metricsFit) throw new Error('Token Autopsy metrics do not fit the two-column grid');
        await evaluate(`(() => {
          const grid = document.querySelector('[aria-label="Token metrics"]');
          scrollTo(0, scrollY + grid.getBoundingClientRect().top - innerHeight / 2);
        })()`);
        await screenshot('metrics');
        await evaluate(`document.querySelector('.token-section-nav a[href$="#pool-depth"]').click()`);
        await until(() => evaluate(`(() => {
          const nav = document.querySelector('.token-section-nav');
          const card = document.querySelector('#pool-depth');
          return nav.querySelector('[aria-current="location"]')?.hash === '#pool-depth'
            && card.getBoundingClientRect().top >= nav.getBoundingClientRect().bottom - 2
            && card.getBoundingClientRect().top < nav.getBoundingClientRect().bottom + 35;
        })()`), 'Token Autopsy anchor did not scroll below the sticky navigation');
        interactions.push('Autopsy anchor and scroll highlight', 'Six non-wrapping metrics in two columns');
        await screenshot('anchor');
        await evaluate(`document.querySelector('.token-section-nav a[href$="#exit-capacity"]').click()`);
        await until(() => evaluate(`(() => {
          const target = document.querySelector('#exit-capacity');
          const nav = document.querySelector('.token-section-nav');
          if (!target || !nav) return false;
          const top = target.getBoundingClientRect().top;
          return target.closest('details').open && nav.querySelector('[aria-current="location"]')?.hash === '#exit-capacity'
            && top >= nav.getBoundingClientRect().bottom - 2
            && (top < nav.getBoundingClientRect().bottom + 35 ||
              (scrollY + innerHeight >= document.documentElement.scrollHeight - 2 && top < innerHeight));
        })()`), 'Exit Capacity anchor did not open and align its evidence section').catch(async (error) => {
          const state = await evaluate(`(() => {
            const target = document.querySelector('#exit-capacity');
            const nav = document.querySelector('.token-section-nav');
            return { top: target?.getBoundingClientRect().top, navBottom: nav.getBoundingClientRect().bottom,
              active: nav.querySelector('[aria-current="location"]')?.hash,
              scrollY, maxScroll: document.documentElement.scrollHeight - innerHeight };
          })()`);
          throw new Error(`${error.message}: ${JSON.stringify(state)}`);
        });
        await sleep(300);
        interactions.push('Exit Capacity anchor opens collapsed evidence');
        await screenshot('exit-anchor');
        if (width < 640) {
          await evaluate(`document.querySelectorAll('main details:not([open]) > summary').forEach(summary => summary.click())`);
          await sleep(500);
          entry.expandedEvidence = await evaluate(`(${inspect})()`);
        }
        await evaluate("scrollTo(0, 0); true");
      }
      entry.interactions = interactions;
      report.push(entry);
      await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
      console.log(route, entry.viewport, { loadError: entry.loadError, width: result.scrollWidth, clipping: result.clippingCount, wide: result.scrollWidth > width ? result.wide.slice(0, 4) : undefined, small: result.smallCount, fixed: result.fixed.length });
      if (!process.env.MOBILE_AUDIT_DOM_ONLY) {
        const name = join(output, `${route}-${entry.viewport}`);
        const viewport = await cdp('Page.captureScreenshot', { format: 'png' });
        await writeFile(`${name}-viewport.png`, Buffer.from(viewport.data, 'base64'));
        const { cssContentSize } = await cdp('Page.getLayoutMetrics');
        const full = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
          clip: { x: 0, y: 0, width, height: Math.ceil(cssContentSize.height), scale: 1 } });
        await writeFile(`${name}-full.png`, Buffer.from(full.data, 'base64'));
      }
    }
  }
  if (process.env.MOBILE_AUDIT_CHUNK_FAILURE === '1') {
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
    await cdp('Network.enable');
    await cdp('Network.setCacheDisabled', { cacheDisabled: true });
    for (const persistent of [false, true]) {
      await cdp('Page.navigate', { url: `${base}/pulse` });
      await until(() => evaluate("location.pathname === '/pulse' && !!document.querySelector('#daily-brief')"), 'Market Pulse did not load before the chunk check');
      await evaluate("sessionStorage.removeItem('token-pulse:route-reload')");
      let requests = 0;
      onRequestPaused = ({ requestId }) => {
        requests++;
        return persistent || requests === 1
          ? cdp('Fetch.fulfillRequest', { requestId, responseCode: 404, body: '' })
          : cdp('Fetch.continueRequest', { requestId });
      };
      await cdp('Fetch.enable', { patterns: [{ urlPattern: '*/assets/Feed-*.js' }] });
      await evaluate(`document.querySelector('header button[aria-label="Open navigation"]').click()`);
      await until(() => evaluate(`!!document.querySelector('[role="dialog"] nav a[href="/feed"]')`), 'Lifecycle Feed link is unavailable');
      await evaluate(`document.querySelector('[role="dialog"] nav a[href="/feed"]').click()`);
      const ready = persistent ? '[role=alert] a[href="/feed"]' : '#lifecycle-feed';
      await until(() => requests >= 2 && evaluate(`location.pathname === '/feed' && !!sessionStorage.getItem('token-pulse:route-reload') && !!document.querySelector(${JSON.stringify(ready)})`), 'Failed screen module did not trigger a bounded reload');
      if (persistent) {
        await until(() => evaluate("document.querySelector('[role=alert] h1')?.textContent.includes('couldn’t load')"), 'Missing reload action after a persistent failure');
        await sleep(750);
        if (requests !== 2) throw new Error(`Expected two requests for the persistent failure, got ${requests}`);
      }
      const shot = await cdp('Page.captureScreenshot', { format: 'png' });
      await writeFile(join(output, persistent ? 'feed-390x844-reload-action.png' : 'feed-390x844-recovered.png'), Buffer.from(shot.data, 'base64'));
      await cdp('Fetch.disable');
      if (persistent) {
        await evaluate("document.querySelector('[role=alert] a').click()");
        await until(() => evaluate("!!document.querySelector('#lifecycle-feed')"), 'The manual reload did not recover Lifecycle Feed');
      }
      console.log('Feed module failure', persistent ? 'bounded with manual recovery' : 'recovered automatically');
    }
  }
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  const failsLayout = (entry) => entry.scrollWidth > entry.width || entry.clippingCount ||
    (entry.width < 640 && (entry.verticalScroll.length || entry.wide.length ||
      (entry.route !== 'feed' && (entry.smallCount || entry.fixed.length))));
  if (report.some((entry) => entry.loadError || failsLayout(entry) || (entry.expandedEvidence && failsLayout(entry.expandedEvidence)))) process.exitCode = 1;
} finally {
  socket?.close();
  if (chrome.kill()) await new Promise((resolve) => chrome.once('exit', resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
