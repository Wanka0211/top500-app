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

// 選單頁面；最舊的榜單沒有前一期，所以不列出 / Page with the menu; the oldest list has no previous list, so it is left out
app.get('/', function (req, res) {
    let SQL = `SELECT list_id, CONCAT(IF(month = 6, 'June', 'November'), ' ', year) AS listname
               FROM top500_list
               WHERE year * 100 + month > (SELECT MIN(year * 100 + month) FROM top500_list)
               ORDER BY year DESC, month DESC`;
    doSQL(SQL, [], res, function(data) {
        res.render('changes/index', {
            lists: data
        });
    });
});

// 在第一個榜單、但不在第二個榜單的電腦 / Computers on the first list that are not on the second list
const onlyInFirst = `SELECT e.rank_no, e.system_id, cm.name AS model, si.name AS site, c.name AS country
                     FROM list_entry e
                     LEFT JOIN list_entry other ON other.list_id = ? AND other.system_id = e.system_id
                     JOIN computer_model cm ON cm.model_id = e.model_id
                     JOIN site si ON si.site_id = e.site_id
                     JOIN country c ON c.country_id = si.country_id
                     WHERE e.list_id = ? AND other.system_id IS NULL
                     ORDER BY e.rank_no`;

// 自選功能：和前一期相比，哪些電腦進榜與掉榜；前後期以年月判斷
// Extra feature: computers that joined or left since the previous list; year and month decide which list is previous
app.get('/result', function (req, res) {
    const list = parseInt(req.query.list) || 0;
    let SQL = `SELECT p.list_id, CONCAT(IF(p.month = 6, 'June', 'November'), ' ', p.year) AS listname
               FROM top500_list p
               JOIN top500_list l ON p.year * 100 + p.month < l.year * 100 + l.month
               WHERE l.list_id = ?
               ORDER BY p.year DESC, p.month DESC
               LIMIT 1`;
    doSQL(SQL, [list], res, function(previous) {
        if( previous.length == 0 ) {
            res.send('<p>There is no previous list to compare with.</p>');
            return;
        }
        doSQL(onlyInFirst, [previous[0].list_id, list], res, function(joined) {
            doSQL(onlyInFirst, [list, previous[0].list_id], res, function(left) {
                res.render('changes/list', {
                    previous: previous[0].listname,
                    tables: [
                        { name: 'Joined', rankName: 'Rank', data: joined },
                        { name: 'Left', rankName: 'Previous rank', data: left }
                    ]
                });
            });
        });
    });
});

module.exports = app;
