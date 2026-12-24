// 讀 Excel（.xlsx）題庫：只用瀏覽器內建的解壓縮，不需外部程式。做法和《取經八十一難》相同。
(function () {
  const KC = (globalThis.KC = globalThis.KC || {}), RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };
  const LIMIT = 780000, STEPS = [[1100, 0.82], [900, 0.75], [720, 0.65], [560, 0.55]]; // 圖片逐步縮小，直到整份題庫能同步到帳號
  const size = (o) => new Blob([JSON.stringify(o)]).size;
  function unzip(buf) {
    const u = new Uint8Array(buf), dv = new DataView(buf), td = new TextDecoder(), files = {}; let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw Error('這不是 Excel（.xlsx）檔。舊的 .xls 請先另存成 .xlsx。');
    for (let i = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true); i > 0; i--) {
      const n = dv.getUint16(p + 28, true); files[td.decode(u.subarray(p + 46, p + 46 + n))] = { m: dv.getUint16(p + 10, true), cs: dv.getUint32(p + 20, true), at: dv.getUint32(p + 42, true) };
      p += 46 + n + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    }
    const bin = async (name) => {
      const f = files[name]; if (!f) return null; const s = f.at + 30 + dv.getUint16(f.at + 26, true) + dv.getUint16(f.at + 28, true), raw = u.slice(s, s + f.cs);
      return f.m === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    };
    return { bin, text: async (name) => { const b = await bin(name); return b && td.decode(b); } };
  }
  async function shrink(bytes, path, [max, q]) {
    const bm = await createImageBitmap(new Blob([bytes], { type: MIME[path.split('.').pop().toLowerCase()] })), k = Math.min(1, max / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height); bm.close();
    const d = c.toDataURL('image/webp', q); return d.startsWith('data:image/webp') ? d : c.toDataURL('image/jpeg', q);
  }
  // 回傳 [{ name, rows: [{ line, r }], pics: { 列號: [圖檔路徑] } }]
  async function sheets(zip) {
    const all = (el, tag) => (el ? [...el.getElementsByTagNameNS('*', tag)] : []), text = (el) => all(el, 't').map((t) => t.textContent).join('');
    const xml = async (path) => { const s = await zip.text(path); if (!s) return null; const d = new DOMParser().parseFromString(s, 'application/xml'); if (all(d, 'parsererror').length) throw Error('Excel 檔損壞，請另存新檔後再試。'); return d; };
    const rid = (el, k) => el.getAttributeNS(RNS, k) || el.getAttribute('r:' + k);
    const rels = async (path) => { const i = path.lastIndexOf('/') + 1, m = {}; all(await xml(path.slice(0, i) + '_rels/' + path.slice(i) + '.rels'), 'Relationship').forEach((r) => { if (r.getAttribute('TargetMode') !== 'External') m[r.getAttribute('Id')] = decodeURIComponent(new URL(r.getAttribute('Target'), 'https://x.local/' + path).pathname.slice(1)); }); return m; };
    // Excel 365「放在儲存格內」的圖片
    const rich = 'xl/richData/richValueRel.xml', rr = await rels(rich), target = all(await xml(rich), 'rel').map((el) => rr[rid(el, 'id')]);
    const shape = all(await xml('xl/richData/rdrichvaluestructure.xml'), 's').map((s) => Math.max(0, all(s, 'k').findIndex((k) => k.getAttribute('n') === '_rvRel:LocalImageIdentifier')));
    const value = all(await xml('xl/richData/rdrichvalue.xml'), 'rv').map((rv) => { const v = all(rv, 'v')[shape[+rv.getAttribute('s')] || 0]; return v && target[+v.textContent]; });
    const md = await xml('xl/metadata.xml'), rvb = all(md, 'rvb').map((el) => +el.getAttribute('i')), vm = all(all(md, 'valueMetadata')[0], 'bk').map((bk) => { const rc = all(bk, 'rc')[0], v = rc ? +rc.getAttribute('v') : -1; return rvb.length ? rvb[v] : v; });
    const shared = all(await xml('xl/sharedStrings.xml'), 'si').map((si) => { all(si, 'rPh').forEach((x) => x.remove()); return text(si); }), book = 'xl/workbook.xml', parts = await rels(book), out = [];
    for (const tab of all(await xml(book), 'sheet')) {
      const path = parts[rid(tab, 'id')], doc = path && (await xml(path)); if (!doc) continue; const pics = {}, rows = [], add = (n, p) => { (pics[n] = pics[n] || []).push(p); };
      for (const d of Object.values(await rels(path))) {
        if (!/\/drawings\/[^/]+\.xml$/.test(d)) continue; const m = await rels(d), dx = await xml(d);
        for (const a of [...all(dx, 'twoCellAnchor'), ...all(dx, 'oneCellAnchor')]) { const b = all(a, 'blip')[0], row = all(all(a, 'from')[0], 'row')[0]; if (b && row) add(+row.textContent + 1, m[rid(b, 'embed')]); }
      }
      let last = 0;
      for (const row of all(doc, 'row')) {
        const line = (last = +row.getAttribute('r') || last + 1), r = []; let col = -1;
        for (const c of all(row, 'c')) {
          const ref = (c.getAttribute('r') || '').replace(/\d/g, ''); col = ref ? [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : col + 1; const t = c.getAttribute('t'), v = all(c, 'v')[0], raw = v ? v.textContent : '', k = +c.getAttribute('vm');
          r[col] = (t === 's' ? shared[+raw] || '' : t === 'inlineStr' ? text(c) : raw).trim(); if (k) { const p = value[vm.length ? vm[k - 1] : k - 1]; if (p) { add(line, p); r[col] = ''; } }
        }
        rows.push({ line, r: Array.from(r, (x) => x || '') });
      }
      out.push({ name: tab.getAttribute('name'), rows, pics });
    }
    return out;
  }
  // 讀整個檔案，回傳和 KC.questions.parse 相同的結果
  async function read(file) {
    if (file.size > 24 * 1024 * 1024) throw Error('檔案太大，請縮小到 24 MB 以內。');
    const zip = unzip(await file.arrayBuffer()), res = KC.questions.table(await sheets(zip)), cache = {}, got = [];
    for (const q of res.list) if (q.pic) { const b = (cache[q.pic] = cache[q.pic] || (await zip.bin(q.pic))); let ok = false; try { q.img = await shrink(b, q.pic, STEPS[0]); ok = true; } catch { res.errors.push(`${q.where}：圖片讀不到，請換成 PNG 或 JPG`); } q.bad = !ok; if (ok) got.push(q); }
    res.list = res.list.filter((q) => !q.bad);
    const clean = () => res.list.map(({ pic, where, bad, ...q }) => q); // eslint-disable-line no-unused-vars
    for (const step of STEPS.slice(1)) { if (!got.length || size(clean()) <= LIMIT) break; for (const q of got) q.img = await shrink(cache[q.pic], q.pic, step); }
    return { ...res, list: clean() };
  }
  KC.workbook = { read, size, LIMIT };
})();
