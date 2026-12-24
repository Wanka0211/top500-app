const { query } = require('./db');
const { badRequest } = require('./http');

const MONTHS = { 6: 'June', 11: 'November' };

// 榜單的顯示名稱 / Display name of a list
const listName = ({ year, month }) => `${MONTHS[month] || month} ${year}`;

// 取得所有榜單，最新的在前；來源編號是倒序，因此以年月排序
// Get all lists, newest first; source IDs run backwards, so sort by year and month
async function getLists() {
  const rows = await query('SELECT list_id AS id, year, month FROM top500_list ORDER BY year DESC, month DESC');
  return rows.map((row) => ({ id: row.id, name: listName(row) }));
}

// 依 id 找出選項；沒有指定時用第一個，不存在時回報錯誤
// Find an option by ID; use the first when none is given and reject unknown IDs
function pick(options, id, label) {
  if (id === undefined || id === '') return options[0];
  const found = options.find((option) => String(option.id) === id);
  if (!found) throw badRequest(`Unknown ${label}. Please choose one from the menu.`);
  return found;
}

module.exports = { getLists, listName, pick };
