const express = require('express');
const { query } = require('../lib/db');
const { show } = require('../lib/http');
const { getLists, pick } = require('../lib/lists');

const router = express.Router();

// 需求 2：選擇榜單，由多到少列出各 Segment 的電腦台數
// Requirement 2: for one list, show the number of supercomputers per segment in descending order
router.get('/', async (req, res) => {
  const lists = await getLists();
  const list = pick(lists, req.query.list, 'list');
  const rows = await query(
    `SELECT s.name AS segment, COUNT(*) AS total
     FROM list_entry e
     JOIN segment s ON s.segment_id = e.segment_id
     WHERE e.list_id = ?
     GROUP BY s.segment_id
     ORDER BY total DESC, segment`,
    [list.id],
  );

  show(req, res, 'segments', {
    title: 'Computers by segment',
    lists: lists.map((l) => ({ ...l, selected: l === list })),
    caption: `Supercomputers by segment, ${list.name}`,
    rows: rows.map((row) => ({ ...row, width: (row.total / rows[0].total) * 100 })),
  });
});

module.exports = router;
