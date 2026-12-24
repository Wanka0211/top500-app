const express = require('express');
const { query } = require('../lib/db');
const { badRequest, show } = require('../lib/http');
const { getLists, listName, pick } = require('../lib/lists');

const router = express.Router();

// 排序方式白名單；ORDER BY 不能用佔位符 / Allowed sort orders; ORDER BY cannot use placeholders
const ORDERS = {
  list: { name: 'List, then highest Rmax', sql: 'l.year DESC, l.month DESC, rmax DESC' },
  rmax: { name: 'Highest Rmax overall', sql: 'rmax DESC' },
};

// 需求 1：各榜單、各 Segment 的 Rmax 總和（GFlop/s 換算為 PFlop/s）
// Requirement 1: total Rmax per list and segment (converted from GFlop/s to PFlop/s)
router.get('/', async (req, res) => {
  const all = { id: 'all', name: 'All lists' };
  const lists = [all, ...await getLists()];
  const list = pick(lists, req.query.list, 'list');
  const order = req.query.order || 'list';
  if (!Object.hasOwn(ORDERS, order)) throw badRequest('Unknown sort order. Please choose one from the menu.');

  const rows = await query(
    `SELECT l.year, l.month, s.name AS segment, SUM(e.rmax) / 1000000 AS rmax
     FROM list_entry e
     JOIN top500_list l ON l.list_id = e.list_id
     JOIN segment s ON s.segment_id = e.segment_id
     ${list === all ? '' : 'WHERE l.list_id = ?'}
     GROUP BY l.list_id, s.segment_id
     ORDER BY ${ORDERS[order].sql}`,
    list === all ? [] : [list.id],
  );
  const max = Math.max(...rows.map((row) => row.rmax));

  show(req, res, 'rmax', {
    title: 'Rmax by segment',
    lists: lists.map((l) => ({ ...l, selected: l === list })),
    orders: Object.entries(ORDERS).map(([id, o]) => ({ id, name: o.name, selected: id === order })),
    caption: `Total Rmax by segment, ${list.name}`,
    rows: rows.map((row) => ({ ...row, list: listName(row), width: (row.rmax / max) * 100 })),
  });
});

module.exports = router;
