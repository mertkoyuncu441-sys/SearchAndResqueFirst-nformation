import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';

test('ekip bildirimi: oluşturma, yalnızca anahtar sahibi günceller, liste anahtar göstermez', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stk-teams-'));
  process.env.DATA_DIR = dir;
  const store = await import('./store.js');
  const { teamsRouter } = await import('./teams.js');
  const express = (await import('express')).default;
  const f = await store.saveForm({ title: 'Test', quake: { lat: 39, lon: 29 }, values: {} });
  const app = express(); app.use(express.json()); app.use('/api/forms', teamsRouter);
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}/api/forms/${f.id}/teams`;
  const j = (r) => r.json().then((b) => ({ status: r.status, b }));
  const send = (url, method, body, key) => fetch(url, { method, headers: { 'content-type': 'application/json', ...(key ? { 'X-Edit-Key': key } : {}) }, body: body && JSON.stringify(body) }).then(j);
  try {
    assert.equal((await send(base, 'POST', { kurum: 'x' })).status, 400);
    const c = await send(base, 'POST', { ekipAdi: 'GEA 2 Ankara', durum: 'yolda', kisi: '24', k9: 2, ussu: 'Ankara' });
    assert.equal(c.status, 200); assert.ok(c.b.key);
    const l = await (await fetch(base)).json();
    assert.equal(l.teams.length, 1); assert.equal(l.teams[0].kisi, 24); assert.ok(!('keyHash' in l.teams[0]));
    assert.equal((await send(`${base}/${c.b.id}`, 'PUT', { durum: 'bolgede' })).status, 403);
    assert.equal((await send(`${base}/${c.b.id}`, 'PUT', { durum: 'bolgede' }, 'yanlis')).status, 403);
    const u = await send(`${base}/${c.b.id}`, 'PUT', { durum: 'bolgede', durumx: 1 }, c.b.key);
    assert.equal(u.b.durum, 'bolgede'); assert.equal(u.b.ekipAdi, 'GEA 2 Ankara');
    assert.equal((await send(`${base}/${c.b.id}`, 'DELETE', null, 'yanlis')).status, 403);
    assert.equal((await send(`${base}/${c.b.id}`, 'DELETE', null, c.b.key)).status, 200);
    assert.equal((await (await fetch(base)).json()).teams.length, 0);
  } finally { srv.close(); }
});
