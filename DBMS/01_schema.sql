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
