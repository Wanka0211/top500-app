# TOP500 Supercomputers – Final Exam

軟體工程（CT5805701）期末 take-home 專案：把 TOP500 超級電腦資料（2018–2026，共 18 期榜單）正規化後存入資料庫，並以三層式網頁應用程式查詢。

Software Engineering final exam project: normalize the TOP500 data (18 lists, 2018–2026) into a database and query it through a three-tier web application.

## Quick start / 快速啟動

```sh
git clone https://github.com/Wanka0211/top500-app.git
cd top500-app
docker compose up
```

Then open <http://localhost:20250>. The first start takes longer because it builds the image and runs the ETL.

接著開啟 <http://localhost:20250>。第一次啟動會建置映像檔並執行 ETL，需要較久的時間。

## Tech stack / 使用技術

HTML + CSS (Bootstrap 5) + HTMX 4, Express 5 (Node.js) with Handlebars, MySQL, Docker Compose

## Progress / 進度

- [x] Task 1: GitHub repository / 建立 repo
- [x] Task 2: Database design & normalization / 資料庫設計與正規化
- [x] Task 3: ETL using SQL / 以 SQL 進行 ETL
- [x] Task 4: Three-tier web application / 三層式網頁應用程式
- [x] Task 5: Deployment with Docker Compose / 以 Docker Compose 部署

## Task 2: Database design / 資料庫設計

### E-R model / E-R 圖

```mermaid
erDiagram
    region ||--o{ country : "groups"
    continent ||--o{ country : "contains"
    country ||--o{ site : "hosts"
    top500_list ||--o{ list_entry : "ranks"
    site ||--o{ list_entry : "operates"
    segment ||--o{ list_entry : "classifies"
    manufacturer ||--o{ list_entry : "builds"
    computer_model ||--o{ list_entry : "describes"

    region {
        int region_id PK
        varchar name UK
    }
    continent {
        int continent_id PK
        varchar name UK
    }
    country {
        int country_id PK
        varchar name UK
        int region_id FK
        int continent_id FK
    }
    site {
        int site_id PK "SiteID in source"
        varchar name "not unique"
        int country_id FK
    }
    top500_list {
        int list_id PK "List in source"
        int year "UNIQUE (year, month)"
        int month
    }
    segment {
        int segment_id PK "1, 3, 4, 5, 6, 7"
        varchar name UK
    }
    manufacturer {
        int manufacturer_id PK
        varchar name UK
    }
    computer_model {
        int model_id PK
        varchar name UK
    }
    list_entry {
        int list_id PK, FK "UNIQUE (list_id, system_id)"
        int rank_no PK "Rank in source"
        int system_id "SystemID in source"
        int manufacturer_id FK
        int model_id FK
        int site_id FK
        int segment_id FK
        int year_appear
        int total_cores
        decimal rmax "GFlop/s"
        decimal rpeak "GFlop/s"
    }
```

Every relationship is one-to-many. `list_entry` resolves the many-to-many relationships between lists and sites, segments, manufacturers, and models.

所有關聯都是一對多；榜單與機構、Segment、廠商、型號之間的多對多關係，由 `list_entry` 拆解。

### Normalization / 正規化

The functional dependencies below were checked against all 9,000 rows after cleaning.

以下相依性都以清理後的 9,000 筆資料驗證過。

| Form | How the design conforms / 如何符合 |
|---|---|
| **1NF** | Every column holds one value and every table has a primary key. Labels such as `IBM / NVIDIA / Mellanox` are kept as one vendor label, as published by TOP500. <br> 每欄只存一個值，每張表都有主鍵。`IBM / NVIDIA / Mellanox` 這類寫法視為 TOP500 公布的單一廠商名稱。 |
| **2NF** | `list_entry` is the only table with a composite key, `(list_id, rank_no)`. No non-key column depends on `list_id` or `rank_no` alone; `year` and `month` depend only on the list, so they are in `top500_list`. <br> 只有 `list_entry` 使用複合主鍵，非鍵欄位都不只依賴其中一部分；年、月只依賴榜單，因此放在 `top500_list`。 |
| **3NF** | Transitive dependencies are moved out: `site_id → site name, country` to `site`, and `country → region, continent` to `country`. <br> 遞移相依已拆出：機構決定名稱與國家，放在 `site`；國家決定區域與洲，放在 `country`。 |

### Design decisions / 設計決策

