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

// 選單頁面：先查國家，再查榜單 / Page with the menus: get the countries, then the lists
app.get('/', function (req, res) {
    doSQL("SELECT country_id, name FROM country ORDER BY name", [], res, function(countries) {
        let SQL = `SELECT list_id, CONCAT(IF(month = 6, 'June', 'November'), ' ', year) AS listname
                   FROM top500_list ORDER BY year DESC, month DESC`;
        doSQL(SQL, [], res, function(lists) {
            res.render('cores/index', {
                countries: countries,
                lists: lists
            });
        });
    });
});

// 需求 4：選擇國家與榜單，由多到少列出各 Segment 的核心總數
// Requirement 4: for one country and list, show total cores per segment in descending order
app.get('/result', function (req, res) {
    let SQL = `SELECT s.name AS segment, SUM(e.total_cores) AS total, FORMAT(SUM(e.total_cores), 0) AS cores
               FROM list_entry e
               JOIN segment s ON s.segment_id = e.segment_id
               JOIN site si ON si.site_id = e.site_id
               WHERE si.country_id = ? AND e.list_id = ?
               GROUP BY s.segment_id, s.name
               ORDER BY total DESC, segment`;
    doSQL(SQL, [parseInt(req.query.country) || 0, parseInt(req.query.list) || 0], res, function(data) {
        // 長條寬度：與第一筆（最大值）的比例 / Bar width relative to the first row, which is the largest
        data.forEach((row) => { row.width = row.total / data[0].total * 100; });
        res.render('cores/list', {
            data: data
        });
    });
});

module.exports = app;
