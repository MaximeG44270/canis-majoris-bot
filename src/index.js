import nacl from "tweetnacl";
import * as database from "./database.js";

function hexToBytes(hex) {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) {
    throw new Error("Invalid hexadecimal value");
  }

  return new Uint8Array(
    hex.match(/.{2}/g).map((byte) => parseInt(byte, 16))
  );
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function ephemeralMessage(content) {
  return {
    type: 4,
    data: {
      content,
      flags: 64,
    },
  };
}

function isOfficer(interaction, env) {
  const memberRoles = interaction.member?.roles ?? [];
  return memberRoles.includes(env.DISCORD_OFFICER_ROLE_ID);
}

function isTestGuild(interaction, env) {
  return interaction.guild_id === env.DISCORD_TEST_GUILD_ID;
}

function getModalValues(components) {
  const values = {};

  for (const row of components ?? []) {
    for (const component of row.components ?? []) {
      values[component.custom_id] = component.value?.trim() ?? "";
    }
  }

  return values;
}

function parseFrenchDate(value) {
  if (!/^\d{8}$/.test(value)) return null;

  const day = value.slice(0, 2);
  const month = value.slice(2, 4);
  const year = value.slice(4, 8);

  const isoDate = `${year}-${month}-${day}`;
  const date = new Date(`${isoDate}T00:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== isoDate
  ) {
    return null;
  }

  return isoDate;
}

function formatDateFr(value) {
  if (!value) return "";

  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function parseScore(value) {
  const cleanedValue = value.replace(/\s/g, "");

  if (!/^\d+$/.test(cleanedValue)) return null;

  const number = Number(cleanedValue);

  return Number.isSafeInteger(number) ? number : null;
}

function formatNumberFr(value) {
  return new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 0,
  }).format(value);
}

function getOfficerIdentity(interaction) {
  const user = interaction.member?.user ?? interaction.user;

  return {
    id: user.id,
    displayName:
      interaction.member?.nick ??
      user.global_name ??
      user.username ??
      user.id,
  };
}

function createFirstWarModal() {
  return {
    custom_id: "tw_add_first",
    title: "Nouvelle Guerre territoriale",
    components: [
      {
        type: 1,
        components: [{
          type: 4,
          custom_id: "opponent_guild",
          label: "Guilde adverse",
          style: 1,
          required: true,
          max_length: 100,
        }],
      },
      {
        type: 1,
        components: [{
          type: 4,
          custom_id: "battle_date",
          label: "Date de la TW (JJMMAAAA)",
          style: 1,
          required: true,
          min_length: 8,
          max_length: 8,
          placeholder: "Exemple : 23122026",
        }],
      },
      {
        type: 1,
        components: [{
          type: 4,
          custom_id: "canis_score",
          label: "Score Canis Majoris",
          style: 1,
          required: true,
          max_length: 20,
          placeholder: "Exemple : 26000",
        }],
      },
      {
        type: 1,
        components: [{
          type: 4,
          custom_id: "opponent_score",
          label: "Score guilde adverse",
          style: 1,
          required: true,
          max_length: 20,
          placeholder: "Exemple : 26000",
        }],
      },
    ],
  };
}

function createGpModal(draftId, war = null) {
  return {
    custom_id: `tw_add_gp:${draftId}`,
    title: "Puissance de la guilde",
    components: [
      {
        type: 1,
        components: [{
          type: 4,
          custom_id: "canis_gp",
          label: "GP Canis Majoris",
          style: 1,
          required: true,
          max_length: 20,
          placeholder: "Exemple : 2450000000",
          value: war ? String(war.canis_gp) : undefined,
        }],
      },
      {
        type: 1,
        components: [{
          type: 4,
          custom_id: "opponent_gp",
          label: "GP guilde adverse",
          style: 1,
          required: true,
          max_length: 20,
          placeholder: "Exemple : 2400000000",
          value: war ? String(war.opponent_gp) : undefined,
        }],
      },
    ],
  };
}

function createWarEditModal(war) {
  return {
    custom_id: `tw_edit_first:${war.id}`,
    title: `Modifier la WAR #${war.id}`,
    components: [
      {
        type: 1,
        components: [{
          type: 4,
          custom_id: "opponent_guild",
          label: "Guilde adverse",
          style: 1,
          required: true,
          max_length: 100,
          value: war.opponent_guild,
        }],
      },
      {
        type: 1,
        components: [{
          type: 4,
          custom_id: "battle_date",
          label: "Date de la TW (JJMMAAAA)",
          style: 1,
          required: true,
          min_length: 8,
          max_length: 8,
          value: war.battle_date.split("-").reverse().join(""),
        }],
      },
      {
        type: 1,
        components: [{
          type: 4,
          custom_id: "canis_score",
          label: "Score Canis Majoris",
          style: 1,
          required: true,
          max_length: 20,
          value: String(war.canis_score),
        }],
      },
      {
        type: 1,
        components: [{
          type: 4,
          custom_id: "opponent_score",
          label: "Score guilde adverse",
          style: 1,
          required: true,
          max_length: 20,
          value: String(war.opponent_score),
        }],
      },
    ],
  };
}

