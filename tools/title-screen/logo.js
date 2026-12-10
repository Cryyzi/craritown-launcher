// Génère le logo et la télémétrie OSD de l'écran titre (PNG transparents) avec Chromium.
// Usage : node tools/title-screen/logo.js <dossier de sortie>   (puis "convert x.png -trim +repage x.png")
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
const out = process.argv[2] || '.';
const logo = fs.readFileSync(path.join(root, 'assets/brand/logo.svg'), 'utf8').replace('width="512" height="512"', 'width="100%" height="100%"');
const html = `<html><head><style>
@font-face{font-family:CP;src:url(__FONTS__/chakra-petch-latin-700-normal.woff2);font-weight:700}
@font-face{font-family:CP;src:url(__FONTS__/chakra-petch-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:CP;src:url(__FONTS__/chakra-petch-latin-500-normal.woff2);font-weight:500}
html,body{margin:0;background:transparent}
#logo{display:flex;align-items:center;gap:34px;padding:10px 20px;width:1360px;height:340px;box-sizing:border-box}
#badge{width:300px;height:300px;filter:drop-shadow(0 0 18px rgba(255,107,26,.35))}
.name{font-family:CP;font-weight:700;font-size:172px;line-height:.9;letter-spacing:4px;color:#E8ECF2;text-shadow:0 6px 0 rgba(0,0,0,.45)}
.name b{color:#FF6B1A;font-weight:700}
.tag{font-family:CP;font-weight:600;font-size:35px;letter-spacing:6px;white-space:nowrap;color:#22D3EE;margin-top:18px;display:flex;align-items:center;gap:18px;text-shadow:0 3px 0 rgba(0,0,0,.5)}
.tag i{display:inline-block;width:60px;height:5px;background:#22D3EE}
#osd{white-space:nowrap;font-family:CP;font-weight:600;font-size:44px;letter-spacing:6px;color:#22D3EE;width:1000px;height:70px;display:flex;align-items:center;justify-content:flex-end;gap:30px;text-shadow:0 3px 0 rgba(0,0,0,.6)}
#osd .rec{color:#FF6B1A} #osd .bat{display:flex;gap:6px} #osd .bat span{width:16px;height:34px;background:#22D3EE} #osd .bat span.off{background:rgba(34,211,238,.25)}
#osd>span{white-space:nowrap}</style></head><body>
<div id="logo"><div id="badge">__LOGO__</div><div><div class="name">CRARI<b>TOWN</b></div><div class="tag"><i></i>SURVIE MODDÉE · TECHNO · DRONES FPV</div></div></div>
<div id="osd"><span class="rec">● REC</span><span>CAM 01</span><span>MC 26.3</span><span class="bat"><span></span><span></span><span></span><span></span><span class="off"></span></span><span>16.8V</span></div>
</body></html>
`
  .replaceAll('__FONTS__', 'file://' + path.join(root, 'assets/fonts')).replace('__LOGO__', logo);
(async () => {
  const tmp = path.join(out, '_logo.html'); fs.writeFileSync(tmp, html);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 600 } });
  await p.goto('file://' + path.resolve(tmp)); await p.evaluate(() => document.fonts.ready);
  for (const [sel, name] of [['#logo', 'logo.png'], ['#osd', 'osd_telemetry.png']]) await (await p.$(sel)).screenshot({ path: path.join(out, name), omitBackground: true });
  await b.close(); fs.unlinkSync(tmp);
})();
