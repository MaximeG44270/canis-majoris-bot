
CREATE TABLE war_drafts (
  id TEXT PRIMARY KEY,

  guild_id TEXT NOT NULL,
  user_discord_id TEXT NOT NULL,

  opponent_guild TEXT NOT NULL,
  battle_date TEXT NOT NULL,

  canis_score INTEGER NOT NULL CHECK (canis_score >= 0),
  opponent_score INTEGER NOT NULL CHECK (opponent_score >= 0),

  canis_gp INTEGER CHECK (canis_gp >= 0),
  opponent_gp INTEGER CHECK (opponent_gp >= 0),

  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX idx_war_drafts_expiration
ON war_drafts (expires_at);

CREATE INDEX idx_war_drafts_user
ON war_drafts (user_discord_id);