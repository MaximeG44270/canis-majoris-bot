
export async function getAllWars(db) {
  const result = await db
    .prepare(`
      SELECT *
      FROM territorial_wars
      ORDER BY battle_date DESC, id DESC
    `)
    .all();

  return result.results;
}

export async function getWarById(db, id) {
  return await db
    .prepare(`
      SELECT *
      FROM territorial_wars
      WHERE id = ?
    `)
    .bind(id)
    .first();
}

export async function createWar(db, war) {
  const result = await db
    .prepare(`
      INSERT INTO territorial_wars (
        opponent_guild,
        battle_date,
        canis_score,
        opponent_score,
        canis_gp,
        opponent_gp,
        created_by_discord_id,
        created_by_display_name,
        created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(
      war.opponentGuild,
      war.battleDate,
      war.canisScore,
      war.opponentScore,
      war.canisGp,
      war.opponentGp,
      war.createdByDiscordId,
      war.createdByDisplayName,
      war.createdAt
    )
    .run();

  return result;
}

export async function updateWar(db, id, war) {
  return await db
    .prepare(`
      UPDATE territorial_wars
      SET
        opponent_guild = ?,
        battle_date = ?,
        canis_score = ?,
        opponent_score = ?,
        canis_gp = ?,
        opponent_gp = ?,
        updated_by_discord_id = ?,
        updated_by_display_name = ?,
        updated_at = ?
      WHERE id = ?
    `)
    .bind(
      war.opponentGuild,
      war.battleDate,
      war.canisScore,
      war.opponentScore,
      war.canisGp,
      war.opponentGp,
      war.updatedByDiscordId,
      war.updatedByDisplayName,
      war.updatedAt,
      id
    )
    .run();
}

export async function deleteWar(db, id) {
  return await db
    .prepare(`
      DELETE FROM territorial_wars
      WHERE id = ?
    `)
    .bind(id)
    .run();
}

export async function createAuditLog(db, log) {
  return await db
    .prepare(`
      INSERT INTO war_audit_logs (
        war_id,
        operation,
        actor_discord_id,
        actor_display_name,
        occurred_at,
        details_json
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .bind(
      log.warId,
      log.operation,
      log.actorDiscordId,
      log.actorDisplayName,
      log.occurredAt,
      JSON.stringify(log.details)
    )
    .run();
}

export async function getAuditLogs(db, warId) {
  const result = await db
    .prepare(`
      SELECT *
      FROM war_audit_logs
      WHERE war_id = ?
      ORDER BY occurred_at DESC, id DESC
    `)
    .bind(warId)
    .all();

  return result.results;
}

export async function createWarDraft(db, draft) {
  return await db
    .prepare(`
      INSERT INTO war_drafts (
        id,
        guild_id,
        user_discord_id,
        opponent_guild,
        battle_date,
        canis_score,
        opponent_score,
        created_at,
        expires_at,
        war_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(
      draft.id,
      draft.guild_id,
      draft.user_discord_id,
      draft.opponent_guild,
      draft.battle_date,
      draft.canis_score,
      draft.opponent_score,
      draft.created_at,
      draft.expires_at,
      draft.war_id ?? null
    )
    .run();
}

export async function getWarDraftById(db, id) {
  return await db
    .prepare(`
      SELECT *
      FROM war_drafts
      WHERE id = ?
    `)
    .bind(id)
    .first();
}

export async function updateWarDraftGp(db, id, canisGp, opponentGp) {
  return await db
    .prepare(`
      UPDATE war_drafts
      SET
        canis_gp = ?,
        opponent_gp = ?
      WHERE id = ?
    `)
    .bind(canisGp, opponentGp, id)
    .run();
}

export async function deleteWarDraft(db, id) {
  return await db
    .prepare(`
      DELETE FROM war_drafts
      WHERE id = ?
    `)
    .bind(id)
    .run();
}


export async function findDuplicateWar(
  db,
  opponentGuild,
  battleDate,
  excludeWarId = null
) {
  const query = db.prepare(`
    SELECT *
    FROM territorial_wars
    WHERE LOWER(TRIM(opponent_guild)) = LOWER(TRIM(?))
      AND battle_date = ?
      AND (? IS NULL OR id != ?)
    ORDER BY id DESC
    LIMIT 1
  `);

  return await query
    .bind(opponentGuild, battleDate, excludeWarId, excludeWarId)
    .first();
}