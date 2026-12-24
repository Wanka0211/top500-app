const express = require('express');
const { query } = require('../lib/db');
const { lineChart, niceMax } = require('../lib/chart');
const { badRequest, show } = require('../lib/http');
const { getLists, listName } = require('../lib/lists');

const router = express.Router();
const LIMIT = 50;

// 自選功能：以關鍵字搜尋電腦，每台顯示最新一期的資料與最佳名次
// Extra feature: search computers by keyword, showing each one's newest details and best rank
router.get('/', async (req, res) => {
  const q = req.query.q === undefined ? '' : req.query.q;
  if (typeof q !== 'string' || q.length > 100) throw badRequest('Enter a keyword of up to 100 characters.');

  // 把 % 與 _ 當成一般文字 / Treat % and _ as plain text
  const pattern = `%${q.trim().replace(/[\\%_]/g, '\\$&')}%`;
  const found = await query(
    `SELECT * FROM (
       SELECT e.system_id, cm.name AS model, m.name AS manufacturer, si.name AS site, c.name AS country,
              MIN(e.rank_no) OVER (PARTITION BY e.system_id) AS best_rank,
              COUNT(*) OVER (PARTITION BY e.system_id) AS list_count,
              ROW_NUMBER() OVER (PARTITION BY e.system_id ORDER BY l.year DESC, l.month DESC) AS newest
       FROM list_entry e
       JOIN top500_list l ON l.list_id = e.list_id
       JOIN computer_model cm ON cm.model_id = e.model_id
       JOIN manufacturer m ON m.manufacturer_id = e.manufacturer_id
       JOIN site si ON si.site_id = e.site_id
       JOIN country c ON c.country_id = si.country_id
     ) latest
     WHERE newest = 1 AND (model LIKE ? OR manufacturer LIKE ? OR site LIKE ? OR country LIKE ?)
     ORDER BY best_rank, system_id
     LIMIT ${LIMIT + 1}`,
    [pattern, pattern, pattern, pattern],
  );
  const rows = found.slice(0, LIMIT);

  show(req, res, 'systems', {
    title: 'Computer history',
    q,
    rows,
    caption: found.length > LIMIT ? `First ${LIMIT} matches, best rank first` : `Matches: ${rows.length}`,
  });
});

// 單台電腦在各期榜單的名次、效能與設備變化 / One computer's rank, performance, and hardware across the lists
router.get('/:id', async (req, res) => {
  if (!/^\d{1,9}$/.test(req.params.id)) throw badRequest('Unknown computer.');
  const [lists, entries] = await Promise.all([
    getLists(),
    query(
      `SELECT e.list_id, l.year, l.month, e.rank_no, e.total_cores, e.rmax / 1000000 AS rmax,
              cm.name AS model, m.name AS manufacturer, si.name AS site, c.name AS country, s.name AS segment
       FROM list_entry e
       JOIN top500_list l ON l.list_id = e.list_id
       JOIN computer_model cm ON cm.model_id = e.model_id
       JOIN manufacturer m ON m.manufacturer_id = e.manufacturer_id
       JOIN segment s ON s.segment_id = e.segment_id
       JOIN site si ON si.site_id = e.site_id
       JOIN country c ON c.country_id = si.country_id
       WHERE e.system_id = ?
       ORDER BY l.year, l.month`,
      [Number(req.params.id)],
    ),
  ]);
  if (entries.length === 0) throw Object.assign(new Error('Computer not found.'), { status: 404 });

  const timeline = lists.reverse();
  const names = timeline.map((l) => l.name);
  const history = entries.map((e) => ({ ...e, list: listName(e), index: timeline.findIndex((l) => l.id === e.list_id) }));
  const rankMax = Math.max(5, niceMax(Math.max(...history.map((e) => e.rank_no))));
  const rmaxMax = niceMax(Math.max(...history.map((e) => e.rmax)));
  const newest = history.at(-1);

  res.render('system', {
    title: newest.model,
    newest,
    charts: [
      {
        name: 'Rank (1 is the fastest)',
        ...lineChart(
          history.map((e) => ({ index: e.index, value: e.rank_no, label: `${e.list}: rank ${e.rank_no}` })),
          { names, ticks: [1, Math.ceil(rankMax / 2), rankMax], inverted: true },
        ),
      },
      {
        name: 'Rmax (PFlop/s)',
        ...lineChart(
          history.map((e) => ({ index: e.index, value: e.rmax, label: `${e.list}: ${e.rmax.toFixed(2)} PFlop/s` })),
          { names, ticks: [0, rmaxMax / 2, rmaxMax] },
        ),
      },
    ],
    history: history.reverse(),
  });
});

module.exports = router;
