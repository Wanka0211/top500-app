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

// 選單頁面 / Page with the search form
app.get('/', function (req, res) {
    let SQL = `SELECT list_id, CONCAT(IF(month = 6, 'June', 'November'), ' ', year) AS listname
               FROM top500_list ORDER BY year DESC, month DESC`;
    doSQL(SQL, [], res, function(data) {
        res.render('ranks/index', {
            lists: data
        });
    });
});

// 需求 5：選擇榜單，搜尋名次範圍內的電腦 / Requirement 5: search one list for computers within a rank range
app.get('/result', function (req, res) {
    const min = Number(req.query.min);
    const max = Number(req.query.max);
    // 名次必須是 1 到 500 的整數，且最小值不大於最大值
    // Ranks must be whole numbers from 1 to 500, and the minimum must not exceed the maximum
    if( !Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max > 500 || min > max ) {
        res.status(400).send('<p class="alert alert-warning">Enter whole numbers from 1 to 500, with the minimum not greater than the maximum.</p>');
        return;
    }
    let SQL = `SELECT e.rank_no, e.system_id, cm.name AS model, m.name AS manufacturer, si.name AS site,
                      c.name AS country, s.name AS segment, FORMAT(e.total_cores, 0) AS cores,
                      FORMAT(e.rmax / 1000000, 2) AS rmax, FORMAT(e.rpeak / 1000000, 2) AS rpeak
               FROM list_entry e
               JOIN computer_model cm ON cm.model_id = e.model_id
               JOIN manufacturer m ON m.manufacturer_id = e.manufacturer_id
               JOIN segment s ON s.segment_id = e.segment_id
               JOIN site si ON si.site_id = e.site_id
               JOIN country c ON c.country_id = si.country_id
               WHERE e.list_id = ? AND e.rank_no BETWEEN ? AND ?
               ORDER BY e.rank_no`;
    doSQL(SQL, [parseInt(req.query.list) || 0, min, max], res, function(data) {
        res.render('ranks/list', {
            data: data
        });
    });
});

module.exports = app;
