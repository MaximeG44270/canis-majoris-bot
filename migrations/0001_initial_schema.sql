
CREATE TABLE territorial_wars (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  opponent_guild TEXT NOT NULL,
  battle_date TEXT NOT NULL,

  canis_score INTEGER NOT NULL CHECK (canis_score >= 0),
  opponent_score INTEGER NOT NULL CHECK (opponent_score >= 0),

  canis_gp INTEGER NOT NULL CHECK (canis_gp >= 0),
  opponent_gp INTEGER NOT NULL CHECK (opponent_gp >= 0),

  created_by_discord_id TEXT NOT NULL,
  created_by_display_name TEXT NOT NULL,
  created_at TEXT NOT NULL,

  updated_by_discord_id TEXT,
  updated_by_display_name TEXT,
  updated_at TEXT
);

CREATE INDEX idx_wars_battle_date
ON territorial_wars (battle_date DESC);

CREATE INDEX idx_wars_opponent_date
ON territorial_wars (opponent_guild, battle_date);

CREATE TABLE war_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  war_id INTEGER NOT NULL,
  operation TEXT NOT NULL CHECK (
    operation IN ('CREATE', 'UPDATE', 'DELETE')
  ),

  actor_discord_id TEXT NOT NULL,
  actor_display_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL,

  details_json TEXT NOT NULL
);

CREATE INDEX idx_audit_war_id
ON war_audit_logs (war_id);

CREATE TABLE bot_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL
);