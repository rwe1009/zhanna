const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || '../game');
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg', '.mp3':'audio/mpeg', '.svg':'image/svg+xml', '.webmanifest':'application/json', '.dat':'application/json' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); r.end(d); });
}).listen(8123);
(async () => {
  const runs = +process.argv[3] || 6;
  const b = await chromium.launch();
  const seen = new Set(); const errors = [];
  for (let run = 0; run < runs; run++) {
    const ctx = await b.newContext({ viewport:{ width:1280, height:720 } });
    await ctx.addInitScript(() => { localStorage.setItem('zhanna-early-code', '3GSQB-65X49'); });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.goto('http://localhost:8123/index.html');
    await page.waitForFunction(() => window.BETA && typeof ACTIONS !== 'undefined' && document.querySelector('#splash span') , null, { timeout:60000 });
    await page.waitForTimeout(500);
    await page.evaluate(() => { settings.speed = 100; settings.voice = false; settings.timed = false; ACTIONS.start(); });
    let last = -1, stuck = 0;
    for (let step = 0; step < 4000; step++) {
      const st = await page.evaluate(({ run, step }) => {
        if (!playing) return { done:true, idx, flags };
        const n = STORY[idx];
        if (qte) { endQte(run % 2 === 0 ? true : step % 3 !== 0); return { i:idx }; }
        if (n.keypad) {
          const code = run % 2 === 0 ? n.keypad.code : '0000';
          if (window.kpPress) for (const d of code) window.kpPress(d);
          return { i:idx + Math.random() };
        }
        if (n.c4) { window.c4Auto(run % 3 === 0 ? 'lose' : run % 3 === 1 ? 'win' : 'draw'); return { i:idx + Math.random() }; }
        if (n.choice) {
          const opts = [...document.querySelectorAll('#choices .opts button')];
          if (!opts.length) return { i:idx, bad:'no options' };
          const k = (run === 0) ? 0 : (run === 1 ? opts.length - 1 : Math.floor(Math.random() * opts.length));
          opts[k].click(); return { i:idx };
        }
        if (document.querySelector('#card').classList.contains('on')) { closeCard(); return { i:idx }; }
        advance(); return { i:idx };
      }, { run, step });
      if (st.done) { console.log('run', run, 'finished; flags:', JSON.stringify(Object.fromEntries(Object.entries(st.flags).filter(([k]) => !/^a\d|^v\d/.test(k))))); break; }
      if (st.bad) { errors.push('run ' + run + ' ' + st.bad + ' at ' + st.i); break; }
      seen.add(st.i);
      if (st.i === last) { if (++stuck > 60) { const info = await page.evaluate(() => ({ idx, n:JSON.stringify(STORY[idx]).slice(0, 200) })); errors.push('run ' + run + ' stuck at ' + info.idx + ' ' + info.n); break; } } else { stuck = 0; last = st.i; }
      await page.waitForTimeout(8);
    }
    await ctx.close();
  }
  const total = await (async () => 555)();
  console.log('seen', seen.size); console.log('errors', errors.length ? errors.slice(0, 15) : 'none');
  await b.close(); srv.close();
})();
