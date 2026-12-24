const express = require('express');
const { query } = require('../lib/db');
const { badRequest, show } = require('../lib/http');
const { getLists, pick } = require('../lib/lists');

const router = express.Router();

// 名次必須是 1 到 500 的整數 / A rank must be a whole number from 1 to 500
function parseRank(value, fallback) {
  if (value === undefined) return fallback;
  if (!/^\d{1,3}$/.test(value) || Number(value) < 1 || Number(value) > 500) {
    throw badRequest('Enter whole numbers from 1 to 500 for both ranks.');
  }
  return Number(value);
}

// 需求 5：選擇榜單，搜尋名次範圍內的電腦 / Requirement 5: search one list for computers within a rank range
router.get('/', async (req, res) => {
  const lists = await getLists();
  const list = pick(lists, req.query.list, 'list');
  const min = parseRank(req.query.min, 1);
  const max = parseRank(req.query.max, 20);
  if (min > max) throw badRequest('The minimum rank must not be greater than the maximum rank.');

  const rows = await query(
    `SELECT e.rank_no, e.system_id, cm.name AS model, m.name AS manufacturer, si.name AS site,
            c.name AS country, s.name AS segment, e.total_cores,
            e.rmax / 1000000 AS rmax, e.rpeak / 1000000 AS rpeak
     FROM list_entry e
     JOIN computer_model cm ON cm.model_id = e.model_id
     JOIN manufacturer m ON m.manufacturer_id = e.manufacturer_id
     JOIN segment s ON s.segment_id = e.segment_id
     JOIN site si ON si.site_id = e.site_id
     JOIN country c ON c.country_id = si.country_id
     WHERE e.list_id = ? AND e.rank_no BETWEEN ? AND ?
     ORDER BY e.rank_no`,
    [list.id, min, max],
  );

  show(req, res, 'ranks', {
    title: 'Search by rank',
    lists: lists.map((l) => ({ ...l, selected: l === list })),
    min,
    max,
    caption: `Ranks ${min} to ${max}, ${list.name}`,
    rows,
  });
});

module.exports = router;