- **No `system` table / 沒有獨立的「電腦」表**: one `SystemID` can have different values on different lists for manufacturer, model, site, segment, year, cores, Rmax, and Rpeak, because machines are upgraded and records are revised. These columns depend on the list entry, not on `SystemID`. `(list_id, system_id)` is a candidate key.
  同一個 `SystemID` 的廠商、型號、機構、核心數與效能等會隨榜單改變，因此這些欄位依賴「該期榜單的紀錄」，而非 `SystemID`。
- **Segment is stored per entry / Segment 存在榜單紀錄**: NVIDIA Corporation (site 48448) is `Industry` up to 2020-06 and `Vendor` from 2020-11. Storing the segment in `site` would change 16 historical rows.
  NVIDIA 的分類在 2020-11 由 `Industry` 改為 `Vendor`，若存在 `site` 會改變 16 筆歷史資料。
- **Region and continent are independent / 區域與洲互相獨立**: "Europe and Northern America" spans two continents, and Asia spans several regions, so `country` references both.
  一個區域可能跨洲，一個洲也可能包含多個區域，因此 `country` 分別參照兩者。
- **`year` and `month` identify the newest list / 以年月判斷最新榜單**: list numbers in the source run backwards (60 is 2018-06, 43 is 2026-11).
  原始資料的榜單編號是倒序，不能用編號大小判斷新舊。

### Data cleaning rules / 資料清理規則

These rules are applied by the `clean_data` view in Task 3. / 這些規則由 Task 3 的 `clean_data` view 執行。

| Source issue / 原始問題 | Rule / 處理方式 |
|---|---|
| Segment is a numeric code on the 2018–2019 lists | 1 = Academic, 3 = Government, 4 = Industry, 5 = Others, 6 = Research, 7 = Vendor. Inferred by matching the same `SystemID` on later lists. / 以同一 `SystemID` 在後期榜單的名稱推得 |
| `Korea, South`, `Czech Republic` | `South Korea`, `Czechia` |
| Taiwan's region lacks the `(UN SDG)` suffix | Remove the suffix from every region / 所有區域一律去除後綴 |
| `DELL EMC`, `Dell EMC` | `Dell EMC` |
| Leading or trailing spaces in names | Trim / 去除前後空白 |
| A site was renamed over time | Keep the name on the newest list / 保留最新一期的名稱 |

The source labels Rmax and Rpeak as TFlop/s, but the values are in GFlop/s: Summit is listed as 122,300,000, while its published Rmax was 122,300 TFlop/s. Source values are stored unchanged.

原始欄位標示為 TFlop/s，但數值實際是 GFlop/s；資料庫保留原始數值，不做換算。

## Task 3: ETL using SQL / 以 SQL 進行 ETL

The source file is [`data/data.tsv`](data/data.tsv). The scripts run in this order on `mysql:latest`:

原始資料是 [`data/data.tsv`](data/data.tsv)，以下腳本在 `mysql:latest` 依序執行：

1. [`DBMS/00_copy_data.sh`](DBMS/00_copy_data.sh) copies the TSV into the folder that MySQL can read / 把 TSV 複製到 MySQL 可讀取的資料夾
2. [`DBMS/01_schema.sql`](DBMS/01_schema.sql) creates the tables / 建立資料表
3. [`DBMS/02_etl.sql`](DBMS/02_etl.sql) loads the TSV unchanged, cleans it, fills the tables, and checks the result / 原樣匯入 TSV、清理、拆表並檢查結果

### Create tables / 建立資料表

