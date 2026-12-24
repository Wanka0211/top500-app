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
    assert.match(home, /<main[^>]*hx-get="\/"/);
    const page = await (await fetch(baseUrl + "/rmax")).text();
    assert.match(page, /<main[^>]*hx-get="\/rmax"/);
    assert.doesNotMatch((await get("/")).html, /<html/);
    assert.equal((await get("/missing")).status, 404);
});

test("homepage: entry level and top 10 of the newest list", async () => {
    const { html, rows } = await get("/");
    assert.match(html, /On the November 2026 list, a computer needed 2\.87 PFlop\/s/);
    assert.equal(rows.length, 10);
    assert.deepEqual([rows[0][0], rows[0][3], rows[0][4]], ["1", "China", "2,198.40"]);
    assert.equal(rows[9][0], "10");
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

test("extra feature: computer search with infinite scroll, and history", async () => {
    const { html, rows } = await get("/systems/179397");
    assert.equal(rows.length, 13);
    assert.deepEqual(rows[0].slice(0, 4), ["June 2024", "9", "148.60", "2,414,592"]);
    assert.deepEqual(rows.at(-1).slice(0, 4), ["June 2018", "1", "122.30", "2,282,544"]);
    assert.equal(html.match(/<svg/g).length, 2);
    assert.doesNotMatch(html, /NaN|undefined/);

    // 逐頁載入直到結束：台灣共 13 台，不重複 / Load every page: Taiwan has 13 computers without duplicates
    const found = [];
    for (let page = 0, more = true; more; page++) {
        const result = await get(`/systems/searchResult?keyword=taiwan&page=${page}`);
        found.push(...[...result.html.matchAll(/href="\/systems\/(\d+)"/g)].map((m) => m[1]));
        more = result.html.includes("revealed");
    }
    assert.equal(found.length, 13);
    assert.equal(new Set(found).size, 13);

    // 萬用字元、SQL 與 HTML 都只當成文字 / Wildcards, SQL, and HTML are treated as plain text
    for (const keyword of ["' OR '1'='1", "%%%", "<script>"]) {
        assert.match((await get(`/systems/searchResult?keyword=${encodeURIComponent(keyword)}`)).html, /No computers match/, keyword);
    }
    assert.equal((await get("/systems/1")).status, 404);
    assert.equal((await get("/systems/abc")).status, 404);
});

test("extra feature: rank of your own computer on every list", async () => {
    const ranks = async (rmax) => (await get(`/compete/result?rmax=${rmax}`)).rows.map((r) => r[1]);
    const { html, rows } = await get("/compete/result?rmax=2");
    assert.equal(rows.length, 18);
    assert.deepEqual(rows.at(-1), ["June 2018", "85", "0.72"]);
    assert.deepEqual(rows.filter((r) => r[0].endsWith("2023")), [["November 2023", "Not listed", "2.02"], ["June 2023", "460", "1.87"]]);
    assert.match(html, /last be listed in June 2023, at number 460/);
    // 畫面顯示的門檻值本身要能進榜 / The entry level shown on the page must be enough to enter
    assert.equal((await ranks("2.87"))[0], "494");
    assert.deepEqual(await ranks("3000"), Array(18).fill("1"));
    assert.deepEqual(await ranks("0.5"), Array(18).fill("Not listed"));
    for (const rmax of ["", "0", "-1", "abc", "Infinity", "100001", "1%20OR%201=1"]) {
        assert.equal((await get(`/compete/result?rmax=${rmax}`)).status, 400, rmax);
    }
    assert.equal((await get("/compete/result")).status, 400);
});

test("extra feature: computers that joined or left since the previous list", async () => {
    const menu = [...(await get("/changes")).html.matchAll(/<option value="\d+">(.*?)</g)].map((m) => m[1]);
    assert.equal(menu.length, 17);
    assert.deepEqual([menu[0], menu.at(-1)], ["November 2026", "November 2018"]);

    const newest = await get("/changes/result?list=43");
    assert.match(newest.html, /Compared with June 2026/);
    assert.match(newest.html, /Joined \(28\)[\s\S]*Left \(28\)/);
    assert.equal(newest.rows.length, 56);
    assert.deepEqual([newest.rows[0][0], newest.rows[0][3]], ["12", "South Korea"]);
    assert.deepEqual([newest.rows[28][0], newest.rows[28][3]], ["349", "United States"]);
    assert.match(newest.html, /href="\/systems\/180515"/);

    assert.match((await get("/changes/result?list=59")).html, /Compared with June 2018[\s\S]*Joined \(154\)[\s\S]*Left \(154\)/);
    for (const list of ["60", "999", "abc", ""]) {
        assert.match((await get(`/changes/result?list=${list}`)).html, /no previous list/, list);
    }
});

test("extra feature: one country across the lists", async () => {
    const page = (await get("/trends")).html;
    const id = (name) => page.match(new RegExp(`<option value="(\\d+)"[^>]*>${name}<`))[1];
    assert.match(page, /selected>Taiwan</);
    const taiwan = await get(`/trends/result?country=${id("Taiwan")}`);
    assert.equal(taiwan.rows.length, 18);
    assert.deepEqual(taiwan.rows[0], ["November 2026", "11", "36", "213.78", "14"]);
    assert.deepEqual(taiwan.rows[4], ["November 2024", "7", "31", "103.54", "11"]);
    assert.deepEqual(taiwan.rows.at(-1), ["June 2018", "1", "148", "1.33", "22"]);
    assert.equal(taiwan.html.match(/<svg/g).length, 2);
    assert.doesNotMatch(taiwan.html, /NaN|undefined/);
    assert.deepEqual((await get(`/trends/result?country=${id("United States")}`)).rows[0], ["November 2026", "163", "2", "7,400.09", "1"]);
    // 沒有電腦上榜的榜單顯示 0 台 / Lists without any computers show 0
    const newZealand = (await get(`/trends/result?country=${id("New Zealand")}`)).rows;
    assert.deepEqual(newZealand[0], ["November 2026", "0", "–", "0.00", "–"]);
    assert.deepEqual(newZealand.at(-1), ["June 2018", "1", "321", "0.91", "27"]);
    for (const country of ["0", "abc", ""]) {
        assert.match((await get(`/trends/result?country=${country}`)).html, /No data found/, country);
    }
});

test("extra feature: computers ordered by efficiency", async () => {
    const newest = await get("/efficiency/result?list=43");
    assert.match(newest.html, /reached 69\.13% of their Rpeak/);
    assert.doesNotMatch(newest.html, /Left out/);
    assert.deepEqual(newest.rows.slice(0, 4).map((r) => [r[0], r[1], r[3], r[6]]), [
        ["1", "98.79%", "Japan", "469"], ["2", "98.53%", "France", "306"],
        ["3", "97.83%", "Japan", "211"], ["4", "96.95%", "Germany", "251"],
    ]);
    // 接近或剛好在進位邊界的值也要正確 / Values near or exactly at a rounding boundary must also be right
    const all = (await Promise.all([...Array(50).keys()].map((page) => get(`/efficiency/result?list=43&page=${page}`)))).flatMap((r) => r.rows);
    assert.equal(all.length, 500);
    assert.equal(all.find((r) => r[6] === "296")[1], "81.10%");
    assert.equal(all.find((r) => r[6] === "240")[1], "58.13%");
    // 逐頁載入 2019 年 11 月：499 台，排除 1 台來源錯誤 / Load every page of November 2019: 499 computers, with 1 source error left out
    assert.match((await get("/efficiency/result?list=57")).html, /Left out: 1 /);
    const rows = [];
    for (let page = 0, more = true; more; page++) {
        const result = await get(`/efficiency/result?list=57&page=${page}`);
        rows.push(...result.rows);
        more = result.html.includes("revealed");
    }
    assert.equal(rows.length, 499);
    assert.equal(new Set(rows.map((r) => r[6])).size, 499);
    assert.deepEqual(rows.map((r) => Number(r[0])), rows.map((r, i) => i + 1));
    const values = rows.map((r) => parseFloat(r[1]));
    assert.deepEqual(values, [...values].sort((a, b) => b - a));
    assert.ok(values[0] <= 100);
    assert.equal(rows.at(-1)[1], "2.14%");
    assert.match((await get("/efficiency/result?list=abc")).html, /No data found/);
});

test("line chart breaks at missing lists", () => {
    const { lineChart, niceMax } = require("../chart");
    const points = [0, 1, 3].map((index) => ({ index, value: 1, label: "" }));
    const chart = lineChart(points, { names: ["a", "b", "c", "d"], ticks: [0, 1] });
    assert.equal(chart.path.replace(/[^ML]/g, ""), "MLM");
    assert.deepEqual([0.7, 1, 148.6, 500, 501].map(niceMax), [1, 1, 200, 500, 1000]);
});