function createHistoryMessage(
  wars,
  page,
  officer,
  responseType = 4
) {
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(wars.length / pageSize));
  const currentPage = Math.min(
    Math.max(page, 0),
    totalPages - 1
  );

  const start = currentPage * pageSize;
  const pageWars = wars.slice(start, start + pageSize);

  const fields = pageWars.map((war) => {
    const result = war.canis_score > war.opponent_score
      ? "🏆 VICTOIRE"
      : "❌ DÉFAITE";

    return {
      name: `${formatDateFr(war.battle_date)} — ${war.opponent_guild}`,
      value:
        `Canis Majoris : **${formatNumberFr(war.canis_score)}**\n` +
        `${war.opponent_guild} : **${formatNumberFr(war.opponent_score)}**\n` +
        `Résultat : **${result}**`,
      inline: false,
    };
  });

  if (pageWars.length === 0) {
    fields.push({
      name: "Aucune confrontation",
      value: "Aucune Guerre territoriale n'est enregistrée pour le moment.",
    });
  }

  const detailRows = [];

  for (let i = 0; i < pageWars.length; i += 5) {
    detailRows.push({
      type: 1,
      components: pageWars.slice(i, i + 5).map((war, index) => ({
        type: 2,
        style: 2,
        label: war.opponent_guild.slice(0, 80),
        custom_id: `tw_details:${war.id}`,
      })),
    });
  }

  detailRows.push({
    type: 1,
    components: [
      {
        type: 2,
        style: 2,
        label: "◀ Précédent",
        custom_id: `tw_history:${currentPage - 1}`,
        disabled: currentPage === 0,
      },
      {
        type: 2,
        style: 2,
        label: "Suivant ▶",
        custom_id: `tw_history:${currentPage + 1}`,
        disabled: currentPage >= totalPages - 1,
      },
    ],
  });

  return {
    type: responseType,
    data: {
      embeds: [{
        title: "📜 HISTORIQUE DES GUERRES TERRITORIALES",
        color: 0x292D32,
        fields,
        footer: {
          text: `Page ${currentPage + 1}/${totalPages} • ${wars.length} confrontation(s)`,
        },
      }],
      components: detailRows,
    },
  };
}

function createWarDetailMessage(war, officer = false) {
  const victory = war.canis_score > war.opponent_score;
  const difference = Math.abs(war.canis_score - war.opponent_score);

  const result = victory
    ? "🏆 VICTOIRE DE CANIS MAJORIS"
    : "❌ DÉFAITE DE CANIS MAJORIS";

  const createdAt = new Date(war.created_at).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
  });

  const fields = [
    {
      name: "⚔️ Confrontation",
      value:
        `**Canis Majoris** contre **${war.opponent_guild}**\n` +
        `Date : **${formatDateFr(war.battle_date)}**\n\n`,
    },
    {
      name: "📊 Scores",
      value:
        `Canis Majoris : **${formatNumberFr(war.canis_score)}**\n` +
        `${war.opponent_guild} : **${formatNumberFr(war.opponent_score)}**\n` +
        `Différence : **${formatNumberFr(difference)}**`,
    },
    {
      name: "💪 Puissance de guilde (GP)",
      value:
        `Canis Majoris : **${formatNumberFr(war.canis_gp)}**\n` +
        `${war.opponent_guild} : **${formatNumberFr(war.opponent_gp)}**`,
    },
    {
      name: "🏆 Résultat",
      value: `**${result}**`,
    },
    {
      name: "📝 Enregistrement",
      value:
        `Créé par : **${war.created_by_display_name}**\n` +
        `Le : **${createdAt}**`,
    },
  ];

  if (war.updated_by_display_name && war.updated_at) {
    const updatedAt = new Date(war.updated_at).toLocaleString("fr-FR", {
      timeZone: "Europe/Paris",
    });

    fields.push({
      name: "✏️ Dernière modification",
      value:
        `Modifié par : **${war.updated_by_display_name}**\n` +
        `Le : **${updatedAt}**`,
    });
  }

  return {
    type: 4,
    data: {
      embeds: [{
        title: `🐺 FICHE WAR #${war.id}`,
        color: 0x292D32,
        fields,
        footer: {
          text: "CANIS MAJORIS FR • HISTORIQUE DES GUERRES",
        },
      }],
      components: officer
        ? [{
            type: 1,
            components: [
              {
                type: 2,
                style: 1,
                label: "Modifier",
                custom_id: `tw_edit:${war.id}`,
              },
              {
                type: 2,
                style: 4,
                label: "Supprimer",
                custom_id: `tw_delete:${war.id}`,
              },
            ],
          }]
        : [],
    },
  };
}

