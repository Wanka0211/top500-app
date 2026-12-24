const express = require('express');
const app = express.Router();

// 執行 SQL；失敗時細節只寫進記錄，成功時呼叫 callback
// Run an SQL statement; errors go only to the log, and the callback gets the data on success
function doSQL(SQL, parms, res, callback) {
    app.connection.execute(SQL, parms, function (err, data) {
        if(err) {
            console.log(err);
            res.status(500).send('<p class="alert alert-danger">The data could not be loaded. Please try again.</p>');
        }
        else {
            callback(data);
        }
    });
}

const {lineChart, niceMax} = require('../chart');

// 搜尋頁面 / Search page
app.get('/', function (req, res) {
    res.render('systems/index');
});

// 自選功能：關鍵字搜尋，每次載入 10 筆；子查詢找出每台電腦的最佳名次與最新一期榜單
// Extra feature: keyword search, 10 rows at a time; the subquery finds each computer's best rank and newest list
app.get('/searchResult', function (req, res) {
    const keyword = String(req.query.keyword || '').trim();
    // 把 % 與 _ 當成一般文字 / Treat % and _ as plain text
    const pattern = '%' + keyword.replace(/[\\%_]/g, '\\$&') + '%';
    const page = Math.min(Math.max(parseInt(req.query.page) || 0, 0), 1000);
    let SQL = `SELECT e.system_id, cm.name AS model, m.name AS manufacturer, si.name AS site, c.name AS country,
                      b.best_rank, b.list_count
               FROM (
                   SELECT x.system_id, MIN(x.rank_no) AS best_rank, COUNT(*) AS list_count,
                          MAX(l.year * 100 + l.month) AS newest
                   FROM list_entry x
                   JOIN top500_list l ON l.list_id = x.list_id
                   GROUP BY x.system_id
               ) b
               JOIN list_entry e ON e.system_id = b.system_id
               JOIN top500_list l ON l.list_id = e.list_id AND l.year * 100 + l.month = b.newest
               JOIN computer_model cm ON cm.model_id = e.model_id
               JOIN manufacturer m ON m.manufacturer_id = e.manufacturer_id
               JOIN site si ON si.site_id = e.site_id
               JOIN country c ON c.country_id = si.country_id
               WHERE cm.name LIKE ? OR m.name LIKE ? OR si.name LIKE ? OR c.name LIKE ?
               ORDER BY b.best_rank, e.system_id
               LIMIT 10 OFFSET ${page * 10}`;
    const template = page == 0 ? 'systems/list' : 'systems/moreRows';
    doSQL(SQL, [pattern, pattern, pattern, pattern], res, function(data) {
        res.render(template, {
            data: data,
            more: data.length == 10,
            nextPage: `/systems/searchResult?keyword=${encodeURIComponent(keyword)}&page=${page + 1}`
        });
    });
});

// 單台電腦在各期榜單的名次、效能與設備變化 / One computer's rank, performance, and hardware across the lists
app.get('/:ID', function (req, res) {
    let SQL = `SELECT list_id, CONCAT(IF(month = 6, 'June', 'November'), ' ', year) AS listname
               FROM top500_list ORDER BY year, month`;
    doSQL(SQL, [], res, function(lists) {
        SQL = `SELECT e.list_id, e.rank_no, e.rmax / 1000000 AS rmax, FORMAT(e.rmax / 1000000, 2) AS rmaxText,
                      FORMAT(e.total_cores, 0) AS cores, cm.name AS model, m.name AS manufacturer,
                      si.name AS site, c.name AS country, s.name AS segment
               FROM list_entry e
               JOIN top500_list l ON l.list_id = e.list_id
               JOIN computer_model cm ON cm.model_id = e.model_id
               JOIN manufacturer m ON m.manufacturer_id = e.manufacturer_id
               JOIN segment s ON s.segment_id = e.segment_id
               JOIN site si ON si.site_id = e.site_id
               JOIN country c ON c.country_id = si.country_id
               WHERE e.system_id = ?
               ORDER BY l.year, l.month`;
        doSQL(SQL, [parseInt(req.params.ID) || 0], res, function(data) {
            if( data.length == 0 ) {
                res.status(404).send('<p class="alert alert-warning">Computer not found.</p>');
                return;
            }
            const names = lists.map((l) => l.listname);
            data.forEach((row) => {
                row.index = lists.findIndex((l) => l.list_id == row.list_id);
                row.listname = names[row.index];
            });
            const rankMax = Math.max(5, niceMax(Math.max(...data.map((row) => row.rank_no))));
            const rmaxMax = niceMax(Math.max(...data.map((row) => Number(row.rmax))));
            const rankPoints = data.map((row) => ({ index: row.index, value: row.rank_no, label: `${row.listname}: rank ${row.rank_no}` }));
            const rmaxPoints = data.map((row) => ({ index: row.index, value: Number(row.rmax), label: `${row.listname}: ${row.rmaxText} PFlop/s` }));
            res.render('systems/detail', {
                newest: data[data.length - 1],
                charts: [
                    { name: 'Rank (1 is the fastest)', ...lineChart(rankPoints, { names, ticks: [1, Math.ceil(rankMax / 2), rankMax], inverted: true }) },
                    { name: 'Rmax (PFlop/s)', ...lineChart(rmaxPoints, { names, ticks: [0, rmaxMax / 2, rmaxMax] }) }
                ],
                history: data.reverse()
            });
        });
    });
});

module.exports = app;
