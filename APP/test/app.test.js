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
