DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE settings (
  id INTEGER PRIMARY KEY,
  book_name TEXT NOT NULL DEFAULT '',
  owner_name TEXT NOT NULL DEFAULT '',
  onboarded INTEGER NOT NULL DEFAULT 0,
  seeded INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE memorials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  date TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL DEFAULT '',
  mood TEXT NOT NULL DEFAULT '开心',
  companions TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  photo_key TEXT,
  lat REAL,
  lng REAL,
  favorite INTEGER NOT NULL DEFAULT 0,
  is_example INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE dex_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '植物',
  rarity TEXT NOT NULL DEFAULT '常见',
  status TEXT NOT NULL DEFAULT 'collected',
  place TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL DEFAULT '',
  features TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  photo_key TEXT,
  lat REAL,
  lng REAL,
  is_example INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE stamps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '景点',
  place TEXT NOT NULL DEFAULT '',
  collected INTEGER NOT NULL DEFAULT 0,
  date TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  target_photo_key TEXT,
  actual_photo_key TEXT,
  lat REAL,
  lng REAL,
  is_example INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
