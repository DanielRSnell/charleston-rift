// Registers (overwrites) the bot's global slash commands.
//   node --env-file-if-exists=.dev.vars scripts/discord-register.ts
// Needs DISCORD_APP_ID and DISCORD_BOT_TOKEN (Developer Portal > your app > General Information / Bot).
import { COMMANDS } from "../src/lib/core/discord-commands.ts";

const appId = process.env.DISCORD_APP_ID;
const token = process.env.DISCORD_BOT_TOKEN;
if (!appId || !token) {
  console.error("Set DISCORD_APP_ID and DISCORD_BOT_TOKEN in .dev.vars first.");
  process.exit(1);
}
const res = await fetch(`https://discord.com/api/v10/applications/${appId}/commands`, {
  method: "PUT",
  headers: { "content-type": "application/json", authorization: `Bot ${token}` },
  body: JSON.stringify(COMMANDS),
});
if (!res.ok) {
  console.error(`Failed (${res.status}): ${await res.text()}`);
  process.exit(1);
}
const list = (await res.json()) as { name: string }[];
console.log(`Registered ${list.length} commands: ${list.map((c) => "/" + c.name).join(" ")}`);
// Send Messages (2048) + Embed Links (16384) + View Channel (1024)
console.log(`Invite: https://discord.com/oauth2/authorize?client_id=${appId}&scope=bot+applications.commands&permissions=19456`);
