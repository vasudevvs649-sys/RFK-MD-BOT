
import { config } from "./config.js";

export function getMenuCaption(platform = "WHATSAPP") {
  return `
╭━━━━━━━━━━━━━━━━━━━━╮
       🐉 RFK MD BOT
      CYBER GHOST MD
╰━━━━━━━━━━━━━━━━━━━━╯

  ◈ STATUS     : ONLINE
  ◈ PLATFORM   : ${platform}
  ◈ PREFIX     : .

━━━━━━━━━━━━━━━━━━━━━━

  01. .ping
  ──────────────────
  02. .alive
  ──────────────────
  03. .runtime
  ──────────────────
  04. .speed
  ──────────────────
  05. .owner
  ──────────────────
  06. .info
  ──────────────────
  07. .setaudio
  ──────────────────
  08. .setmention
  ──────────────────
  09. .testmention
  ──────────────────
  10. .groupid
  ──────────────────
  11. .groupinfo
  ──────────────────
  12. .admins
  ──────────────────
  13. .tagall
  ──────────────────
  14. .joke
  ──────────────────
  15. .quote
  ──────────────────
  16. .meme
  ──────────────────
  17. .dice
  ──────────────────
  18. .flip
  ──────────────────
  19. .repo
  ──────────────────
  20. .privacy
  ──────────────────
  21. .platform
  ──────────────────
  22. .settings
  ──────────────────
  23. .setprefix
  ──────────────────
  24. .setmode
  ──────────────────

  POWERED BY CYBER GHOST MD
  🐉 RFK MD MULTI DEVICE BOT
`;
}

export async function sendWhatsAppMenu(socket, jid) {
  return socket.sendMessage(jid, {
    image: { url: config.botDP },
    caption: getMenuCaption("WHATSAPP")
  });
}

export async function sendTelegramMenu(ctx) {
  return ctx.replyWithPhoto(config.botDP, {
    caption: getMenuCaption("TELEGRAM")
  });
}
