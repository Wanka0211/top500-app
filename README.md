# TOP500 Supercomputers – Final Exam

軟體工程（CT5805701）期末 take-home 專案：把 TOP500 超級電腦資料（2018–2026，共 18 期榜單）正規化後存入資料庫，並以三層式網頁應用程式查詢。

Software Engineering final exam project: normalize the TOP500 data (18 lists, 2018–2026) into a database and query it through a three-tier web application.

## Tech stack / 使用技術

HTML + CSS + HTMX, Express (Node.js), MySQL, Docker Compose

## Progress / 進度

- [x] Task 1: GitHub repository / 建立 repo
- [x] Task 2: Database design & normalization / 資料庫設計與正規化
- [ ] Task 3: ETL using SQL / 以 SQL 進行 ETL
- [ ] Task 4: Three-tier web application / 三層式網頁應用程式
- [ ] Task 5: Deployment with Docker Compose / 以 Docker Compose 部署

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

These rules are applied in SQL during Task 3. / 這些規則會在 Task 3 以 SQL 執行。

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
