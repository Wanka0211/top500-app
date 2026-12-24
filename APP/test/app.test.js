// 需要已載入 ETL 結果的 MySQL；預期值由 data.tsv 獨立算出
// Needs a MySQL database loaded by the ETL; expected values were computed separately from data.tsv
const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const app = require("../app");

let server;
let baseUrl;

before(async () => {
    server = app.listen(0);
    await once(server, "listening");
    baseUrl = `http://localhost:${server.address().port}`;
});

after(() => {
    server.close();
    app.connection.end();
});

// 以 HTMX 請求取得片段，並把表格轉成文字陣列 / Get a fragment as HTMX does and turn its table into text arrays
async function get(url) {
    const response = await fetch(baseUrl + url, { headers: { "HX-Request": "true" } });
    const html = await response.text();
    const rows = [...html.matchAll(/<tr>(.*?)<\/tr>/gs)].map((tr) =>
        [...tr[1].matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((td) => td[1].replace(/<[^>]+>/g, "").trim())
    ).filter((cells) => cells.length > 0);
    return { status: response.status, html, rows };
}

test("full pages get the frame and HTMX requests get a fragment", async () => {
    const home = await (await fetch(baseUrl + "/")).text();
    assert.match(home, /<!DOCTYPE html>/);
    assert.match(home, /TOP500 supercomputers/);
    const page = await (await fetch(baseUrl + "/rmax")).text();
    assert.match(page, /<main[^>]*hx-get="\/rmax"/);
    assert.doesNotMatch((await get("/")).html, /<html/);
    assert.equal((await get("/missing")).status, 404);
});

test("requirement 1: ordered sum of Rmax by segment and list", async () => {
    assert.match((await get("/rmax")).html, /November 2026/);
    assert.deepEqual((await get("/rmax/result?list=43&order=list")).rows.map((r) => r.slice(0, 3)), [
        ["November 2026", "Research", "11,918.24"], ["November 2026", "Industry", "4,067.95"],
        ["November 2026", "Academic", "2,172.28"], ["November 2026", "Vendor", "649.61"],
        ["November 2026", "Others", "648.71"], ["November 2026", "Government", "253.78"],
    ]);
    const all = (await get("/rmax/result?list=0")).rows;
    assert.equal(all.length, 107);
    assert.equal(all[0][0], "November 2026");
    assert.equal(all.at(-1)[0], "June 2018");
    const overall = (await get("/rmax/result?list=0&order=rmax")).rows.map((r) => Number(r[2].replaceAll(",", "")));
    assert.deepEqual(overall, [...overall].sort((a, b) => b - a));
    assert.match((await get("/rmax/result?list=999")).html, /No data found/);
});

test("requirement 2: number of supercomputers by segment", async () => {
    assert.deepEqual((await get("/segments/result?list=43")).rows.map((r) => r.slice(0, 2)), [
        ["Research", "150"], ["Industry", "146"], ["Academic", "140"],
        ["Government", "29"], ["Vendor", "22"], ["Others", "13"],
    ]);
    // 2018 年的榜單原本使用數字代碼 / The 2018 lists used numeric codes in the source
    assert.deepEqual((await get("/segments/result?list=60")).rows[0].slice(0, 2), ["Industry", "284"]);
    assert.match((await get("/segments/result?list=abc")).html, /No data found/);
});

test("requirement 3: countries in a region", async () => {
    const ids = [...(await get("/countries")).html.matchAll(/<option value="(\d+)"/g)].map((m) => m[1]);
    const results = await Promise.all(ids.map((id) => get(`/countries/result?region=${id}`)));
    assert.deepEqual(results[0].rows, [["Australia", "Oceania"], ["New Zealand", "Oceania"]]);
    const names = results.flatMap((r) => r.rows.map((row) => row[0]));
    assert.equal(ids.length, 7);
    assert.equal(names.length, 49);
    assert.equal(new Set(names).size, 49);
    assert.match((await get("/countries/result")).html, /No data found/);
});

test("requirement 4: total cores by segment for a country and list", async () => {
    const { html } = await get("/cores");
    const id = (name) => html.match(new RegExp(`<option value="(\\d+)">${name}<`))[1];
    assert.deepEqual((await get(`/cores/result?country=${id("Taiwan")}&list=43`)).rows.map((r) => r.slice(0, 2)), [
        ["Research", "557,184"], ["Government", "276,480"], ["Vendor", "143,360"], ["Industry", "112,640"],
    ]);
    // 2018 年的來源寫成 "Korea, South" / The source used "Korea, South" in 2018
    assert.deepEqual((await get(`/cores/result?country=${id("South Korea")}&list=60`)).rows.map((r) => r.slice(0, 2)), [
        ["Research", "709,220"], ["Industry", "134,080"],
    ]);
    assert.match((await get(`/cores/result?country=${id("New Zealand")}&list=43`)).html, /no supercomputers/);
});

test("requirement 5: computers within a rank range", async () => {
    const { rows } = await get("/ranks/result?list=43&min=1&max=3");
    assert.deepEqual(rows.map((r) => [r[0], r[3], r[5], r[6]]), [
        ["1", "China", "13,789,440", "2,198.40"],
        ["2", "United States", "11,340,000", "1,809.00"],
        ["3", "United States", "9,066,176", "1,353.00"],
    ]);
    assert.equal((await get("/ranks/result?list=60&min=500&max=500")).rows.length, 1);
    assert.equal((await get("/ranks/result?list=43&min=1&max=500")).rows.length, 500);
    for (const range of ["min=5&max=4", "min=0&max=9", "min=1&max=501", "min=1.5&max=9", "min=&max=9", "min=1", "min=1%20OR%201=1&max=9"]) {
        assert.equal((await get(`/ranks/result?list=43&${range}`)).status, 400, range);
    }
});
