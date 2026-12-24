const express = require('express');
const app = express.Router();

// 執行 SQL；失敗時細節只寫進記錄，成功時呼叫 callback
// Run an SQL statement; errors go only to the log, and the callback gets the data on success
function doSQL(SQL, parms, res, callback) {
    app.connection.execute(SQL, parms, function (err, data) {
        if(err) {
            console.log(err);
            res.status(500).send('<p class="text-danger">The data could not be loaded. Please try again.</p>');
        }
        else {
            callback(data);
        }
    });
}

const {lineChart, niceMax} = require('../chart');

// 選單頁面，預設選臺灣 / Page with the menu; Taiwan is selected at first
app.get('/', function (req, res) {
    doSQL("SELECT country_id, name, name = 'Taiwan' AS selected FROM country ORDER BY name", [], res, function(data) {
        res.render('trends/index', {
            countries: data
        });
    });
});

// 每期榜單、每個國家的台數、最佳名次與 Rmax 總和 / Computers, best rank, and total Rmax of every country on every list
const totals = `SELECT e.list_id, si.country_id, COUNT(*) AS total, MIN(e.rank_no) AS best_rank, SUM(e.rmax) AS rmax
                FROM list_entry e
                JOIN site si ON si.site_id = e.site_id
                GROUP BY e.list_id, si.country_id`;

// 自選功能：一個國家在各期榜單的變化；世界排名 = 1 + Rmax 總和更高的國家數
// Extra feature: one country across the lists; its world rank is 1 + the number of countries with a higher total Rmax
app.get('/result', function (req, res) {
    let SQL = `SELECT CONCAT(IF(l.month = 6, 'June', 'November'), ' ', l.year) AS listname,
                      IFNULL(mine.total, 0) AS total, mine.best_rank,
                      IFNULL(mine.rmax, 0) / 1000000 AS rmax, FORMAT(IFNULL(mine.rmax, 0) / 1000000, 2) AS rmaxText,
                      IF(mine.total IS NULL, NULL, 1 + COUNT(other.country_id)) AS world_rank
               FROM top500_list l
               LEFT JOIN (${totals}) mine ON mine.list_id = l.list_id AND mine.country_id = ?
               LEFT JOIN (${totals}) other ON other.list_id = l.list_id AND other.rmax > mine.rmax
               GROUP BY l.list_id, l.year, l.month, mine.total, mine.best_rank, mine.rmax
               ORDER BY l.year, l.month`;
    doSQL(SQL, [parseInt(req.query.country) || 0], res, function(data) {
        if( data.every((row) => row.total == 0) ) {
            res.send('<p>No data found for this selection.</p>');
            return;
        }
        const names = data.map((row) => row.listname);
        const totalMax = niceMax(Math.max(...data.map((row) => row.total)));
        const rmaxMax = niceMax(Math.max(...data.map((row) => Number(row.rmax))));
        const totalPoints = data.map((row, index) => ({ index, value: row.total, label: `${row.listname}: ${row.total}` }));
        const rmaxPoints = data.map((row, index) => ({ index, value: Number(row.rmax), label: `${row.listname}: ${row.rmaxText} PFlop/s` }));
        res.render('trends/list', {
            charts: [
                // 台數是整數，刻度也只用整數 / Computers are whole numbers, so only whole ticks are used
                { name: 'Computers', ...lineChart(totalPoints, { names, ticks: [0, totalMax / 2, totalMax].filter(Number.isInteger) }) },
                { name: 'Total Rmax (PFlop/s)', ...lineChart(rmaxPoints, { names, ticks: [0, rmaxMax / 2, rmaxMax] }) }
            ],
            data: data.reverse()
        });
    });
});

module.exports = app;
