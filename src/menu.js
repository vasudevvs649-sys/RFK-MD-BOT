
import { config } from "./config.js";

export function getMenuCaption(platform = "MULTI PLATFORM") {
  return `
╭━━━〔 🐉 RFK MD BOT 〕━━━╮
┃
┃ 👑 CYBER GHOST MD
┃ ⚡ STATUS: ONLINE
┃ 🌐 PLATFORM: ${platform}
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 ⚙️ GENERAL 〕━━╮
┃ .ping
┃ .alive
┃ .runtime
┃ .speed
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎵 AUDIO 〕━━╮
┃ .setaudio
┃ .setmention
┃ .testmention
╰━━━━━━━━━━━━━━━━╯

╭━━〔 🛠️ UTILITY 〕━━╮
┃ .info
┃ .repo
┃ .privacy
┃ .platform
┃ .help
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 👥 GROUP 〕━━╮
┃ .groupid
┃ .groupinfo
┃ .admins
┃ .tagall
╰━━━━━━━━━━━━━━━━╯

╭━━〔 🎮 FUN 〕━━╮
┃ .joke
┃ .quote
┃ .meme
┃ .dice
┃ .flip
╰━━━━━━━━━━━━━━━━╯

╭━━〔 👑 OWNER 〕━━╮
┃ .settings
┃ .setprefix
┃ .setmode
╰━━━━━━━━━━━━━━━━╯

💜 POWERED BY CYBER GHOST MD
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
