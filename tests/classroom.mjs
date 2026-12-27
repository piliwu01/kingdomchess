// 本機 30 人測試，node tests/classroom.mjs；加 --slow 模擬共用 30 Mbps 題庫、延遲及單次 503。
// 只連回本機假學校，執行約 15～25 秒。時間統計依序是人次、中位數、第 95 百分位、最大值（毫秒）。
const slow = process.argv.includes('--slow');
// --bell 讓 30 台同時收到下課通知。合併 --poll 時等待自然輪詢，合併 --slow 時以實際輪詢收通知並讓首次寫入失敗。
const bell = process.argv.includes('--bell');
import { school } from './school.mjs';
import '../src/data.js';
import '../src/questions.js';
import '../src/engine.js';
import '../src/ai.js';
import './coach.js';
import http from 'node:http';
import fs from 'node:fs';
import vm from 'node:vm';
import { setTimeout as wait } from 'node:timers/promises';
import assert from 'node:assert/strict';
const code = fs.readFileSync(new URL('../src/account.js', import.meta.url), 'utf8'),
  { engine: E, questions: Q, extras: X, data: D } = KC;
let nextSlot = 0;
const s = school(),
  records = [],
  bad = [],
  errors = [],
  N = 30,
  pw = crypto.randomUUID(),
  students = Array.from({ length: N }, (_, i) => ({
    id: 'student-' + i,
    username: 's' + i,
    displayName: '模擬' + i,
    role: 'student',
    className: '模擬班',
    password: pw,
    mustChange: false,
  }));
s.users.push(...students);
let phase = 'setup',
  delay = 0,
  peak = 0,
  active = 0,
  fail = false;
