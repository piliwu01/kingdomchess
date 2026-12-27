// 只把遊戲需要的檔案複製到 .wrangler/site，原圖、測試、文件都不會上線。用法：node tools/build_site.mjs
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, '.wrangler/site');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'style.css', 'src', 'assets']) cpSync(join(root, f), join(out, f), { recursive: true });
// 防混版：程式與樣式放進帶版本編號的路徑，新首頁只會配新程式；還沒更新到的節點會回 404，由 index.html 自動重新載入。
// 不帶編號的 src/ 與 style.css 仍保留一份，給還拿到舊首頁的人用。
const code = ['style.css', ...readdirSync(join(out, 'src')).sort().map((f) => `src/${f}`)], hash = createHash('sha256');
for (const f of code) hash.update(f).update(readFileSync(join(out, f)));
const ver = hash.digest('hex').slice(0, 10), page = readFileSync(join(out, 'index.html'), 'utf8');
cpSync(join(out, 'src'), join(out, `src-${ver}`), { recursive: true }); cpSync(join(out, 'style.css'), join(out, `style-${ver}.css`));
const fresh = page.replace(/src="src\/([\w-]+\.js)"/g, `src="src-${ver}/$1"`).replace('href="style.css"', `href="style-${ver}.css"`), want = (page.match(/<script src=/g) || []).length;
if ((fresh.match(new RegExp(`src="src-${ver}/`, 'g')) || []).length !== want || !fresh.includes(`href="style-${ver}.css"`)) throw new Error('首頁的程式檔沒有全部換成版本編號，請檢查 index.html');
writeFileSync(join(out, 'index.html'), fresh);
// 圖片一天內直接用裝置裡的，過期後先用舊的、背景再更新；換圖後最慢隔天全部換新。程式檔維持每次確認。
writeFileSync(join(out, '_headers'), '/assets/*\n  Cache-Control: public, max-age=86400, stale-while-revalidate=2592000\n');
console.log('已產生', out, '版本', ver);
