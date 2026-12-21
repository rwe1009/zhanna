const fs = require('fs'), { webcrypto: c } = require('crypto'), subtle = c.subtle;
const [,, codesFile, storyFile, gameFile, outFile] = process.argv;
const ITER = 250000, enc = new TextEncoder();
const LOOK = { 'А':'A','В':'B','Е':'E','К':'K','М':'M','Н':'H','Р':'P','С':'C','Т':'T','Х':'X' };
const norm = s => String(s).toUpperCase().replace(/[АВЕКМНРСТХ]/g, m => LOOK[m]).replace(/[^A-Z0-9]/g, '');
const b64 = u => Buffer.from(u).toString('base64');
(async () => {
  const codes = JSON.parse(fs.readFileSync(codesFile, 'utf8')).codes.map(x => x.code);
  const dataKeyRaw = c.getRandomValues(new Uint8Array(32));
  const dataKey = await subtle.importKey('raw', dataKeyRaw, 'AES-GCM', false, ['encrypt']);
  const iv = c.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name:'AES-GCM', iv }, dataKey, enc.encode(JSON.stringify({ story:fs.readFileSync(storyFile, 'utf8'), game:fs.readFileSync(gameFile, 'utf8') })));
  const salt = c.getRandomValues(new Uint8Array(16));
  const keys = [];
  for (const code of codes) {
    const base = await subtle.importKey('raw', enc.encode(norm(code)), 'PBKDF2', false, ['deriveKey']);
    const kek = await subtle.deriveKey({ name:'PBKDF2', salt, iterations:ITER, hash:'SHA-256' }, base, { name:'AES-GCM', length:256 }, false, ['encrypt']);
    const kiv = c.getRandomValues(new Uint8Array(12));
    keys.push({ iv:b64(kiv), wk:b64(await subtle.encrypt({ name:'AES-GCM', iv:kiv }, kek, dataKeyRaw)) });
  }
  keys.sort(() => c.getRandomValues(new Uint8Array(1))[0] - 128);
  fs.writeFileSync(outFile, JSON.stringify({ v:1, iter:ITER, salt:b64(salt), data:{ iv:b64(iv), ct:b64(ct) }, keys }));
  console.log('Готово:', outFile, '— кодов:', codes.length);
})();