```sql
-- 使用 utf8mb4 連線，正確處理非英文字元 / Use a utf8mb4 connection for non-English characters
SET NAMES utf8mb4;

-- 建立區域表 / Create the region table
CREATE TABLE region (
    region_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(60) NOT NULL UNIQUE
);

-- 建立洲表 / Create the continent table
CREATE TABLE continent (
    continent_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(30) NOT NULL UNIQUE
);

-- 建立國家表，分別參照區域與洲 / Create the country table, which references region and continent separately
CREATE TABLE country (
    country_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(60) NOT NULL UNIQUE,
    region_id INT NOT NULL,
    continent_id INT NOT NULL,
    FOREIGN KEY (region_id) REFERENCES region (region_id),
    FOREIGN KEY (continent_id) REFERENCES continent (continent_id)
);

-- 建立機構表，沿用來源的 SiteID；不同機構可能同名 / Create the site table with the source SiteID; different sites can share a name
CREATE TABLE site (
    site_id INT PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    country_id INT NOT NULL,
    FOREIGN KEY (country_id) REFERENCES country (country_id)
);

-- 建立榜單表，每個年月只有一期 / Create the list table, with one list per year and month
CREATE TABLE top500_list (
    list_id INT PRIMARY KEY,
    year SMALLINT NOT NULL,
    month TINYINT NOT NULL CHECK (month BETWEEN 1 AND 12),
    UNIQUE (year, month)
);

-- 建立 Segment 表，沿用來源的數字代碼 / Create the segment table with the numeric codes from the source
CREATE TABLE segment (
    segment_id INT PRIMARY KEY,
    name VARCHAR(20) NOT NULL UNIQUE
);

-- 建立廠商表 / Create the manufacturer table
CREATE TABLE manufacturer (
    manufacturer_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

-- 建立電腦型號表 / Create the computer model table
CREATE TABLE computer_model (
    model_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE
);

-- 建立榜單紀錄表，每期榜單的每個名次一筆；rmax 與 rpeak 單位為 GFlop/s
-- Create the list entry table, one row per rank per list; rmax and rpeak are in GFlop/s
CREATE TABLE list_entry (
    list_id INT NOT NULL,
    rank_no SMALLINT NOT NULL CHECK (rank_no BETWEEN 1 AND 500),
    system_id INT NOT NULL,
    manufacturer_id INT NOT NULL,
    model_id INT NOT NULL,
    site_id INT NOT NULL,
    segment_id INT NOT NULL,
    year_appear SMALLINT NOT NULL,
    total_cores INT NOT NULL,
    rmax DECIMAL(13, 1) NOT NULL,
    rpeak DECIMAL(13, 1) NOT NULL,
    PRIMARY KEY (list_id, rank_no),
    UNIQUE (list_id, system_id),
    FOREIGN KEY (list_id) REFERENCES top500_list (list_id),
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturer (manufacturer_id),
    FOREIGN KEY (model_id) REFERENCES computer_model (model_id),
    FOREIGN KEY (site_id) REFERENCES site (site_id),
    FOREIGN KEY (segment_id) REFERENCES segment (segment_id)
);
```

### Extract, transform, load / 擷取、轉換、載入

