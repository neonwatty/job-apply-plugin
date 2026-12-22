import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

class MissingText extends Error {}

async function probeChromium() {
  const browser = await chromium.launch({ headless: true, timeout: 15000 });
  try {
    const page = await browser.newPage();
    const painted = await page.evaluate(() => {
      const canvas = globalThis.document.createElement('canvas');
      const context = canvas.getContext('2d');
      context.font = '24px sans-serif';
      context.fillText('Résumé', 10, 40);
      return context.getImageData(0, 0, canvas.width, canvas.height).data.some(value => value !== 0);
    });
    if (!painted) throw new MissingText('Chromium could not paint text');
  } finally {
    await browser.close();
  }
}

// Linux runners usually have the libraries already. Avoid a full apt update
// and font download unless the pinned browser actually needs remediation.
async function ensureChromium() {
  try {
    await probeChromium();
  } catch (error) {
    const missing = /Host system is missing dependencies to run browsers|error while loading shared libraries/;
    if (!(error instanceof MissingText) && !missing.test(error.message)) throw error;
    console.log('Chromium needs system libraries or fonts. Running Playwright install-deps once.');
    execFileSync('npx', ['--no-install', 'playwright', 'install-deps', 'chromium'], { stdio: 'inherit' });
    await probeChromium();
    return;
  }
  console.log('Chromium launched and painted text with preinstalled dependencies.');
}

await ensureChromium();
