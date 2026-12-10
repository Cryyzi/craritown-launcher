const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const f of process.argv.slice(3)) {
    const file = path.resolve(process.argv[2], f);
    const svg = fs.readFileSync(file, 'utf8');
    const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/);
    await p.setViewportSize({ width: +w, height: +h });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await p.screenshot({ path: file.replace(/\.svg$/, '.png'), omitBackground: true, clip: { x: 0, y: 0, width: +w, height: +h } });
  }
  await b.close();
})();
