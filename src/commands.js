
export const commands = [
  { command: "start", description: "Start RFK MD" },
  { command: "menu", description: "Show bot menu" },
  { command: "ping", description: "Check bot status" },
  { command: "owner", description: "Owner information" },
  { command: "testmention", description: "Test mention audio" }
];

export function getMenu() {
  return (
    "🐉 RFK MD - RED DRAGON\n\n" +
    "/start - Start bot\n" +
    "/menu - Command menu\n" +
    "/ping - Bot status\n" +
    "/owner - Owner information\n" +
    "/testmention - Test audio\n\n" +
    "👑 Cyber Ghost MD"
  );
}
