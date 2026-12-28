
import { commands } from "./commands.js";

const applicationId = process.env.DISCORD_APPLICATION_ID;
const guildId = process.env.DISCORD_TEST_GUILD_ID;
const botToken = process.env.DISCORD_BOT_TOKEN;

if (!applicationId || !guildId || !botToken) {
  throw new Error("Identifiants Discord manquants dans les variables d'environnement.");
}

const response = await fetch(
  `https://discord.com/api/v10/applications/${applicationId}/guilds/${guildId}/commands`,
  {
    method: "PUT",
    headers: {
      "Authorization": `Bot ${botToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
  }
);

const result = await response.json();

if (!response.ok) {
  console.error("Erreur Discord :", result);
  process.exit(1);
}

console.log("Commandes enregistrées sur le serveur de test :");

for (const command of result) {
  console.log(`- /${command.name}`);
}