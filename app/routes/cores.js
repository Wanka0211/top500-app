const express = require('express');
const { query } = require('../lib/db');
const { show } = require('../lib/http');
const { getLists, pick } = require('../lib/lists');

const router = express.Router();

// 需求 4：選擇國家與榜單，由多到少列出各 Segment 的核心總數
// Requirement 4: for one country and list, show total cores per segment in descending order
router.get('/', async (req, res) => {
  const [countries, lists] = await Promise.all([
    query('SELECT country_id AS id, name FROM country ORDER BY name'),
    getLists(),
  ]);
  const country = pick(countries, req.query.country, 'country');
  const list = pick(lists, req.query.list, 'list');
  const rows = await query(
    `SELECT s.name AS segment, SUM(e.total_cores) AS cores
     FROM list_entry e
     JOIN segment s ON s.segment_id = e.segment_id
     JOIN site si ON si.site_id = e.site_id
     WHERE si.country_id = ? AND e.list_id = ?
     GROUP BY s.segment_id
     ORDER BY cores DESC, segment`,
    [country.id, list.id],
  );

  show(req, res, 'cores', {
    title: 'Cores by country',
    countries: countries.map((c) => ({ ...c, selected: c === country })),
    lists: lists.map((l) => ({ ...l, selected: l === list })),
    caption: `Total cores by segment, ${country.name}, ${list.name}`,
    empty: `${country.name} has no supercomputers in the ${list.name} list.`,
    rows: rows.map((row) => ({ ...row, width: (row.cores / rows[0].cores) * 100 })),
  });
});

module.exports = router;
