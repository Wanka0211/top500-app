// 帳密由環境變數讀取，不寫在程式裡 / Credentials come from environment variables, not from the code
const config = {
    db: {
        host: "mysql",
        user: process.env.MYSQL_USER || "",
        password: process.env.MYSQL_PASSWORD || "",
        database: process.env.MYSQL_DATABASE || "",
        connectTimeout: 60000,
        allowPublicKeyRetrieval: true,
    },
};

module.exports = config;