function createConfirmationMessage(draft, canisGp, opponentGp) {
  const result = draft.canis_score > draft.opponent_score
    ? "🏆 **VICTOIRE DE CANIS MAJORIS**"
    : "❌ **DÉFAITE DE CANIS MAJORIS**";

  return {
    type: 4,
    data: {
      flags: 64,
      embeds: [{
        title: "🐺 RÉCAPITULATIF DE LA GUERRE TERRITORIALE",
        color: 0x292D32,
        fields: [
          {
            name: "⚔️ Confrontation",
            value:
              `**Canis Majoris** contre **${draft.opponent_guild}**\n` +
              `Date : **${formatDateFr(draft.battle_date)}**`,
          },
          {
            name: "📊 Scores",
            value:
              `Canis Majoris : **${formatNumberFr(draft.canis_score)}**\n` +
              `${draft.opponent_guild} : **${formatNumberFr(draft.opponent_score)}**`,
          },
          {
            name: "💪 Puissance de guilde (GP)",
            value:
              `Canis Majoris : **${formatNumberFr(canisGp)}**\n` +
              `${draft.opponent_guild} : **${formatNumberFr(opponentGp)}**`,
          },
          {
            name: "Résultat",
            value: result,
          },
        ],
        footer: {
          text: "Vérifie les informations avant de confirmer.",
        },
      }],
      components: [{
        type: 1,
        components: [
          {
            type: 2,
            style: 3,
            label: "Confirmer",
            custom_id: `tw_confirm:${draft.id}`,
          },
          {
            type: 2,
            style: 4,
            label: "Annuler",
            custom_id: `tw_cancel:${draft.id}`,
          },
        ],
      }],
    },
  };
}

async function getValidDraft(db, draftId, interaction) {
  const draft = await database.getWarDraftById(db, draftId);

  if (!draft || draft.guild_id !== interaction.guild_id) {
    return {
      error: "❌ Ce formulaire temporaire est introuvable.",
    };
  }

  if (draft.user_discord_id !== getOfficerIdentity(interaction).id) {
    return {
      error: "⛔ Seul l'officier ayant commencé cette saisie peut la terminer.",
    };
  }

  if (new Date(draft.expires_at).getTime() < Date.now()) {
    await database.deleteWarDraft(db, draftId);

    return {
      error: "⌛ e formulaire a expiré. Recommence l'opération depuis l'historique des TW.",
    };
  }

  return { draft };
}

