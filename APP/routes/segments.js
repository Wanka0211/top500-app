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

// 選單頁面 / Page with the menu
app.get('/', function (req, res) {
    let SQL = `SELECT list_id, CONCAT(IF(month = 6, 'June', 'November'), ' ', year) AS listname
               FROM top500_list ORDER BY year DESC, month DESC`;
    doSQL(SQL, [], res, function(data) {
        res.render('segments/index', {
            lists: data
        });
    });
});

// 需求 2：選擇榜單，由多到少列出各 Segment 的電腦台數
// Requirement 2: for one list, show the number of supercomputers per segment in descending order
app.get('/result', function (req, res) {
    let SQL = `SELECT s.name AS segment, COUNT(*) AS total
               FROM list_entry e
               JOIN segment s ON s.segment_id = e.segment_id
               WHERE e.list_id = ?
               GROUP BY s.segment_id, s.name
               ORDER BY total DESC, segment`;
    doSQL(SQL, [parseInt(req.query.list) || 0], res, function(data) {
        // 長條寬度：與第一筆（最大值）的比例 / Bar width relative to the first row, which is the largest
        data.forEach((row) => { row.width = row.total / data[0].total * 100; });
        res.render('segments/list', {
            data: data
        });
    });
});

module.exports = app;
