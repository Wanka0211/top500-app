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

// 輸入頁面 / Page with the input form
app.get('/', function (req, res) {
    res.render('compete/index');
});

// 自選功能：輸入 Rmax，計算在各期榜單會排第幾名；兩邊都四捨五入到小數兩位，和畫面上的數字一致
// Extra feature: find the rank a given Rmax would get on every list; both sides use two decimals, like the numbers on the pages
app.get('/result', function (req, res) {
    const rmax = Number(req.query.rmax);
    if( !(rmax >= 0.01 && rmax <= 100000) ) {
        res.status(400).send('<p class="text-danger">Enter a number from 0.01 to 100,000.</p>');
        return;
    }
    let SQL = `SELECT CONCAT(IF(l.month = 6, 'June', 'November'), ' ', l.year) AS listname,
                      1 + COUNT(IF(ROUND(e.rmax / 1000000, 2) > CAST(? AS DECIMAL(10, 2)), 1, NULL)) AS your_rank,
                      FORMAT(MIN(e.rmax) / 1000000, 2) AS entry
               FROM top500_list l
               JOIN list_entry e ON e.list_id = l.list_id
               GROUP BY l.list_id, l.year, l.month
               ORDER BY l.year DESC, l.month DESC`;
    doSQL(SQL, [rmax.toFixed(2)], res, function(data) {
        // 超過 500 名就是沒有進榜 / A rank above 500 is not on the list
        data.forEach((row) => { row.listed = row.your_rank <= 500; });
        res.render('compete/list', {
            rmax: rmax.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            data: data,
            stillListed: data[0].listed,
            last: data.find((row) => row.listed),
            oldest: data[data.length - 1]
        });
    });
});

module.exports = app;
