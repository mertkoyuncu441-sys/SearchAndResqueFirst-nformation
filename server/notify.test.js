import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';

test('bildirim: eski deprem atlanır, yeni depremde ntfy JSON gönderilir', async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'stk-notify-'));
  process.env.NTFY_TOPIC = 'stk-test-konu';
  const { notifyQuake, message } = await import('./notify.js');
  const now = new Date(Date.now() + 3 * 3600e3).toISOString(); // TSİ
  const q = { date: now.slice(0, 10), time: now.slice(11, 19), mag: 6.1, magType: 'Mw', depth: 7, region: 'GOKSUN (KAHRAMANMARAS)' };
  const form = { id: 'abc123', il: 'Kahramanmaraş', quake: q };
  assert.match(message(form).title, /Mw 6,1 – Kahramanmaraş/);
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (u, o) => { calls.push([String(u), JSON.parse(o.body)]); return new Response('{}'); };
  try {
    const r = await notifyQuake(form, { baseUrl: 'https://turguz.app' });
    assert.equal(r.ntfy, true);
    assert.equal(calls[0][1].topic, 'stk-test-konu');
    assert.equal(calls[0][1].priority, 5);
    assert.equal(calls[0][1].click, 'https://turguz.app/deprem.html?id=abc123');
    const old = await notifyQuake({ ...form, quake: { ...q, date: '2020-01-01' } });
    assert.equal(old.skipped, 'eski deprem');
    assert.equal(calls.length, 1);
  } finally { globalThis.fetch = real; delete process.env.NTFY_TOPIC; }
});
