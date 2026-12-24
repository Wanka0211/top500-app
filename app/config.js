// 連線設定一律讀環境變數，密碼不寫在程式裡 / Read connection settings from environment variables; no password in code
module.exports = {
  port: Number(process.env.PORT) || 3000,
  mysql: {
    host: process.env.MYSQL_HOST || 'localhost',
    port: Number(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE || 'top500',
  },
};