```sql
-- 使用 utf8mb4 連線，正確處理非英文字元 / Use a utf8mb4 connection for non-English characters
SET NAMES utf8mb4;

-- ========== Extract / 擷取 ==========

-- 建立暫存表，欄位與 TSV 相同且全為文字 / Create a staging table with the same columns as the TSV, all as text
CREATE TABLE original (
    `List` VARCHAR(255),
    `Year` VARCHAR(255),
    `Month` VARCHAR(255),
    `Rank` VARCHAR(255),
    `SystemID` VARCHAR(255),
    `Manufacturer` VARCHAR(255),
    `Computer` VARCHAR(255),
    `Rmax [TFlop/s]` VARCHAR(255),
    `Rpeak [TFlop/s]` VARCHAR(255),
    `Country` VARCHAR(255),
    `YearAppear` VARCHAR(255),
    `TotalCores` VARCHAR(255),
    `Segment` VARCHAR(255),
    `SiteID` VARCHAR(255),
    `Site` VARCHAR(255),
    `Region` VARCHAR(255),
    `Continent` VARCHAR(255)
);

-- 原樣匯入 TSV，略過標題列，不解讀引號與反斜線 / Load the TSV unchanged, skip the header, and treat quotes and backslashes as plain text
LOAD DATA INFILE '/var/lib/mysql-files/data.tsv'
INTO TABLE original
CHARACTER SET utf8mb4
FIELDS TERMINATED BY '\t' ESCAPED BY ''
LINES TERMINATED BY '\n'
IGNORE 1 LINES;

-- ========== Transform / 轉換 ==========

-- 建立清理用的 view：去除空白、統一名稱、把 Segment 代碼轉成名稱、轉換數值型別；不修改原始資料
-- Create a cleaning view: trim spaces, unify names, turn segment codes into names, and convert numbers; the raw data is not modified
CREATE VIEW clean_data AS
SELECT
    CAST(`List` AS UNSIGNED) AS list_id,
    CAST(`Year` AS UNSIGNED) AS year,
    CAST(`Month` AS UNSIGNED) AS month,
    CAST(`Rank` AS UNSIGNED) AS rank_no,
    CAST(`SystemID` AS UNSIGNED) AS system_id,
    CASE TRIM(`Manufacturer`)
        WHEN 'DELL EMC' THEN 'Dell EMC'
        ELSE TRIM(`Manufacturer`)
    END AS manufacturer,
    TRIM(`Computer`) AS model,
    CAST(`Rmax [TFlop/s]` AS DECIMAL(13, 1)) AS rmax,
    CAST(`Rpeak [TFlop/s]` AS DECIMAL(13, 1)) AS rpeak,
    CASE TRIM(`Country`)
        WHEN 'Korea, South' THEN 'South Korea'
        WHEN 'Czech Republic' THEN 'Czechia'
        ELSE TRIM(`Country`)
    END AS country,
    CAST(`YearAppear` AS UNSIGNED) AS year_appear,
    CAST(`TotalCores` AS UNSIGNED) AS total_cores,
    TRIM(`Segment`) AS segment_source,
    CASE TRIM(`Segment`)
        WHEN '1' THEN 'Academic'
        WHEN '3' THEN 'Government'
        WHEN '4' THEN 'Industry'
        WHEN '5' THEN 'Others'
        WHEN '6' THEN 'Research'
        WHEN '7' THEN 'Vendor'
        ELSE TRIM(`Segment`)
    END AS segment,
    CAST(`SiteID` AS UNSIGNED) AS site_id,
    TRIM(`Site`) AS site,
    TRIM(REPLACE(`Region`, '(UN SDG)', '')) AS region,
    TRIM(`Continent`) AS continent
FROM original;

-- ========== Load / 載入 ==========

-- 載入不重複的區域 / Load the distinct regions
INSERT INTO region (name)
SELECT DISTINCT region FROM clean_data ORDER BY region;

-- 載入不重複的洲 / Load the distinct continents
INSERT INTO continent (name)
SELECT DISTINCT continent FROM clean_data ORDER BY continent;

-- 載入國家，並以名稱找出區域與洲的代碼 / Load the countries and look up their region and continent IDs by name
INSERT INTO country (name, region_id, continent_id)
SELECT DISTINCT c.country, r.region_id, t.continent_id
FROM clean_data c
JOIN region r ON r.name = c.region
JOIN continent t ON t.name = c.continent
ORDER BY c.country;

-- 載入榜單編號與年月 / Load the list IDs with their year and month
INSERT INTO top500_list (list_id, year, month)
SELECT DISTINCT list_id, year, month FROM clean_data;

-- 從使用數字代碼的榜單載入 Segment 代碼與名稱 / Load segment codes and names from the lists that use numeric codes
INSERT INTO segment (segment_id, name)
SELECT DISTINCT CAST(segment_source AS UNSIGNED), segment
FROM clean_data
WHERE segment_source REGEXP '^[0-9]+$';

-- 載入不重複的廠商 / Load the distinct manufacturers
INSERT INTO manufacturer (name)
SELECT DISTINCT manufacturer FROM clean_data ORDER BY manufacturer;

-- 載入不重複的電腦型號 / Load the distinct computer models
INSERT INTO computer_model (name)
SELECT DISTINCT model FROM clean_data ORDER BY model;

-- 載入機構；改過名的機構用子查詢找出最新一期榜單，保留當時的名稱
-- Load the sites; a subquery finds the newest list of each site, and its name on that list is kept
INSERT INTO site (site_id, name, country_id)
SELECT DISTINCT c.site_id, c.site, co.country_id
FROM clean_data c
JOIN (
    SELECT site_id, MAX(year * 100 + month) AS newest
    FROM clean_data
    GROUP BY site_id
) n ON n.site_id = c.site_id AND n.newest = c.year * 100 + c.month
JOIN country co ON co.name = c.country;

-- 載入榜單紀錄，並以名稱找出各外鍵代碼 / Load the list entries and look up the foreign keys by name
INSERT INTO list_entry (list_id, rank_no, system_id, manufacturer_id, model_id, site_id,
                        segment_id, year_appear, total_cores, rmax, rpeak)
SELECT c.list_id, c.rank_no, c.system_id, m.manufacturer_id, cm.model_id, c.site_id,
       s.segment_id, c.year_appear, c.total_cores, c.rmax, c.rpeak
FROM clean_data c
JOIN manufacturer m ON m.name = c.manufacturer
JOIN computer_model cm ON cm.name = c.model
JOIN segment s ON s.name = c.segment;

-- ========== Verify / 驗證 ==========

-- 建立檢查表；數字不符時 CHECK 會讓 ETL 立即失敗 / Create a check table; its CHECK makes the ETL fail when numbers differ
CREATE TEMPORARY TABLE etl_check (
    name VARCHAR(50) PRIMARY KEY,
    actual INT NOT NULL,
    expected INT NOT NULL,
    CHECK (actual = expected)
);

-- 檢查原始資料的每一列都已載入 / Check that every source row was loaded
INSERT INTO etl_check
SELECT 'row count', (SELECT COUNT(*) FROM list_entry), (SELECT COUNT(*) FROM original);

-- 把正規化的表 join 回來，檢查每列都與清理後的資料一致（機構名稱除外，因為只保留最新名稱）
-- Join the normalized tables back and check that every row equals the cleaned data (except site names, because only the newest is kept)
INSERT INTO etl_check
SELECT 'rebuilt rows', COUNT(*), (SELECT COUNT(*) FROM original)
FROM clean_data c
JOIN list_entry e ON e.list_id = c.list_id AND e.rank_no = c.rank_no
JOIN top500_list l ON l.list_id = e.list_id
JOIN manufacturer m ON m.manufacturer_id = e.manufacturer_id
JOIN computer_model cm ON cm.model_id = e.model_id
JOIN segment s ON s.segment_id = e.segment_id
JOIN site si ON si.site_id = e.site_id
JOIN country co ON co.country_id = si.country_id
JOIN region r ON r.region_id = co.region_id
JOIN continent t ON t.continent_id = co.continent_id
WHERE (l.year, l.month, e.system_id, e.site_id, e.year_appear, e.total_cores, e.rmax, e.rpeak)
    = (c.year, c.month, c.system_id, c.site_id, c.year_appear, c.total_cores, c.rmax, c.rpeak)
  AND BINARY m.name = BINARY c.manufacturer
  AND BINARY cm.name = BINARY c.model
  AND BINARY s.name = BINARY c.segment
  AND BINARY co.name = BINARY c.country
  AND BINARY r.name = BINARY c.region
  AND BINARY t.name = BINARY c.continent;

-- ========== Clean up / 收尾 ==========

-- 移除檢查表 / Remove the check table
DROP TEMPORARY TABLE etl_check;

-- 移除清理用的 view / Remove the cleaning view
DROP VIEW clean_data;

-- 移除未正規化的暫存表，資料庫只留下 3NF 的表 / Remove the staging table so that only the 3NF tables remain
DROP TABLE original;
```