async function confirmWar(db, draft, interaction) {
  const actor = getOfficerIdentity(interaction);
  const now = new Date().toISOString();

  const details = {
    opponentGuild: draft.opponent_guild,
    battleDate: draft.battle_date,
    canisScore: draft.canis_score,
    opponentScore: draft.opponent_score,
    canisGp: draft.canis_gp,
    opponentGp: draft.opponent_gp,
  };

  const deleteDraft = db.prepare(`
    DELETE FROM war_drafts
    WHERE id = ?
  `).bind(draft.id);

  if (draft.war_id) {
    const updateWar = db.prepare(`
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
    `).bind(
      draft.opponent_guild,
      draft.battle_date,
      draft.canis_score,
      draft.opponent_score,
      draft.canis_gp,
      draft.opponent_gp,
      actor.id,
      actor.displayName,
      now,
      draft.war_id
    );

    const insertAudit = db.prepare(`
      INSERT INTO war_audit_logs (
        war_id,
        operation,
        actor_discord_id,
        actor_display_name,
        occurred_at,
        details_json
      )
      VALUES (?, 'UPDATE', ?, ?, ?, ?)
    `).bind(
      draft.war_id,
      actor.id,
      actor.displayName,
      now,
      JSON.stringify(details)
    );

    await db.batch([
      updateWar,
      insertAudit,
      deleteDraft,
    ]);

    return;
  }

  const insertWar = db.prepare(`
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
  `).bind(
    draft.opponent_guild,
    draft.battle_date,
    draft.canis_score,
    draft.opponent_score,
    draft.canis_gp,
    draft.opponent_gp,
    actor.id,
    actor.displayName,
    now
  );

  const insertAudit = db.prepare(`
    INSERT INTO war_audit_logs (
      war_id,
      operation,
      actor_discord_id,
      actor_display_name,
      occurred_at,
      details_json
    )
    VALUES (last_insert_rowid(), 'CREATE', ?, ?, ?, ?)
  `).bind(
    actor.id,
    actor.displayName,
    now,
    JSON.stringify(details)
  );

  await db.batch([
    insertWar,
    insertAudit,
    deleteDraft,
  ]);
}