const server = http.createServer(async (req, res) => {
  let chunks = [];
  for await (const b of req) chunks.push(b);
  const r = await s.fetch(
    new Request(url + req.url, { method: req.method, headers: req.headers, body: Buffer.concat(chunks) }),
  );
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + server.address().port;
const summary = (a) => {
  a.sort((x, y) => x - y);
  return [a.length, ...[0.5, 0.95, 1].map((p) => Math.round(a[Math.ceil(a.length * p) - 1]))];
};
function client(user) {
  const m = new Map(),
    events = {};
  let cookie = '';
  const c = {
    user,
    events,
    async fetch(path, o) {
      const t = performance.now(),
        op = path.slice(5),
        ph = phase,
        put = JSON.parse(o.body).put,
        kind = op === 'progress' && Object.keys(put || {}).length ? 'write' : op;
      active++;
      peak = Math.max(peak, active);
      try {
        if (delay) await wait(delay / 2);
        if (fail && kind === 'write' && !bad.includes(user.id)) {
          bad.push(user.id);
          return Response.json({ error: '測試暫時失敗' }, { status: 503 });
        }
        let r = await fetch(url + path, { ...o, headers: { ...o.headers, origin: url, cookie } });
        const ck = r.headers.get('set-cookie');
        if (ck) cookie = ck.split(';')[0];
        const bytes = await r.arrayBuffer();
        if (slow && kind === 'bank') {
          nextSlot = Math.max(nextSlot, performance.now()) + (bytes.byteLength * 8) / 30000;
          await wait(nextSlot - performance.now());
        }
        if (delay) await wait(delay / 2);
        if (!r.ok) errors.push([ph, op, r.status]);
        records.push({ ph, kind, ms: performance.now() - t, size: bytes.byteLength });
        return new Response(bytes, { status: r.status, headers: r.headers });
      } finally {
        active--;
      }
    },
    get(k) {
      return JSON.parse(m.get(this.A.at('sgxz-' + k)) || 'null');
    },
    put(k, v) {
      let key = this.A.at('sgxz-' + k);
      if (v == null) m.delete(key);
      else m.set(key, JSON.stringify(v));
      this.A.changed('sgxz-' + k);
    },
    login() {
      return this.A.login(user.username, user.password);
    },
    snapshot() {
      return ['done', 'stars', 'wrong', 'save', 'learned', 'asks', 'hard'].map((k) => this.get(k));
    },
  };
  const ctx = {
    KC: { cards: KC.cards, extras: X },
    localStorage: {
      setItem: (k, v) => m.set(k, v),
      getItem: (k) => m.get(k) ?? null,
      removeItem: (k) => m.delete(k),
    },
    document: { addEventListener: (k, v) => (events[k] = v) },
    addEventListener: (k, v) => (events[k] = v),
    location: { reload() {} },
    setTimeout: (f, d) => setTimeout(f, d).unref(),
    clearTimeout,
    Blob,
    AbortSignal,
    fetch: c.fetch,
  };
  vm.runInNewContext(code, ctx);
  c.A = ctx.KC.account;
  return c;
}
const all = (cs, fn) => Promise.all(cs.map(fn)),
  batch = async (label, cs, fn) => {
    phase = label;
    let times = await all(cs, async (c, i) => {
      let t = performance.now();
      await fn(c, i);
      return performance.now() - t;
    });
    console.log(label, summary(times));
  };
const until = async (fn) => {
  for (let n = 0; n < 700; n++) {
    if (fn()) return;
    await wait(50);
  }
  throw Error('timeout ' + phase);
};
const bank = Array.from({ length: 300 }, (_, i) => ({
  ...Q.builtin[i % 32],
  id: 'q' + i,
  why: Q.builtin[i % 32].why + '測試用補充說明'.repeat(105),
}));
let count = 0,
  correct = 0;
function advance(c, stop) {
  const g = c.g,
    S = g.S;
  while (!S.over && g.turns < 400) {
    g.turns++;
    for (const a of KC.coach.plan(S, KC.ai.plan)) {
      if (S.over) break;
      if (E.riding(E.active(S)) && a.type !== 'end') continue;
      if (!E.active(S).side && ['attack', 'skill', 'throw', 'toss'].includes(a.type)) {
        const { q } = Q.pick(g, c.A.school.bank.list, 0, c.rand, X.due(c.get('wrong') || [])),
          id = Q.key(q);
        a.level = q.level;
        a.right = c.rand() < 0.8;
        count++;
        if (a.right) {
          g.right++;
          correct++;
        } else Q.miss(g, q, 0);
        let old = c.get('wrong') || [],
          now = X.note(old, id, a.right);
        if (old !== now) c.put('wrong', now);
        c.put('asks', X.count1(c.get('asks') || [], id, a.right));
      }
      E.act(S, a);
      c.put('save', S.over ? null : g);
    }
    if (stop && g.asked >= 1 && !S.over) return;
  }
  assert.equal(S.winner, 0);
  c.put('done', [S.stage]);
  c.put('stars', { [S.stage]: X.stars(S, g) });
}
async function dismiss(cs, teacher) {
  const cls = '模擬班', state = [], seen = [], times = [], received = [];
  const notify = (action, id) => teacher.A.klass.bell(action, cls, id);
  let start;
  for (const [i, c] of cs.entries()) {
    c.A.bell.pause = () => {
      received[i] = performance.now() - start;
      c.put('save', c.g);
    };
    c.A.bell.show = (s) => {
      state[i] = s;
      (seen[i] ||= []).push(s);
      if (s === 'safe') times[i] = performance.now() - start;
    };
  }
  await all(cs, c => c.A.bell.check());
  const ready = await notify('status');
  assert.equal(ready.total, N);
  assert.ok(cs.every(c => c.get('save')));
  start = performance.now();
  const round = await notify('start');
  assert.equal(round.saved, 0);
  fail = slow;
  if (!slow && !process.argv.includes('--poll')) await all(cs, c => c.A.bell.check());
  if (slow) {
    await until(() => bad.length > 0); // 每人查詢時間錯開，第一位剛失敗時就核對
    const mid = await notify('status');
    console.log('故障後首次核對', mid.saved, mid.total, '待確認', mid.pending.length);
    assert.equal(mid.saved, 0);
    assert.equal(mid.pending.length, N);
  }
  await until(() => state.filter(v => v === 'safe').length === N);
  if (slow) { // 每個人都先失敗過、看到等待，補傳成功後才顯示安全
    assert.equal(bad.length, N);
    seen.forEach((l) => assert.ok(l.includes('waiting') && l.indexOf('waiting') < l.indexOf('safe')));
  }
  const confirmed = await notify('status');
  assert.equal(confirmed.saved, N);
  assert.equal(confirmed.pending.length, 0);
  assert.equal(confirmed.id, round.id);
  console.log('收到通知、核對完成（人數、中位、P95、最慢毫秒）', summary(received), summary(times));
  const fresh = students.map(client);
  await all(fresh, c => c.login());
  fresh.forEach((c, i) => {
    assert.equal(c.A.who.name, cs[i].user.displayName);
    assert.deepEqual(c.snapshot(), cs[i].snapshot());
    assert.ok(c.get('save').S);
  });
  assert.equal(errors.length, 0);
  await notify('stop', round.id);
  assert.equal((await notify('status')).id, null);
  console.log('下課通知、核對、30 人換機比對與解除通知都通過');
}

async function main() {
  const teacher = client(s.users.find((u) => u.role === 'teacher'));
  await teacher.login();
  await teacher.A.school.publish(bank, true);
  const cs = students.map(client);
  records.length = 0;
  delay = slow ? 120 : 0;
  await batch('login', cs, (c) => c.login());
  assert.equal(new Set(cs.map((c) => c.A.who.key)).size, N);
  await batch('boot', cs, async (c) => {
    await c.A.boot();
    await until(() => c.A.school.bank?.list.length === 300);
  });
  console.log('bank bytes', records.find((r) => r.kind === 'bank').size);
  const t0 = Date.now();
  phase = 'game';
  cs.forEach((c, i) => {
    let seed = i * 97 + 1;
    c.rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    c.g = {
      S: E.create('daxingshan', seed, true, D.rulesOf('daxingshan')),
      quiz: true,
      wrong: [],
      seen: [],
      asked: 0,
      right: 0,
      turns: 0,
    };
    c.put('learned', ['quiz']);
    advance(c, true);
  });
  console.log('started', Date.now() - t0, cs.filter((c) => c.get('save')).length);
  if (bell) return await dismiss(cs, teacher);
  await until(() => cs.every((c) => !c.get('dirty')));
  console.log('auto ms', Date.now() - t0);
  const mid = students.map(client);
  await batch('mid', mid, (c) => c.login());
  mid.forEach((c, i) => assert.deepEqual(c.snapshot(), cs[i].snapshot()));
  phase = 'battle';
  cs.forEach((c) => {
    c.g = c.get('save');
    advance(c, false);
  });
  console.log('answers', count, correct, 'wins', cs.filter((c) => c.g.S.winner === 0).length);
  fail = slow;
  delay = slow ? 120 : 200;
  const started = performance.now();
  await batch('finish', cs, async (c) => {
    try {
      await c.A.flush();
    } catch (e) {
      if (!slow || e.status !== 503) throw e;
    }
  });
  if (slow) {
    assert.equal(bad.length, N);
    assert.ok(cs.every((c) => c.A.status() === 'retry' && c.get('dirty')));
    // 不做任何操作，等實際計時器自行補傳，不能靠切換分頁或手動 flush。
    await until(() => cs.every((c) => c.A.status() === 'saved' && !c.get('dirty')));
    console.log('自動補傳完成', bad.length, Math.round(performance.now() - started), 'ms');
  }
  assert.ok(cs.every((c) => c.A.status() === 'saved'));
  delay = 0;
  const restored = students.map(client);
  await batch('restore', restored, (c) => c.login());
  restored.forEach((c, i) => {
    assert.deepEqual(c.snapshot(), cs[i].snapshot());
    assert.equal(c.get('save'), null);
    assert.equal(c.A.who.name, students[i].displayName);
  });
  const board = await teacher.A.klass.get('模擬班');
  console.log('teacher', board.students.length);
  assert.deepEqual([board.rate.reduce((n, e) => n + e.asked, 0), board.rate.reduce((n, e) => n + e.right, 0)], [count, correct]); // 全班作答總數要和實際答的一樣
  cs.forEach((c) => {
    const row = board.students.find((v) => v.name === c.user.displayName);
    assert.equal(row.done, 1);
    assert.equal(row.stars, X.count(c.get('stars').daxingshan));
    assert.equal(row.open, X.due(c.get('wrong') || []).length);
  });
  console.log('stats', peak, 'errors', errors, 'records', records.length);
  for (let kind of ['login', 'write', 'bank', 'progress', 'me'])
    console.log(kind, summary(records.filter((r) => r.kind === kind && r.ph !== 'finish').map((r) => r.ms)));
  assert.equal(board.students.length, N);
  assert.equal(errors.length, 0);
  phase = 'offline';
  fail = true;
  bad.length = 0;
  await all(cs, async (c, i) => {
    c.put('learned', ['quiz', 'box']);
    await c.A.flush().catch(() => {});
  });
  assert.equal(bad.length, N);
  fail = false;
  phase = 'retry';
  cs.forEach((c) => c.events.online());
  await until(() => cs.every((c) => !c.get('dirty')));
  const retry = students.map(client);
  await all(retry, (c) => c.login());
  retry.forEach((c, i) => assert.deepEqual(c.snapshot(), cs[i].snapshot()));
  console.log('30 人換裝置、老師統計、重新上線均通過');
}
try { await main(); } finally {
  server.closeAllConnections();
  server.close();
}
