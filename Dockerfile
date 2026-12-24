# 以 Node.js 為基礎 / Start from Node.js
FROM node:latest

# 專案放在 /app / The project goes to /app
WORKDIR /app
COPY APP .

# 安裝套件與 nodemon / Install the packages and nodemon
RUN npm install
RUN npm install -g nodemon

# 啟動網頁伺服器 / Start the web server
EXPOSE 80
CMD ["nodemon", "-L", "app.js"]
