// index.html'i üretir: sayfa.html şablonuna style.css'i, core.mjs + app.mjs'i gömer.
// Böylece index.html'e çift tıklayınca da çalışır (tarayıcılar dosyadan açılan sayfada ayrı modül dosyası yüklemez).
// core.mjs kendi kapsamında kalır; app.mjs onun dışa aktardıklarını aynı adlarla kullanır.
// Kullanım: node yap.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const oku = f => readFileSync(new URL(f, import.meta.url), 'utf8');

export async function uret() {
  const sablon = oku('sayfa.html');
  const stil = oku('style.css');
  const core = oku('core.mjs');
  const app = oku('app.mjs');

  // core.mjs: dışa aktarılan adları modülü gerçekten yükleyerek al (tek satırda birden çok sabit de olabilir), "export" sözcüklerini kaldır
  const adlar = Object.keys(await import(new URL('core.mjs', import.meta.url).href));
  if (/^export\s+(?!(?:async\s+)?(?:function|class|const|let|var)\b)/m.test(core) || /^export\s+(?:const|let|var)\s+[{[]/m.test(core)) throw new Error('core.mjs’de beklenmeyen bir export biçimi var');
  if (/^\s*import\s/m.test(core)) throw new Error('core.mjs başka dosya içe aktarıyor');
  const coreGovde = core.replace(/^export\s+/gm, '');

  // app.mjs: core'dan içe aktarma satırını aynı adlara bağlanan bir sabit satırıyla değiştir
  const ice = /^import\s*\{([\s\S]*?)\}\s*from\s*['"]\.\/core\.mjs['"];?[ \t]*$/m;
  const m = app.match(ice);
  if (!m) throw new Error('app.mjs’de core.mjs içe aktarması yok');
  const baglar = m[1].split(',').map(s => s.trim()).filter(Boolean).map(s => {
    const [ad, yeni] = s.split(/\s+as\s+/);
    if (!adlar.includes(ad)) throw new Error(`core.mjs "${ad}" adını dışa aktarmıyor`);
    return yeni ? `${ad}: ${yeni}` : ad;
  });
  const appGovde = app.replace(ice, `const { ${baglar.join(', ')} } = __core;`);
  if (/^\s*import\s/m.test(appGovde)) throw new Error('app.mjs’de başka içe aktarma kaldı');

  if (!sablon.includes('/*STIL*/') || !sablon.includes('/*BETIK*/')) throw new Error('Şablonda yer tutucu yok');
  // Gömülen içerikte kapanış etiketi geçerse blok erken kapanır
  if (/<\/script/i.test(coreGovde + appGovde) || /<\/style/i.test(stil)) throw new Error('Gömülecek içerikte kapanış etiketi var');

  const betik = `\n// ---- core.mjs ----\nconst __core = (() => {\n${coreGovde}\nreturn { ${adlar.join(', ')} };\n})();\n// ---- app.mjs ----\n${appGovde}`;
  return sablon.replace('/*STIL*/', () => '\n' + stil).replace('/*BETIK*/', () => betik);
}

// Doğrudan çalıştırılınca dosyayı yaz (testten içe aktarılınca yazma)
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = await uret();
  writeFileSync(new URL('index.html', import.meta.url), html);
  console.log(`index.html yazıldı (${html.length.toLocaleString('tr-TR')} karakter).`);
}