### Row counts after ETL / ETL 後的筆數

| Table | Rows |
|---|---:|
| `region` | 7 |
| `continent` | 6 |
| `country` | 49 |
| `site` | 522 |
| `top500_list` | 18 |
| `segment` | 6 |
| `manufacturer` | 80 |
| `computer_model` | 917 |
| `list_entry` | 9,000 |

## Task 4: Three-tier web application / 三層式網頁應用程式

| Tier / 層 | Implementation / 實作 |
|---|---|
| Presentation / 展示層 | HTML, Bootstrap, and HTMX, rendered from Handlebars templates in [`APP/views`](APP/views) |
| Application / 應用層 | Express, with one router per feature in [`APP/routes`](APP/routes) |
| Data / 資料層 | MySQL, using the tables from Task 2 |

### Features / 功能

| Requirement / 需求 | Page | Router |
|---|---|---|
| 1. Ordered sum of Rmax by segment and list / 各榜單、各 Segment 的 Rmax 總和排序 | `/rmax` | [`rmax.js`](APP/routes/rmax.js) |
| 2. Number of supercomputers by segment in a list / 榜單中各 Segment 的電腦台數 | `/segments` | [`segments.js`](APP/routes/segments.js) |
| 3. Countries in a region / 區域內的國家 | `/countries` | [`countries.js`](APP/routes/countries.js) |
| 4. Total cores by segment for a country and list / 國家在某榜單各 Segment 的核心總數 | `/cores` | [`cores.js`](APP/routes/cores.js) |
| 5. Computers within a rank range / 名次範圍內的電腦 | `/ranks` | [`ranks.js`](APP/routes/ranks.js) |
| Extra: search for a computer and follow its rank and performance over time / 自選：搜尋電腦並查看歷年名次與效能 | `/systems` | [`systems.js`](APP/routes/systems.js) |
| Extra: enter an Rmax and see its rank on every list / 自選：輸入 Rmax，查看在各期榜單的名次 | `/compete` | [`compete.js`](APP/routes/compete.js) |
| Extra: computers that joined or left since the previous list / 自選：和前一期相比，進榜與掉榜的電腦 | `/changes` | [`changes.js`](APP/routes/changes.js) |
| Extra: one country's computers, total Rmax, and world rank over time / 自選：一個國家歷年的台數、Rmax 總和與世界排名 | `/trends` | [`trends.js`](APP/routes/trends.js) |
| Extra: computers ordered by efficiency / 自選：依運算效率排序的電腦 | `/efficiency` | [`efficiency.js`](APP/routes/efficiency.js) |

