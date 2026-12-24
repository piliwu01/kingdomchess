// 只把遊戲需要的檔案複製到 .wrangler/site，原圖、測試、文件都不會上線。用法：node tools/build_site.mjs
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, '.wrangler/site');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'style.css', 'src', 'assets']) cpSync(join(root, f), join(out, f), { recursive: true });
// 圖片一天內直接用裝置裡的，過期後先用舊的、背景再更新；換圖後最慢隔天全部換新。程式檔維持每次確認。
writeFileSync(join(out, '_headers'), '/assets/*\n  Cache-Control: public, max-age=86400, stale-while-revalidate=2592000\n');
console.log('已產生', out);
