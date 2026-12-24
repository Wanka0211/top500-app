// 需要已載入 ETL 結果的 MySQL；預期值由 data.tsv 獨立算出
// Needs a MySQL database loaded by the ETL; expected values were computed separately from data.tsv
const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');
const { pool } = require('../lib/db');

let server;
let base;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://localhost:${server.address().port}`;
});
after(async () => {
  server.close();
  await pool.end();
});

// 取得頁面，並把表格內容轉成文字陣列 / Get a page and turn its table cells into text arrays
async function get(url, htmx = true) {
  const res = await fetch(base + url, { headers: htmx ? { 'HX-Request': 'true' } : {} });
  const html = await res.text();
  const rows = [...html.matchAll(/<tr>(.*?)<\/tr>/gs)].slice(1).map((tr) => (
    [...tr[1].matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map((td) => td[1].replace(/<[^>]+>/g, '').trim())
  ));
  return { status: res.status, html, rows };
}

test('full page and HTMX fragment', async () => {
  const page = await get('/rmax', false);
  assert.match(page.html, /<!DOCTYPE html>/);
  assert.match(page.html, /<caption>/);
  assert.doesNotMatch((await get('/rmax')).html, /<html/);
  assert.equal((await get('/', false)).status, 200);
  assert.equal((await get('/missing', false)).status, 404);
});

test('requirement 1: total Rmax by segment and list', async () => {
  assert.deepEqual((await get('/rmax?list=43')).rows.map((r) => r.slice(1, 3)), [
    ['Research', '11,918.24'], ['Industry', '4,067.95'], ['Academic', '2,172.28'],
    ['Vendor', '649.61'], ['Others', '648.71'], ['Government', '253.78'],
  ]);
  const all = await get('/rmax');
  assert.equal(all.rows.length, 107);
  assert.equal(all.rows[0][0], 'November 2026');
  assert.equal(all.rows.at(-1)[0], 'June 2018');
  const overall = (await get('/rmax?order=rmax')).rows.map((r) => Number(r[2].replaceAll(',', '')));
  assert.deepEqual(overall, [...overall].sort((a, b) => b - a));
  assert.equal((await get('/rmax?list=999')).status, 400);
  assert.equal((await get('/rmax?order=1;DROP')).status, 400);
  assert.equal((await get('/rmax?list=43&list=44')).status, 400);
});
