const express = require('express');
const db = require('mysql2');

const app = express();

// 樣板引擎：不套用共用版面，因為多數回應只是頁面的一部分
// Template engine: no default layout, because most responses are only part of a page
const {engine} = require('express-handlebars');
app.engine('hbs', engine({
    extname: '.hbs',
    defaultLayout: false,
    partialsDir: 'views'
}));
app.set('view engine', 'hbs');
app.set('views', './views');

// 靜態檔案與前端函式庫 / Static files and frontend libraries
app.use(express.static('public'));
app.use(express.static('node_modules/htmx.org/dist'));
app.use(express.static('node_modules/bootstrap/dist/css'));
app.use(express.static('node_modules/bootstrap/dist/js'));

// 用 connection pool 管理連線，斷線後會自動重新連線；啟動時先測試一次，失敗就結束程式
// Manage connections with a pool, which reconnects after a lost connection; test it once at startup and stop if it fails
const configs = require('./config');
const connection = db.createPool(configs.db);
connection.getConnection( (err, first) => {
    if(err) {
        console.log("Error connecting to database: ", err);
        process.exit(1);
    }
    else {
        console.log("Connected to database");
        first.release();
    }
});

// 整頁請求回傳外框，再由 HTMX 載入 where 指定的內容；HTMX 請求交給後面的 router
// Full-page requests get the frame, which loads the content at "where"; HTMX requests go on to the routers
app.get(/.*/, (req, res, next) => {
    res.vary('HX-Request');
    if( req.get("HX-Request") ) {
        next();
    }
    else {
        res.render('index', {
            title: 'TOP500',
            where: req.url
        });
    }
});

// 首頁與各功能的 router / Routers of the homepage and the features
const home = require('./routes/home');
home.connection = connection;
app.use('/', home);
const rmax = require('./routes/rmax');
rmax.connection = connection;
app.use('/rmax', rmax);
const segments = require('./routes/segments');
segments.connection = connection;
app.use('/segments', segments);
const countries = require('./routes/countries');
countries.connection = connection;
app.use('/countries', countries);
const cores = require('./routes/cores');
cores.connection = connection;
app.use('/cores', cores);
const ranks = require('./routes/ranks');
ranks.connection = connection;
app.use('/ranks', ranks);
const systems = require('./routes/systems');
systems.connection = connection;
app.use('/systems', systems);
const compete = require('./routes/compete');
compete.connection = connection;
app.use('/compete', compete);
const changes = require('./routes/changes');
changes.connection = connection;
app.use('/changes', changes);
const trends = require('./routes/trends');
trends.connection = connection;
app.use('/trends', trends);
const efficiency = require('./routes/efficiency');
efficiency.connection = connection;
app.use('/efficiency', efficiency);

// 找不到頁面 / Page not found
app.use((req, res) => {
    res.status(404).send('<p>Page not found.</p>');
});

// 其他錯誤：細節只寫進記錄 / Other errors: details go only to the log
app.use((err, req, res, next) => {
    console.log(err);
    res.status(500).send('<p class="text-danger">Something went wrong. Please try again.</p>');
});

// 直接執行時才監聽，讓測試可以載入 app / Listen only when run directly, so that tests can load the app
if (require.main === module) {
    app.listen(80, function () {
        console.log('Web server listening on port 80!');
    });
}

module.exports = app;
module.exports.connection = connection;
