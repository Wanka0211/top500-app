// 使用者輸入有誤時丟出 400 / Throw a 400 for invalid user input
function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

// HTMX 請求只需要片段；找回瀏覽紀錄時仍需要整頁 / HTMX needs only a fragment, except when it restores history
function isPartial(req) {
  return req.get('HX-Request') === 'true' && req.get('HX-History-Restore-Request') !== 'true';
}

// 同一個網址：一般請求回傳整頁，HTMX 請求只回傳結果片段
// One URL: a normal request gets the full page and an HTMX request gets only the results fragment
function show(req, res, view, data) {
  res.vary('HX-Request');
  if (isPartial(req)) return res.render(`partials/${view}`, { ...data, layout: false });
  return res.render(view, data);
}

module.exports = { badRequest, isPartial, show };
