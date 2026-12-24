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

// 首頁：最新一期榜單的進榜門檻與前 10 名 / Homepage: entry level and top 10 of the newest list
app.get('/', function (req, res) {
    let SQL = `SELECT l.list_id, CONCAT(IF(l.month = 6, 'June', 'November'), ' ', l.year) AS listname,
                      FORMAT(MIN(e.rmax) / 1000000, 2) AS entry
               FROM top500_list l
               JOIN list_entry e ON e.list_id = l.list_id
               GROUP BY l.list_id, l.year, l.month
               ORDER BY l.year DESC, l.month DESC
               LIMIT 1`;
    doSQL(SQL, [], res, function(newest) {
        SQL = `SELECT e.rank_no, e.system_id, cm.name AS model, si.name AS site, c.name AS country,
                      FORMAT(e.rmax / 1000000, 2) AS rmax
               FROM list_entry e
               JOIN computer_model cm ON cm.model_id = e.model_id
               JOIN site si ON si.site_id = e.site_id
               JOIN country c ON c.country_id = si.country_id
               WHERE e.list_id = ? AND e.rank_no <= 10
               ORDER BY e.rank_no`;
        doSQL(SQL, [newest[0].list_id], res, function(data) {
            res.render('home', {
                newest: newest[0],
                data: data
            });
        });
    });
});

module.exports = app;
