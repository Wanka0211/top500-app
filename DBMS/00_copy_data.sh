#!/bin/bash
# 把 TSV 複製到 MySQL 允許 LOAD DATA INFILE 讀取的資料夾
# Copy the TSV into the folder that MySQL allows LOAD DATA INFILE to read
cp /data/data.tsv /var/lib/mysql-files/data.tsv
