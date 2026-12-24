const express = require('express');
const { query } = require('../lib/db');
const { show } = require('../lib/http');
const { pick } = require('../lib/lists');

const router = express.Router();

// 需求 3：選擇區域，列出該區域的國家 / Requirement 3: list the countries in one region
router.get('/', async (req, res) => {
  const regions = await query('SELECT region_id AS id, name FROM region ORDER BY name');
  const region = pick(regions, req.query.region, 'region');
  const rows = await query(
    `SELECT c.name AS country, t.name AS continent
     FROM country c
     JOIN continent t ON t.continent_id = c.continent_id
     WHERE c.region_id = ?
     ORDER BY country`,
    [region.id],
  );

  show(req, res, 'countries', {
    title: 'Countries by region',
    regions: regions.map((r) => ({ ...r, selected: r === region })),
    caption: `${region.name} (${rows.length})`,
    rows,
  });
});

module.exports = router;
