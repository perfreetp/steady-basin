/**
 * SQLite 连接与表结构（node:sqlite，Node 22+ 内置，无需原生编译）。
 * 所有时间字段统一存 epoch 毫秒整数，前端用 dayjs 本地化展示。
 */
const { DatabaseSync } = require('node:sqlite')
const fs = require('node:fs')
const path = require('node:path')

const DATA_DIR = path.join(__dirname, '..', 'data')
const DB_PATH = path.join(DATA_DIR, 'portal.sqlite')

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })

const db = new DatabaseSync(DB_PATH)
db.exec('PRAGMA journal_mode = WAL;')
db.exec('PRAGMA foreign_keys = ON;')

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('editor','supervisor')),
  password TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS basins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,          -- 与前端 src/theme/tokens.js 的 BASIN_THEMES 键对应
  name TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS rivers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  basin_id INTEGER NOT NULL REFERENCES basins(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  basin_id INTEGER NOT NULL REFERENCES basins(id),
  river_id INTEGER NOT NULL REFERENCES rivers(id),
  section TEXT,                       -- 断面/村镇位置
  longitude REAL,
  latitude REAL,
  attention_level REAL,               -- 警戒/保证/ attention 三级阈值（米）
  warning_level REAL,
  guarantee_level REAL,
  warning_flow REAL,                  -- 警戒流量（立方米每秒）
  design_flow REAL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft','pending_review','published','rejected')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  ts INTEGER NOT NULL,                -- epoch ms
  water_level REAL NOT NULL,          -- 当前水位（米）
  flow REAL NOT NULL,                 -- 当前流量（m³/s）
  UNIQUE (station_id, ts)
);
CREATE INDEX IF NOT EXISTS idx_readings_station_ts ON readings(station_id, ts);

-- 通用内容表：alert = 站点告警提示文案，faq = 常见问答
CREATE TABLE IF NOT EXISTS contents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('alert','faq')),
  station_id INTEGER REFERENCES stations(id) ON DELETE CASCADE, -- alert 可关联站点
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','pending_review','published','rejected')),
  created_by INTEGER REFERENCES users(id),
  reviewed_by INTEGER REFERENCES users(id),
  review_note TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  published_at INTEGER
);

CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'normal' CHECK (category IN ('normal','flood')),
  online_at INTEGER NOT NULL,         -- 定时上线
  offline_at INTEGER NOT NULL,        -- 定时下线
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','pending_review','published','rejected')),
  created_by INTEGER REFERENCES users(id),
  reviewed_by INTEGER REFERENCES users(id),
  review_note TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  published_at INTEGER
);

-- 发布批次：编辑提交 -> 主管确认 -> 发布/驳回
CREATE TABLE IF NOT EXISTS publish_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  status TEXT NOT NULL CHECK (status IN ('pending_review','approved','rejected')),
  summary TEXT,
  submitted_by INTEGER NOT NULL REFERENCES users(id),
  reviewed_by INTEGER REFERENCES users(id),
  review_note TEXT,
  created_at INTEGER NOT NULL,
  reviewed_at INTEGER
);

CREATE TABLE IF NOT EXISTS publish_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NOT NULL REFERENCES publish_batches(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,          -- station | content | announcement
  entity_id INTEGER NOT NULL,
  snapshot TEXT NOT NULL              -- 批准时的完整 JSON 快照，保证发布内容即审核内容
);

-- 谁改了什么：每次新增/编辑/发布/驳回留痕
CREATE TABLE IF NOT EXISTS change_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  action TEXT NOT NULL,               -- create | update | submit | approve | reject | delete
  changes TEXT,                       -- 字段级前后对比 JSON
  batch_id INTEGER,
  operator_id INTEGER REFERENCES users(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_logs_entity ON change_logs(entity_type, entity_id);
`

function migrate() {
  db.exec(SCHEMA)
}

migrate()

module.exports = { db, DB_PATH, migrate }
