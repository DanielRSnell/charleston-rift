// Site branding. Change here to rebrand for another area.
export const BRAND = {
  name: "Charleston Rift",
  city: "Charleston",
  region: "the Charleston area",
  tagline: "Riftbound events across the Lowcountry",
};

// Discord application ID (public). Fill in after creating the app to enable the "Add to Discord" button.
export const DISCORD_APP_ID = "";
// Send Messages (2048) + Embed Links (16384) + View Channel (1024)
export const DISCORD_INVITE = DISCORD_APP_ID
  ? `https://discord.com/oauth2/authorize?client_id=${DISCORD_APP_ID}&scope=bot+applications.commands&permissions=19456`
  : null;
