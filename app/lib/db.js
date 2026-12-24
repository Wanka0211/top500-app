const mysql = require('mysql2/promise');
const config = require('../config');

const pool = mysql.createPool({
  ...config.mysql,
  charset: 'utf8mb4',
  // 讓 DECIMAL 以數字而非字串回傳 / Return DECIMAL as numbers instead of strings
  decimalNumbers: true,
  // 只適用於本機或 Compose 私有網路；若資料庫在外部網路，應改用 TLS
  // Only for localhost or the private Compose network; use TLS if the database is on an external network
  allowPublicKeyRetrieval: true,
});

// 以 prepared statement 執行查詢，防止 SQL injection / Run a prepared statement to prevent SQL injection
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

module.exports = { pool, query };
