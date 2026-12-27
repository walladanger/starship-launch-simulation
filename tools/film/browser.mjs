/* Opens the simulation in the installed Chrome or Edge (or BROWSER_PATH), without a window. */
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const load = (base, name) => { try { return createRequire(base)(name); } catch { return null; } };

export async function openViewer(html, query, { width, height, software = false }) {
  const pw = load(import.meta.url, 'playwright-core') || load(import.meta.url, 'playwright') || load('/', 'playwright');
  if (!pw) throw new Error('playwright-core is missing: run "npm install" in tools/film first');
  const args = ['--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-watchdog', '--hide-scrollbars', '--force-device-scale-factor=1'];
  if (process.platform === 'win32') args.push('--use-angle=d3d11');
  if (software) args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader');
  const why = [];
  let browser;
  for (const t of process.env.BROWSER_PATH ? [{ executablePath: process.env.BROWSER_PATH }] : [{ channel: 'chrome' }, { channel: 'msedge' }]) {
    try { browser = await pw.chromium.launch({ ...t, args }); break; } catch (e) { why.push(e.message.split('\n')[0]); }
  }
  if (!browser) throw new Error(`could not start Chrome or Edge: ${why.join(' | ')}`);
  const page = await browser.newPage({ viewport: { width, height }, acceptDownloads: true });
  page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => console.error('page error:', e.message));
  const ready = async () => {
    await page.waitForFunction('window.BRAIN && (BRAIN.ready || BRAIN.error)', null, { polling: 300 });
    const err = await page.evaluate('BRAIN.error');
    if (err) throw new Error(`the simulation failed: ${err}`);
  };
  const go = page.goto(`${pathToFileURL(path.resolve(html))}?shot=1&ui=0&life=0&${query}`, { waitUntil: 'commit' });
  return { browser, page, ready, go };
}
