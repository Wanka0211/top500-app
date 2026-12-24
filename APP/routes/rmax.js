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

// 選單頁面 / Page with the menus
app.get('/', function (req, res) {
    let SQL = `SELECT list_id, CONCAT(IF(month = 6, 'June', 'November'), ' ', year) AS listname
               FROM top500_list ORDER BY year DESC, month DESC`;
    doSQL(SQL, [], res, function(data) {
        res.render('rmax/index', {
            lists: data
        });
    });
});

// 需求 1：各榜單、各 Segment 的 Rmax 總和，由大到小排序（GFlop/s 換算為 PFlop/s）；list 為 0 代表全部榜單
// Requirement 1: ordered sum of Rmax per list and segment (GFlop/s converted to PFlop/s); list 0 means all lists
app.get('/result', function (req, res) {
    const list = parseInt(req.query.list) || 0;
    let SQL = `SELECT CONCAT(IF(l.month = 6, 'June', 'November'), ' ', l.year) AS listname, s.name AS segment,
                      SUM(e.rmax) AS total, FORMAT(SUM(e.rmax) / 1000000, 2) AS rmax
               FROM list_entry e
               JOIN top500_list l ON l.list_id = e.list_id
               JOIN segment s ON s.segment_id = e.segment_id
               WHERE ? = 0 OR l.list_id = ?
               GROUP BY l.list_id, l.year, l.month, s.segment_id, s.name`;
    SQL += req.query.order == 'rmax' ? ' ORDER BY total DESC' : ' ORDER BY l.year DESC, l.month DESC, total DESC';
    doSQL(SQL, [list, list], res, function(data) {
        // 長條寬度：與最大值的比例 / Bar width relative to the largest value
        const max = Math.max(...data.map((row) => Number(row.total)));
        data.forEach((row) => { row.width = row.total / max * 100; });
        res.render('rmax/list', {
            data: data
        });
    });
});

module.exports = app;
