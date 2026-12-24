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