export default {
  async fetch(request, env) {
    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const signature = request.headers.get("X-Signature-Ed25519");
    const timestamp = request.headers.get("X-Signature-Timestamp");

    if (!signature || !timestamp) {
      return new Response("Missing signature", { status: 401 });
    }

    const body = await request.text();

    try {
      const isValid = nacl.sign.detached.verify(
        new TextEncoder().encode(timestamp + body),
        hexToBytes(signature),
        hexToBytes(env.DISCORD_PUBLIC_KEY)
      );

      if (!isValid) {
        return new Response("Invalid signature", { status: 401 });
      }
    } catch {
      return new Response("Invalid signature", { status: 401 });
    }

    let interaction;

    try {
      interaction = JSON.parse(body);
    } catch {
      return new Response("Invalid JSON", { status: 400 });
    }

    if (interaction.type === 1) {
      return jsonResponse({ type: 1 });
    }

    if (
      [2, 3, 5].includes(interaction.type) &&
      !isTestGuild(interaction, env)
    ) {
      return jsonResponse(
        ephemeralMessage("⛔ Cette interaction n'est pas autorisée sur ce serveur.")
      );
    }

    // Commandes slash
    if (interaction.type === 2) {
      const command = interaction.data.name;
      const subcommand = interaction.data.options?.[0]?.name;

      if (command === "tw" && subcommand === "aide") {
        return jsonResponse({
          type: 4,
          data: {
            embeds: [{
              title: "🐺 CANIS MAJORIS",
              description:
                "**Centre d'aide**\n" +
                "Bienvenue sur le bot officiel de suivi des Guerres territoriales de Canis Majoris FR.",
              color: 0x292D32,
              fields: [{
                name: "⚔️ COMMANDES DISPONIBLES",
                value:
                  "**➕ `/tw ajouter`**\n" +
                  "Enregistrer une nouvelle Guerre territoriale.\n\n" +
                  "**📜 `/tw historique`**\n" +
                  "Consulter les confrontations passées et leurs détails.\n\n" +
                  "**📊 `/tw stats`**\n" +
                  "Consulter les statistiques collectives de la guilde.\n\n" +
                  "**❔ `/tw aide`**\n" +
                  "Afficher ce centre d'aide.",
              }],
              footer: {
                text: "CANIS MAJORIS FR • SUIVI DES GUERRES TERRITORIALES",
              },
            }],
          },
        });
      }

      if (command === "tw" && subcommand === "ajouter") {
        if (!isOfficer(interaction, env)) {
          return jsonResponse(
            ephemeralMessage("⛔ Cette commande est réservée aux officiers.")
          );
        }

        return jsonResponse({
          type: 9,
          data: createFirstWarModal(),
        });
      }

      if (command === "tw" && subcommand === "historique") {
        try {
          const wars = await database.getAllWars(env.DB);

          return jsonResponse(
            createHistoryMessage(
              wars,
              0,
              isOfficer(interaction, env)
            )
          );
        } catch (error) {
          console.error("Erreur historique TW :", error);

          return jsonResponse(
            ephemeralMessage("❌ Impossible de charger l'historique des TW.")
          );
        }
      }
    }

    if (
      interaction.type === 5 &&
      interaction.data.custom_id === "tw_add_first"
    ) {
      if (!isOfficer(interaction, env)) {
        return jsonResponse(
          ephemeralMessage("⛔ Cette action est réservée aux officiers.")
        );
      }
    
      const values = getModalValues(interaction.data.components);
    
      const opponentGuild = values.opponent_guild;
      const battleDate = parseFrenchDate(values.battle_date);
      const canisScore = parseScore(values.canis_score);
      const opponentScore = parseScore(values.opponent_score);
    
      if (!opponentGuild) {
        return jsonResponse(
          ephemeralMessage("❌ Le nom de la guilde adverse est obligatoire.")
        );
      }
    
      if (!battleDate) {
        return jsonResponse(
          ephemeralMessage("❌ La date est invalide. Utilise le format JJMMAAAA, par exemple 23122026.")
        );
      }
    
      if (canisScore === null || opponentScore === null) {
        return jsonResponse(
          ephemeralMessage("❌ Les deux scores doivent être des nombres entiers positifs ou nuls.")
        );
      }
    
      if (canisScore === opponentScore) {
        return jsonResponse(
          ephemeralMessage("❌ Un match nul n'est pas autorisé. Vérifie les deux scores.")
        );
      }
    
      const now = new Date();
      const draftId = crypto.randomUUID().replace(/-/g, "");
    
      try {
        await database.createWarDraft(env.DB, {
          id: draftId,
          war_id: null,
          guild_id: interaction.guild_id,
          user_discord_id: getOfficerIdentity(interaction).id,
          opponent_guild: opponentGuild,
          battle_date: battleDate,
          canis_score: canisScore,
          opponent_score: opponentScore,
          created_at: now.toISOString(),
          expires_at: new Date(now.getTime() + 15 * 60 * 1000).toISOString(),
        });
      } catch (error) {
        console.error("Erreur création brouillon TW :", error);
      
        return jsonResponse(
          ephemeralMessage("❌ Une erreur est survenue lors de la préparation de la TW. Réessaie.")
        );
      }
    
      return jsonResponse({
        type: 4,
        data: {
          content:
            "✅ **Première étape terminée !**\n\n" +
            `Guilde adverse : **${opponentGuild}**\n` +
            `Date : **${formatDateFr(battleDate)}**\n` +
            `Score Canis Majoris : **${formatNumberFr(canisScore)}**\n` +
            `Score adverse : **${formatNumberFr(opponentScore)}**\n\n` +
            "Clique sur **Continuer** pour renseigner les deux GP.",
          flags: 64,
          components: [{
            type: 1,
            components: [{
              type: 2,
              style: 1,
              label: "Continuer",
              custom_id: `tw_continue:${draftId}`,
            }],
          }],
        },
      });
    }

    // Première étape : réception des informations de la TW
    if (
      interaction.type === 5 &&
      interaction.data.custom_id.startsWith("tw_edit_first:")
    ) {
      if (!isOfficer(interaction, env)) {
        return jsonResponse(
          ephemeralMessage("⛔ Cette action est réservée aux officiers.")
        );
      }
    
      const warId = Number(
        interaction.data.custom_id.slice("tw_edit_first:".length)
      );
    
      if (!Number.isSafeInteger(warId) || warId <= 0) {
        return jsonResponse(ephemeralMessage("❌ Identifiant de WAR invalide."));
      }

      const values = getModalValues(interaction.data.components);

      const opponentGuild = values.opponent_guild;
      const battleDate = parseFrenchDate(values.battle_date);
      const canisScore = parseScore(values.canis_score);
      const opponentScore = parseScore(values.opponent_score);

      if (!opponentGuild) {
        return jsonResponse(
          ephemeralMessage("❌ Le nom de la guilde adverse est obligatoire.")
        );
      }

      if (!battleDate) {
        return jsonResponse(
          ephemeralMessage("❌ La date est invalide. Utilise le format JJMMAAAA, par exemple 23122026.")
        );
      }

      if (canisScore === null || opponentScore === null) {
        return jsonResponse(
          ephemeralMessage("❌ Les deux scores doivent être des nombres entiers positifs ou nuls.")
        );
      }

      if (canisScore === opponentScore) {
        return jsonResponse(
          ephemeralMessage("❌ Un match nul n'est pas autorisé. Vérifie les deux scores.")
        );
      }

      const now = new Date();
      const draftId = crypto.randomUUID().replace(/-/g, "");

      try {
        await database.createWarDraft(env.DB, {
          id: draftId,
          war_id: warId,
          guild_id: interaction.guild_id,
          user_discord_id: interaction.member.user.id,
          opponent_guild: opponentGuild,
          battle_date: battleDate,
          canis_score: canisScore,
          opponent_score: opponentScore,
          created_at: now.toISOString(),
          expires_at: new Date(
            now.getTime() + 15 * 60 * 1000
          ).toISOString(),
        });
      } catch (error) {
        console.error("Erreur création brouillon TW :", error);

        return jsonResponse(
          ephemeralMessage("❌ Une erreur est survenue lors de la préparation de la TW. Réessaie.")
        );
      }

      return jsonResponse({
        type: 4,
        data: {
          content:
            "✅ **Première étape terminée !**\n\n" +
            `Guilde adverse : **${opponentGuild}**\n` +
            `Date : **${formatDateFr(battleDate)}**\n` +
            `Score Canis Majoris : **${formatNumberFr(canisScore)}**\n` +
            `Score adverse : **${formatNumberFr(opponentScore)}**\n\n` +
            "Clique sur **Continuer** pour renseigner les deux GP.",
          flags: 64,
          components: [{
            type: 1,
            components: [{
              type: 2,
              style: 1,
              label: "Continuer",
              custom_id: `tw_continue:${draftId}`,
            }],
          }],
        },
      });
    }

    if (
      interaction.type === 3 &&
      interaction.data.custom_id.startsWith("tw_continue:")
    ) {
      if (!isOfficer(interaction, env)) {
        return jsonResponse(
          ephemeralMessage("⛔ Cette action est réservée aux officiers.")
        );
      }
    
      const draftId = interaction.data.custom_id.slice(
        "tw_continue:".length
      );
    
      try {
        const { draft, error } = await getValidDraft(
          env.DB,
          draftId,
          interaction
        );
      
        if (error) {
          console.error("Erreur validation brouillon TW :", error);
          return jsonResponse(ephemeralMessage(error));
        }
      
        const war = draft.war_id
          ? await database.getWarById(env.DB, draft.war_id)
          : null;

        if (draft.war_id && !war) {
          return jsonResponse(
            ephemeralMessage("❌ La TW à modifier est introuvable.")
          );
        }

        const modal = createGpModal(draftId, war);
      
        console.log("Ouverture formulaire GP :", {
          draftId,
          warId: draft.war_id,
          userId: draft.user_discord_id,
        });
      
        return jsonResponse({
          type: 9,
          data: modal,
        });
      } catch (error) {
        console.error("Erreur ouverture formulaire GP :", error);
      
        return jsonResponse(
          ephemeralMessage("❌ Impossible d'ouvrir la deuxième étape. Réessaie.")
        );
      }
    }

    // Deuxième étape : saisie des GP
    if (
      interaction.type === 5 &&
      interaction.data.custom_id.startsWith("tw_add_gp:")
    ) {
      if (!isOfficer(interaction, env)) {
        return jsonResponse(
          ephemeralMessage("⛔ Cette action est réservée aux officiers.")
        );
      }

      const draftId = interaction.data.custom_id.slice(
        "tw_add_gp:".length
      );

      const values = getModalValues(interaction.data.components);

      const canisGp = parseScore(values.canis_gp);
      const opponentGp = parseScore(values.opponent_gp);

      if (canisGp === null || opponentGp === null) {
        return jsonResponse(
          ephemeralMessage("❌ Les deux GP doivent être des nombres entiers positifs ou nuls.")
        );
      }

      try {
        const { draft, error } = await getValidDraft(
          env.DB,
          draftId,
          interaction
        );

        if (error) {
          return jsonResponse(ephemeralMessage(error));
        }

        await database.updateWarDraftGp(
          env.DB,
          draftId,
          canisGp,
          opponentGp
        );

        const duplicate = await database.findDuplicateWar(
          env.DB,
          draft.opponent_guild,
          draft.battle_date,
          draft.war_id ?? null
        );

        if (duplicate) {
          return jsonResponse({
            type: 4,
            data: {
              content:
                `⚠️ **Attention : une TW contre ${draft.opponent_guild} est déjà enregistrée à la date du ${formatDateFr(draft.battle_date)}.**\n\n` +
                "Si c'est une nouvelle confrontation distincte, tu peux continuer.",
              flags: 64,
              components: [{
                type: 1,
                components: [
                  {
                    type: 2,
                    style: 3,
                    label: "Continuer quand même",
                    custom_id: `tw_duplicate_continue:${draftId}`,
                  },
                  {
                    type: 2,
                    style: 4,
                    label: "Annuler",
                    custom_id: `tw_cancel:${draftId}`,
                  },
                ],
              }],
            },
          });
        }

        const updatedDraft = {
          ...draft,
          canis_gp: canisGp,
          opponent_gp: opponentGp,
        };

        return jsonResponse(
          createConfirmationMessage(
            updatedDraft,
            canisGp,
            opponentGp
          )
        );
      } catch (error) {
        console.error("Erreur enregistrement GP du brouillon :", error);

        return jsonResponse(
          ephemeralMessage("❌ Une erreur est survenue lors de l'enregistrement des GP. Réessaie.")
        );
      }
    }

    // Ouverture du formulaire de modification d'une WAR
    if (
      interaction.type === 3 &&
      interaction.data.custom_id.startsWith("tw_edit:")
    ) {
      if (!isOfficer(interaction, env)) {
        return jsonResponse(
          ephemeralMessage("⛔ Cette action est réservée aux officiers.")
        );
      }
    
      const warId = Number(
        interaction.data.custom_id.slice("tw_edit:".length)
      );
    
      if (!Number.isSafeInteger(warId) || warId <= 0) {
        return jsonResponse(
          ephemeralMessage("❌ Identifiant de WAR invalide.")
        );
      }
    
      try {
        const war = await database.getWarById(env.DB, warId);
      
        if (!war) {
          return jsonResponse(
            ephemeralMessage("❌ Cette WAR est introuvable.")
          );
        }
      
        return jsonResponse({
          type: 9,
          data: createWarEditModal(war),
        });
      } catch (error) {
        console.error("Erreur ouverture modification WAR :", error);
      
        return jsonResponse(
          ephemeralMessage("❌ Impossible d'ouvrir le formulaire de modification.")
        );
      }
    }

    // Affichage du détail d'une WAR
    if (
      interaction.type === 3 &&
      interaction.data.custom_id.startsWith("tw_details:")
    ) {
      try {
        const warId = Number(
          interaction.data.custom_id.slice("tw_details:".length)
        );
      
        if (!Number.isSafeInteger(warId) || warId <= 0) {
          return jsonResponse(
            ephemeralMessage("❌ Identifiant de WAR invalide.")
          );
        }
      
        const war = await database.getWarById(env.DB, warId);
      
        if (!war) {
          return jsonResponse(
            ephemeralMessage("❌ Cette WAR est introuvable.")
          );
        }
      
        return jsonResponse(
          createWarDetailMessage(war, isOfficer(interaction, env))
        );
      } catch (error) {
        console.error("Erreur affichage détail WAR :", error);
      
        return jsonResponse(
          ephemeralMessage("❌ Impossible de charger le détail de cette WAR.")
        );
      }
    }

    if (
      interaction.type === 3 &&
      interaction.data.custom_id.startsWith("tw_delete:")
    ) {
      if (!isOfficer(interaction, env)) {
        return jsonResponse(
          ephemeralMessage("⛔ Cette action est réservée aux officiers.")
        );
      }
    
      const warId = Number(
        interaction.data.custom_id.slice("tw_delete:".length)
      );
    
      if (!Number.isSafeInteger(warId) || warId <= 0) {
        return jsonResponse(ephemeralMessage("❌ Identifiant de WAR invalide."));
      }
    
      try {
        const war = await database.getWarById(env.DB, warId);
      
        if (!war) {
          return jsonResponse(ephemeralMessage("❌ Cette WAR est introuvable."));
        }
      
        await database.deleteWar(env.DB, warId);
      
        const actor = getOfficerIdentity(interaction);
      
        await database.createAuditLog(env.DB, {
          warId,
          operation: "DELETE",
          actorDiscordId: actor.id,
          actorDisplayName: actor.displayName,
          occurredAt: new Date().toISOString(),
          details: {
            opponentGuild: war.opponent_guild,
            battleDate: war.battle_date,
            canisScore: war.canis_score,
            opponentScore: war.opponent_score,
            canisGp: war.canis_gp,
            opponentGp: war.opponent_gp,
          },
        });
      
        return jsonResponse({
          type: 7,
          data: {
            content: `🗑️ La guerre contre **${war.opponent_guild}** a été supprimée.`,
            embeds: [],
            components: [],
          },
        });
      } catch (error) {
        console.error("Erreur suppression WAR :", error);
      
        return jsonResponse(
          ephemeralMessage("❌ Impossible de supprimer cette WAR.")
        );
      }
    }

    // Confirmation après acceptation d'un doublon
    if (
      interaction.type === 3 &&
      interaction.data.custom_id.startsWith("tw_duplicate_continue:")
    ) {
      if (!isOfficer(interaction, env)) {
        return jsonResponse(
          ephemeralMessage("⛔ Cette action est réservée aux officiers.")
        );
      }

      const draftId = interaction.data.custom_id.slice(
        "tw_duplicate_continue:".length
      );

      try {
        const { draft, error } = await getValidDraft(
          env.DB,
          draftId,
          interaction
        );

        if (error) {
          return jsonResponse(ephemeralMessage(error));
        }

        if (draft.canis_gp === null || draft.opponent_gp === null) {
          return jsonResponse(
            ephemeralMessage("❌ Les deux GP doivent être renseignés avant la confirmation.")
          );
        }

        const confirmation = createConfirmationMessage(
          draft,
          draft.canis_gp,
          draft.opponent_gp
        );

        return jsonResponse({
          type: 7,
          data: {
            content: "⚠️ Doublon accepté comme nouvelle confrontation. Vérifie les informations avant de confirmer.",
            embeds: confirmation.data.embeds,
            components: confirmation.data.components,
          },
        });
      } catch (error) {
        console.error("Erreur validation du doublon TW :", error);

        return jsonResponse(
          ephemeralMessage("❌ Impossible de poursuivre cette saisie. Réessaie.")
        );
      }
    }

    // Confirmation définitive de la TW
    if (
      interaction.type === 3 &&
      interaction.data.custom_id.startsWith("tw_confirm:")
    ) {
      if (!isOfficer(interaction, env)) {
        return jsonResponse(
          ephemeralMessage("⛔ Cette action est réservée aux officiers.")
        );
      }

      const draftId = interaction.data.custom_id.slice(
        "tw_confirm:".length
      );

      try {
        const { draft, error } = await getValidDraft(
          env.DB,
          draftId,
          interaction
        );

        if (error) {
          return jsonResponse(ephemeralMessage(error));
        }

        if (draft.canis_gp === null || draft.opponent_gp === null) {
          return jsonResponse(
            ephemeralMessage("❌ Les deux GP doivent être renseignés avant la confirmation.")
          );
        }

        await confirmWar(env.DB, draft, interaction);

        return jsonResponse({
          type: 7,
          data: {
            content:
            (draft.war_id
              ? "✅ **Guerre territoriale modifiée avec succès !**\n\n"
              : "✅ **Guerre territoriale enregistrée avec succès !**\n\n") +
              `Confrontation : Canis Majoris contre **${draft.opponent_guild}**\n` +
              `Date : **${formatDateFr(draft.battle_date)}**`,
            embeds: [],
            components: [],
          },
        });
      } catch (error) {
        console.error("Erreur confirmation TW :", error);

        return jsonResponse(
          ephemeralMessage("❌ Une erreur est survenue. La TW n'a pas pu être confirmée.")
        );
      }
    }

    // Annulation de la saisie
    if (
      interaction.type === 3 &&
      interaction.data.custom_id.startsWith("tw_cancel:")
    ) {
      if (!isOfficer(interaction, env)) {
        return jsonResponse(
          ephemeralMessage("⛔ Cette action est réservée aux officiers.")
        );
      }

      const draftId = interaction.data.custom_id.slice(
        "tw_cancel:".length
      );

      try {
        const { draft, error } = await getValidDraft(
          env.DB,
          draftId,
          interaction
        );

        if (error) {
          return jsonResponse(ephemeralMessage(error));
        }

        await database.deleteWarDraft(env.DB, draft.id);

        return jsonResponse({
          type: 7,
          data: {
            content: "❌ **Saisie annulée.** Aucune Guerre territoriale n'a été enregistrée.",
            embeds: [],
            components: [],
          },
        });
      } catch (error) {
        console.error("Erreur annulation TW :", error);

        return jsonResponse(
          ephemeralMessage("❌ Impossible d'annuler cette saisie. Réessaie.")
        );
      }
    }

    return jsonResponse(
      { error: "Interaction not implemented yet" },
      501
    );
  },
};