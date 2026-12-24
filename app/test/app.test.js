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

test('requirement 2: number of computers by segment', async () => {
  assert.deepEqual((await get('/segments?list=43')).rows.map((r) => r.slice(0, 2)), [
    ['Research', '150'], ['Industry', '146'], ['Academic', '140'],
    ['Government', '29'], ['Vendor', '22'], ['Others', '13'],
  ]);
  // 2018 年的榜單原本使用數字代碼 / The 2018 lists used numeric codes in the source
  assert.deepEqual((await get('/segments?list=60')).rows[0].slice(0, 2), ['Industry', '284']);
  assert.equal((await get('/segments?list=abc')).status, 400);
});

test('requirement 3: countries in a region', async () => {
  assert.deepEqual((await get('/countries')).rows, [['Australia', 'Oceania'], ['New Zealand', 'Oceania']]);
  const { html } = await get('/countries', false);
  const ids = [...html.matchAll(/<option value="(\d+)"/g)].map((m) => m[1]);
  const names = (await Promise.all(ids.map((id) => get(`/countries?region=${id}`)))).flatMap((r) => r.rows.map((row) => row[0]));
  assert.equal(ids.length, 7);
  assert.equal(new Set(names).size, 49);
  assert.equal(names.length, 49);
  assert.equal((await get('/countries?region=99')).status, 400);
});

test('requirement 4: total cores by segment for a country and list', async () => {
  const { html } = await get('/cores', false);
  const id = (name) => html.match(new RegExp(`<option value="(\\d+)"[^>]*>${name}<`))[1];
  assert.deepEqual((await get(`/cores?country=${id('Taiwan')}&list=43`)).rows.map((r) => r.slice(0, 2)), [
    ['Research', '557,184'], ['Government', '276,480'], ['Vendor', '143,360'], ['Industry', '112,640'],
  ]);
  // 2018 年的來源寫成 "Korea, South" / The source used "Korea, South" in 2018
  assert.deepEqual((await get(`/cores?country=${id('South Korea')}&list=60`)).rows.map((r) => r.slice(0, 2)), [
    ['Research', '709,220'], ['Industry', '134,080'],
  ]);
  assert.match((await get(`/cores?country=${id('New Zealand')}&list=43`)).html, /has no supercomputers/);
  assert.equal((await get('/cores?country=0')).status, 400);
});

test('requirement 5: computers within a rank range', async () => {
  const { rows } = await get('/ranks?list=43&min=1&max=3');
  assert.deepEqual(rows.map((r) => [r[0], r[3], r[5], r[6]]), [
    ['1', 'China', '13,789,440', '2,198.40'],
    ['2', 'United States', '11,340,000', '1,809.00'],
    ['3', 'United States', '9,066,176', '1,353.00'],
  ]);
  assert.equal((await get('/ranks?list=60&min=500&max=500')).rows.length, 1);
  assert.equal((await get('/ranks?min=1&max=500')).rows.length, 500);
  for (const range of ['min=5&max=4', 'min=0&max=9', 'min=1&max=501', 'min=1.5&max=9', 'min=&max=9', 'min=1%20OR%201=1&max=9']) {
    assert.equal((await get(`/ranks?${range}`)).status, 400, range);
  }
});

test('extra feature: computer search and history', async () => {
  const { html, rows } = await get('/systems/179397', false);
  assert.equal(rows.length, 13);
  assert.deepEqual(rows[0].slice(0, 4), ['June 2024', '9', '148.60', '2,414,592']);
  assert.deepEqual(rows.at(-1).slice(0, 4), ['June 2018', '1', '122.30', '2,282,544']);
  assert.equal(html.match(/<svg/g).length, 2);
  assert.doesNotMatch(html, /NaN|undefined/);

  assert.equal((await get('/systems')).rows.length, 50);
  assert.ok((await get('/systems?q=taiwan')).rows.every((r) => r.join(' ').toLowerCase().includes('taiwan')));
  // 萬用字元、SQL 與 HTML 都只當成文字 / Wildcards, SQL, and HTML are treated as plain text
  for (const q of ["' OR '1'='1", '%25%25%25', '<script>alert(1)</script>']) {
    const page = await get(`/systems?q=${q}`, false);
    assert.match(page.html, /No computers match/, q);
    assert.doesNotMatch(page.html, /<script>alert/);
  }
  assert.equal((await get('/systems/1', false)).status, 404);
  assert.equal((await get('/systems/abc', false)).status, 400);
});

test('line chart breaks at missing lists', () => {
  const { lineChart, niceMax } = require('../lib/chart');
  const chart = lineChart([0, 1, 3].map((index) => ({ index, value: 1, label: '' })), { names: ['a', 'b', 'c', 'd'], ticks: [0, 1] });
  assert.equal(chart.path.replace(/[^ML]/g, ''), 'MLM');
  assert.deepEqual([0.7, 1, 148.6, 500, 501].map(niceMax), [1, 1, 200, 500, 1000]);
});