The homepage ([`home.js`](APP/routes/home.js)) shows the top 10 of the newest list. The `/changes` page matches computers by `SystemID`, so a computer that was registered again counts as both left and joined.

首頁（[`home.js`](APP/routes/home.js)）顯示最新一期的前 10 名。`/changes` 以 `SystemID` 判斷是否為同一台電腦，重新登錄的電腦會同時算成掉榜與進榜。

Efficiency is Rmax ÷ Rpeak. Rmax cannot exceed Rpeak, so `/efficiency` leaves out rows where it does. This affects one computer (`SystemID` 179801) on two lists, November 2019 and June 2020; the source corrected its Rpeak on the next list.

效率是 Rmax ÷ Rpeak。Rmax 不可能超過 Rpeak，所以 `/efficiency` 不列入超過的資料：只有一台電腦（`SystemID` 179801）在 2019 年 11 月與 2020 年 6 月兩期有此問題，來源在下一期已更正 Rpeak。

[`index.hbs`](APP/views/index.hbs) is the frame of every page. The navigation bar uses `hx-boost` to update only `#main`. When a page is opened or reloaded directly, `app.js` returns the frame, and HTMX then loads the content from the same URL. Rmax and Rpeak are converted from GFlop/s to PFlop/s for display.

[`index.hbs`](APP/views/index.hbs) 是所有頁面的外框，導覽列用 `hx-boost` 只更新 `#main`。直接開啟或重新整理頁面時，`app.js` 先回傳外框，再由 HTMX 從同一個網址載入內容。畫面上的 Rmax 與 Rpeak 由 GFlop/s 換算為 PFlop/s。

### Security / 安全

- All user input goes through prepared statements, and sort orders come from a fixed list. / 使用者輸入一律經由 prepared statement，排序方式只接受固定選項。
- Templates escape HTML, and error details are logged instead of shown. / 樣板會跳脫 HTML，錯誤細節只寫入記錄。
- Database credentials are read from environment variables, and the application only needs `SELECT`. / 資料庫帳密由環境變數讀取，應用程式只需要 `SELECT` 權限。

### Tests / 測試

The tests use `node:test` to call the pages over HTTP and compare them with values computed separately from `data.tsv`. Run them while the application is running:

測試使用 `node:test`，透過 HTTP 呼叫各頁面，並與另外由 `data.tsv` 算出的數值比對。請在應用程式執行時使用以下指令：

```sh
docker compose exec web npm test
```

## Task 5: Deployment with Docker Compose / 以 Docker Compose 部署

[`compose.yaml`](compose.yaml) starts two containers on a private network:

[`compose.yaml`](compose.yaml) 會在私有網路中啟動兩個容器：

| Service | Purpose / 用途 |
|---|---|
| `mysql` | Creates the tables and runs the ETL on the first start, and keeps the data in a volume. It is not exposed to the host. / 第一次啟動時建表並執行 ETL，資料存在 volume，不對外開放 |
| `web` | Runs the application built from the [`Dockerfile`](Dockerfile), after MySQL is healthy. / MySQL 準備好後，執行由 `Dockerfile` 建置的應用程式 |

The default passwords are for demonstration only. To use your own, create a `.env` file before the first start. Git ignores this file.

預設密碼僅供示範。若要自訂，請在第一次啟動前建立 `.env` 檔，Git 會忽略這個檔案。

```sh
MYSQL_ROOT_PASSWORD=your-root-password
MYSQL_USER=your-user
MYSQL_PASSWORD=your-password
```

To stop the application, run `docker compose down`. Add `-v` to also delete the database, so that the next start runs the ETL again.

執行 `docker compose down` 可停止應用程式；加上 `-v` 會一併刪除資料庫，下次啟動時重新執行 ETL。
