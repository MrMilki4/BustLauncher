// Usage: node redesign/fetch-font.js <out.css> "<family spec>" ["<family spec>" ...]
// Family spec example: "Manrope:wght@400;500;600;700;800" or "Playfair+Display:ital,wght@0,500;0,700;1,500"
const fs = require('fs');
const path = require('path');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const KEEP = new Set(['cyrillic', 'latin']);

async function fetchFamily(spec) {
  const url = `https://fonts.googleapis.com/css2?family=${spec}&display=swap`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`CSS ${res.status} for ${spec}`);
  const css = await res.text();
  // Split into comment-labelled blocks
  const blocks = css.split(/\/\*\s*([a-z-]+)\s*\*\//).slice(1);
  const out = [];
  for (let i = 0; i < blocks.length; i += 2) {
    const subset = blocks[i];
    const block = blocks[i + 1];
    if (!KEEP.has(subset)) continue;
    const fam = /font-family:\s*'([^']+)'/.exec(block)?.[1];
    const style = /font-style:\s*([^;]+);/.exec(block)?.[1] || 'normal';
    const weight = /font-weight:\s*([^;]+);/.exec(block)?.[1] || '400';
    const range = /unicode-range:\s*([^;]+);/.exec(block)?.[1] || '';
    const src = /url\((https:[^)]+)\)\s*format\('woff2'\)/.exec(block)?.[1];
    if (!src) continue;
    const bin = Buffer.from(await (await fetch(src, { headers: { 'User-Agent': UA } })).arrayBuffer());
    out.push({ fam, style, weight, subset, range, b64: bin.toString('base64'), bytes: bin.length, src });
  }
  return out;
}

(async () => {
  const [outArg, ...specs] = process.argv.slice(2);
  if (!outArg || !specs.length) { console.error('usage: fetch-font.js out.css spec...'); process.exit(1); }
  let css = '';
  const report = [];
  for (const spec of specs) {
    const fonts = await fetchFamily(spec);
    for (const f of fonts) {
      report.push(`${f.fam} ${f.style} ${f.weight} [${f.subset}] ${(f.bytes / 1024).toFixed(1)} KB`);
      css += `@font-face{font-family:'${f.fam}';font-style:${f.style};font-weight:${f.weight};font-display:swap;src:url(data:font/woff2;base64,${f.b64}) format('woff2');unicode-range:${f.range};}\n`;
    }
  }
  fs.mkdirSync(path.dirname(outArg), { recursive: true });
  fs.writeFileSync(outArg, css);
  console.log(report.join('\n'));
  console.log(`Wrote ${outArg} (${(css.length / 1024).toFixed(1)} KB)`);
})();
