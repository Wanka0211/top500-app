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

// 選單頁面 / Page with the menu
app.get('/', function (req, res) {
    let SQL = `SELECT list_id, CONCAT(IF(month = 6, 'June', 'November'), ' ', year) AS listname
               FROM top500_list ORDER BY year DESC, month DESC`;
    doSQL(SQL, [], res, function(data) {
        res.render('efficiency/index', {
            lists: data
        });
    });
});

// 效率百分比；CAST 保留足夠的小數位數，避免 MySQL 提早捨入
// Efficiency in percent; CAST keeps enough decimals, so that MySQL does not round too early
const percent = 'CAST(e.rmax * 100 AS DECIMAL(30, 10)) / e.rpeak';

// 自選功能：依效率（Rmax ÷ Rpeak）排序，每次載入 10 筆
// Rmax 不可能超過理論上限 Rpeak，超過的是來源資料錯誤，所以不列入
// Extra feature: computers ordered by efficiency (Rmax ÷ Rpeak), 10 rows at a time
// Rmax cannot exceed the theoretical limit Rpeak, so rows where it does are errors in the source and are left out
app.get('/result', function (req, res) {
    const list = parseInt(req.query.list) || 0;
    const page = Math.min(Math.max(parseInt(req.query.page) || 0, 0), 1000);
    let SQL = `SELECT e.rank_no, e.system_id, cm.name AS model, c.name AS country,
                      FORMAT(e.rmax / 1000000, 2) AS rmax, FORMAT(e.rpeak / 1000000, 2) AS rpeak,
                      FORMAT(${percent}, 2) AS efficiency
               FROM list_entry e
               JOIN computer_model cm ON cm.model_id = e.model_id
               JOIN site si ON si.site_id = e.site_id
               JOIN country c ON c.country_id = si.country_id
               WHERE e.list_id = ? AND e.rmax <= e.rpeak
               ORDER BY ${percent} DESC, e.rank_no
               LIMIT 10 OFFSET ${page * 10}`;
    doSQL(SQL, [list], res, function(data) {
        data.forEach((row, index) => { row.place = page * 10 + index + 1; });
        const values = {
            data: data,
            more: data.length == 10,
            nextPage: `/efficiency/result?list=${list}&page=${page + 1}`
        };
        if( page > 0 ) {
            res.render('efficiency/moreRows', values);
            return;
        }
        // 整期榜單的效率與排除的台數 / Efficiency of the whole list and the number of computers left out
        SQL = `SELECT FORMAT(CAST(SUM(IF(rmax <= rpeak, rmax, 0)) * 100 AS DECIMAL(30, 10)) / SUM(IF(rmax <= rpeak, rpeak, 0)), 2) AS overall,
                      COUNT(IF(rmax > rpeak, 1, NULL)) AS excluded
               FROM list_entry WHERE list_id = ?`;
        doSQL(SQL, [list], res, function(summary) {
            res.render('efficiency/list', { ...values, ...summary[0] });
        });
    });
});

module.exports = app;
