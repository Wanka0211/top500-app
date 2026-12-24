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
    let SQL = "SELECT region_id, name FROM region ORDER BY name";
    doSQL(SQL, [], res, function(data) {
        res.render('countries/index', {
            regions: data
        });
    });
});

// 需求 3：選擇區域，列出該區域的國家 / Requirement 3: list the countries in one region
app.get('/result', function (req, res) {
    let SQL = `SELECT c.name AS country, t.name AS continent
               FROM country c
               JOIN continent t ON t.continent_id = c.continent_id
               WHERE c.region_id = ?
               ORDER BY country`;
    doSQL(SQL, [parseInt(req.query.region) || 0], res, function(data) {
        res.render('countries/list', {
            data: data
        });
    });
});

module.exports = app;
