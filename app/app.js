const path = require('path');
const express = require('express');
const { engine } = require('express-handlebars');
const config = require('./config');
const features = require('./features');
const { isPartial } = require('./lib/http');

const app = express();
app.disable('x-powered-by');

// Handlebars 樣板與格式化 helper / Handlebars templates and formatting helpers
app.engine('hbs', engine({
  extname: '.hbs',
  helpers: {
    eq: (a, b) => a === b,
    int: (n) => n.toLocaleString('en-US'),
    dec: (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  },
}));
app.set('view engine', 'hbs');
app.set('views', path.join(__dirname, 'views'));

// 靜態檔案；HTMX 由本機套件提供，不依賴外部 CDN / Static files; HTMX is served from the local package, not a CDN
app.use(express.static(path.join(__dirname, 'public')));
app.get('/htmx.min.js', (req, res) => res.sendFile(require.resolve('htmx.org/dist/htmx.min.js')));

// 提供導覽列資料並標示目前頁面 / Provide navigation data and mark the current page
app.use((req, res, next) => {
  res.locals.nav = features.map(({ path: href, title, description }) => ({
    href, title, description, active: req.path === href || req.path.startsWith(`${href}/`),
  }));
  next();
});

app.get('/', (req, res) => res.render('home', { title: 'Overview' }));
features.forEach((feature) => app.use(feature.path, feature.router));

// 找不到頁面 / Page not found
app.use((req, res, next) => next(Object.assign(new Error('Page not found.'), { status: 404 })));

// 統一錯誤處理：細節只寫進記錄，不顯示給使用者 / Error handler: details go to the log, not to the user
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  const message = status === 500 ? 'The data could not be loaded. Please try again.' : err.message;
  res.status(status).vary('HX-Request');
  if (isPartial(req)) return res.render('partials/error', { message, layout: false });
  return res.render('error', { title: 'Error', message });
});

// 直接執行時才監聽，測試可以只載入 app / Listen only when run directly, so tests can load the app
if (require.main === module) {
  app.listen(config.port, () => console.log(`Listening on port ${config.port}`));
}

module.exports = app;
