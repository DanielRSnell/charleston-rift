// Slash command definitions. Registered with Discord by scripts/discord-register.ts.
const TYPE_CHOICES = [
  { name: "Nexus Night", value: "NEXUS_NIGHT" },
  { name: "Summoner Skirmish", value: "SUMMONER_SKIRMISH" },
  { name: "Pre-Rift", value: "PRE_RIFT" },
  { name: "Nexus Cup", value: "NEXUS_CUP" },
  { name: "Challenge Series", value: "CHALLENGE_SERIES" },
];
export const TOPICS = ["events", "tickets", "premier", "digest"] as const;
export type Topic = (typeof TOPICS)[number];

const STRING = 3;
const INTEGER = 4;
const MANAGE_GUILD = "32";

export const COMMANDS = [
  {
    name: "next",
    description: "Next Riftbound store events around Charleston",
    options: [
      { type: STRING, name: "type", description: "Only this kind of event", required: false, choices: TYPE_CHOICES },
      { type: INTEGER, name: "count", description: "How many (1 to 10)", required: false, min_value: 1, max_value: 10 },
    ],
  },
  { name: "week", description: "Every Riftbound store event in the next 7 days" },
  {
    name: "premier",
    description: "Upcoming Showdowns, Regionals, Championships and Continentals",
    options: [
      {
        type: STRING,
        name: "region",
        description: "US, international or everywhere",
        required: false,
        choices: [
          { name: "US", value: "us" },
          { name: "International", value: "intl" },
          { name: "Everywhere", value: "all" },
        ],
      },
    ],
  },
  { name: "tickets", description: "Latest badge and ticket sale posts" },
  {
    name: "store",
    description: "A store's upcoming Riftbound events",
    options: [{ type: STRING, name: "name", description: "Store name", required: true, autocomplete: true }],
  },
  {
    name: "subscribe",
    description: "Post Charleston Rift updates in this channel",
    default_member_permissions: MANAGE_GUILD,
    options: [
      {
        type: STRING,
        name: "what",
        description: "What to post here (default: everything)",
        required: false,
        choices: [
          { name: "Everything", value: "all" },
          { name: "New store events", value: "events" },
          { name: "Ticket and badge alerts", value: "tickets" },
          { name: "New premier events", value: "premier" },
          { name: "Monday weekly roundup", value: "digest" },
        ],
      },
    ],
  },
  { name: "unsubscribe", description: "Stop posting Charleston Rift updates in this channel", default_member_permissions: MANAGE_GUILD },
];
