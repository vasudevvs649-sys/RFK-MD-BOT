import * as Baileys from "@whiskeysockets/baileys";
import P from "pino";
import fs from "fs";
import path from "path";
import { sendWhatsAppMenu } from "./menu.js";
import {
  useMongoAuthState,
  listSavedWhatsAppUserIds,
  deleteMongoAuthState
} from "./mongo-auth.js";
import sharp from "sharp";
import ffmpegPath from "ffmpeg-static";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

const makeWASocket =
  Baileys.default?.default ??
  Baileys.default ??
  Baileys.makeWASocket;

const {
  DisconnectReason,
  downloadMediaMessage
} = Baileys;

if (typeof makeWASocket !== "function") {
  throw new Error("Baileys socket export is invalid.");
}

if (typeof downloadMediaMessage !== "function") {
  throw new Error("Baileys downloadMediaMessage is unavailable.");
}

const sessions = new Map();
const startingSessions = new Set();
const tagCooldowns = new Map();
const userPrefixes = new Map();

const BOT_NAME = "RFK MD";
const BRAND_NAME = "CYBER GHOST MD";
const REPO_URL = "https://github.com/vasudevvs649-sys/RFK-MD-BOT";
const START_TIME = Date.now();

const WELCOME_MESSAGE = `💎 RFK MD – DEVELOPED BY CYBER GHOST MD👻

✅ നിങ്ങളുടെ WhatsApp കണക്ഷൻ വിജയകരമായി പൂർത്തിയായി!

💜 CYBER GHOST MD ഉപയോഗിക്കുന്നതിന് നന്ദി.

നിങ്ങളുടെ ബോട്ട് സേവനം ഇപ്പോൾ സജ്ജമാണ്. സന്തോഷത്തോടെ ഉപയോഗിക്കൂ!`;

export const MENU_TEXT = `
╭━━━〔 🐉 RFK MD BOT 〕━━━╮
┃
┃  👑 CYBER GHOST MD
┃  ⚡ STATUS: ONLINE
┃  🤖 MODE: PUBLIC
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 ⚙️ GENERAL 〕━━╮
┃ .ping   .alive
┃ .runtime .speed
┃ .owner  .info
┃ .vv  .viewonce
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎵 AUDIO 〕━━╮
┃ .setaudio
┃ .setmention
┃ .testmention
╰━━━━━━━━━━━━━━━━╯

╭━━〔 👥 GROUP 〕━━╮
┃ .groupid .groupinfo
┃ .admins  .tagall
╰━━━━━━━━━━━━━━━━━╯

╭━━〔 🎮 FUN 〕━━╮
┃ .joke  .quote
┃ .meme  .dice
┃ .flip
╰━━━━━━━━━━━━━━╯

╭━━〔 👑 OWNER 〕━━╮
┃ .settings
┃ .setprefix
┃ .setmode
╰━━━━━━━━━━━━━━━━╯

       POWERED BY CYBER GHOST 👻
`;

export const MENU_CATEGORIES = {
  general: [".ping", ".alive", ".runtime", ".speed", ".menu", ".owner"],
  audio: [".setaudio", ".setmention", ".testmention"],
  utility: [".info", ".repo", ".privacy", ".platform", ".help"],
  fun: [".joke", ".quote", ".meme", ".dice", ".flip"],
  group: [".groupid", ".groupinfo", ".admins", ".tagall"],
  owner: [".settings", ".setprefix", ".setmode"]
};

function unwrapMessage(message) {
  let current = message;

  for (let i = 0; i < 6; i++) {
    if (!current || typeof current !== "object") break;

    const next =
      current.ephemeralMessage?.message ||
      current.viewOnceMessage?.message ||
      current.viewOnceMessageV2?.message ||
      current.viewOnceMessageV2Extension?.message ||
      current.documentWithCaptionMessage?.message;

    if (!next) break;
    current = next;
  }

  return current;
}

function getMessageText(message) {
  const msg = unwrapMessage(message);

  return (
    msg?.conversation ||
    msg?.extendedTextMessage?.text ||
    msg?.imageMessage?.caption ||
    msg?.videoMessage?.caption ||
    msg?.documentMessage?.caption ||
    msg?.buttonsResponseMessage?.selectedButtonId ||
    msg?.listResponseMessage?.singleSelectReply?.selectedRowId ||
    msg?.templateButtonReplyMessage?.selectedId ||
    ""
  );
}

function findContextInfo(message) {
  const root = unwrapMessage(message);
  if (!root || typeof root !== "object") return null;

  const queue = [root];
  const visited = new Set();

  while (queue.length) {
    const item = queue.shift();

    if (!item || typeof item !== "object" || visited.has(item)) {
      continue;
    }

    visited.add(item);

    if (item.contextInfo) return item.contextInfo;

    for (const [key, value] of Object.entries(item)) {
      if (key === "quotedMessage" || key === "messageContextInfo") {
        continue;
      }

      if (value && typeof value === "object") {
        queue.push(value);
      }
    }
  }

  return null;
}

function getMentionedJids(message) {
  const root = unwrapMessage(message);
  const found = [];
  const queue = [root];
  const visited = new Set();

  while (queue.length) {
    const item = queue.shift();

    if (!item || typeof item !== "object" || visited.has(item)) {
      continue;
    }

    visited.add(item);

    if (Array.isArray(item.contextInfo?.mentionedJid)) {
      found.push(...item.contextInfo.mentionedJid);
    }

    for (const [key, value] of Object.entries(item)) {
      if (key === "quotedMessage" || key === "messageContextInfo") {
        continue;
      }

      if (value && typeof value === "object") {
        queue.push(value);
      }
    }
  }

  return [...new Set(found.filter(Boolean))];
}

function normalizeJid(jid) {
  if (!jid) return "";
  return String(jid).split("@")[0].split(":")[0];
}

/* =========================================
   CREATE MENTION VIDEO
========================================= */

async function createMentionVideo(audioPath, sessionDir) {
  if (!ffmpegPath) {
    throw new Error("FFmpeg is unavailable.");
  }

  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const imagePath = path.join(sessionDir, `mention-${id}.png`);
  const videoPath = path.join(sessionDir, `mention-${id}.mp4`);

  const svg = `
  <svg width="720" height="1280" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#090018"/>
        <stop offset="50%" stop-color="#260052"/>
        <stop offset="100%" stop-color="#05000d"/>
      </linearGradient>
      <linearGradient id="purple" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#a855f7"/>
        <stop offset="100%" stop-color="#ec4899"/>
      </linearGradient>
    </defs>

    <rect width="720" height="1280" fill="url(#bg)"/>
    <rect x="35" y="35" width="650" height="1210"
      rx="35" fill="none" stroke="#a855f7" stroke-width="3"/>

    <circle cx="360" cy="330" r="170"
      fill="none" stroke="#a855f7" stroke-width="3"/>
    <circle cx="360" cy="330" r="140"
      fill="#17002e" stroke="#ec4899" stroke-width="2"/>

    <text x="360" y="300" text-anchor="middle"
      fill="#ffffff" font-size="45">🐉</text>
    <text x="360" y="375" text-anchor="middle"
      fill="#d8b4fe" font-size="30" font-weight="bold">
      CYBER GHOST MD
    </text>

    <text x="360" y="620" text-anchor="middle"
      fill="#ffffff" font-size="43" font-weight="bold">
      MENTION DETECTED
    </text>

    <text x="360" y="690" text-anchor="middle"
      fill="#d8b4fe" font-size="27">
      YOUR SPECIAL AUDIO
    </text>

    <rect x="100" y="770" width="520" height="5"
      rx="3" fill="url(#purple)"/>

    <g fill="#c084fc">
      ${Array.from({ length: 35 }, (_, i) => {
        const h = 25 + ((i * 37) % 100);
        return `<rect x="${125 + i * 13}" y="${900 - h / 2}"
          width="6" height="${h}" rx="3"/>`;
      }).join("")}
    </g>

    <text x="360" y="1080" text-anchor="middle"
      fill="#ffffff" font-size="34" font-weight="bold">
      RFK MD BOT
    </text>
    <text x="360" y="1140" text-anchor="middle"
      fill="#c084fc" font-size="24">
      POWERED BY CYBER GHOST
    </text>
  </svg>`;

  try {
    await sharp(Buffer.from(svg))
      .png()
      .toFile(imagePath);

    await execFileAsync(ffmpegPath, [
      "-y",
      "-loop", "1",
      "-i", imagePath,
      "-i", audioPath,
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-tune", "stillimage",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "128k",
      "-shortest",
      "-movflags", "+faststart",
      "-threads", "1",
      videoPath
    ]);

    return fs.readFileSync(videoPath);
  } finally {
    for (const file of [imagePath, videoPath]) {
      try {
        fs.unlinkSync(file);
      } catch {}
    }
  }
}

function formatUptime(ms) {
  const seconds = Math.floor(ms / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return `${days}d ${hours}h ${minutes}m ${secs}s`;
}

function getSenderJid(msg, jid) {
  return msg.key.participant || msg.key.remoteJid || jid;
}

async function isGroupAdmin(socket, jid, sender) {
  if (!jid.endsWith("@g.us")) return false;

  const metadata = await socket.groupMetadata(jid);
  const senderId = normalizeJid(sender);

  const participant = metadata.participants.find(item =>
    normalizeJid(item.id) === senderId ||
    normalizeJid(item.phoneNumber) === senderId
  );

  return Boolean(
    participant?.admin === "admin" ||
    participant?.admin === "superadmin"
  );
}

async function handleTagAll(socket, jid, msg) {
  if (!jid.endsWith("@g.us")) {
    return socket.sendMessage(jid, {
      text: "⚠️ .tagall can only be used in groups."
    });
  }

  const sender = getSenderJid(msg, jid);
  const admin = await isGroupAdmin(socket, jid, sender);

  if (!admin && !msg.key.fromMe) {
    return socket.sendMessage(jid, {
      text: "⛔ Only group admins can use .tagall."
    });
  }

  const now = Date.now();
  const lastUsed = tagCooldowns.get(jid) || 0;

  if (now - lastUsed < 60000) {
    return socket.sendMessage(jid, {
      text: "⏳ Please wait before using .tagall again."
    });
  }

  const metadata = await socket.groupMetadata(jid);
  const participants = metadata.participants || [];

  if (participants.length > 50) {
    return socket.sendMessage(jid, {
      text: "⚠️ This group has more than 50 members. Tagging everyone is disabled."
    });
  }

  tagCooldowns.set(jid, now);

  const mentions = participants.map(item => item.id);

  return socket.sendMessage(jid, {
    text:
      "📢 Group announcement\n\n" +
      mentions.map(id => "@" + id.split("@")[0]).join(" "),
    mentions
  });
}

/* =========================================
   WHATSAPP CONNECTION
========================================= */

export async function startWhatsApp(
  userId,
  phoneNumber,
  onStatus,
  { restoreOnly = false } = {}
) {
  const sessionId = String(userId);
  const number = String(phoneNumber || "").replace(/\D/g, "");

  if (!restoreOnly && (number.length < 10 || number.length > 15)) {
    throw new Error("Invalid phone number.");
  }

  const existingSession = sessions.get(sessionId);

  if (existingSession) {
    if (existingSession.closed) {
      sessions.delete(sessionId);
    } else {
      throw new Error(
        "Your WhatsApp session is already active. Disconnect it before pairing another number."
      );
    }
  }

  if (startingSessions.has(sessionId)) {
    throw new Error(
      "A WhatsApp pairing request is already starting. Please wait."
    );
  }

  startingSessions.add(sessionId);

  const sessionDir = path.join("sessions", sessionId);
  const audioPath = path.join(sessionDir, "mention-audio");
  const audioMetaPath = path.join(sessionDir, "mention-audio.json");

  let authState;

  try {
    fs.mkdirSync(sessionDir, { recursive: true });
    authState = await useMongoAuthState(sessionId);
  } catch (error) {
    startingSessions.delete(sessionId);
    throw error;
  }

  startingSessions.delete(sessionId);

  const { state, saveCreds } = authState;

  if (restoreOnly && !state.creds.registered) {
    return "NOT_REGISTERED";
  }

  const session = {
    socket: null,
    retries: 0,
    closed: false,
    mode: "public",
    pairingRequested: false,
    pairingResolved: false,
    resolvePairing: null,
    rejectPairing: null,
    timeout: null,

    // പുതിയ pairing ആണെങ്കിൽ മാത്രം welcome message അയക്കും
    isNewPairing: !restoreOnly && !state.creds.registered,
    welcomeSent: false
  };

  sessions.set(sessionId, session);

  const cleanup = () => {
    session.closed = true;
    clearTimeout(session.timeout);

    if (sessions.get(sessionId) === session) {
      sessions.delete(sessionId);
    }

    try {
      session.socket?.end();
    } catch {}
  };

  const connect = () => {
    if (session.closed) return;

    const socket = makeWASocket({
      auth: state,
      logger: P({ level: "silent" }),
      printQRInTerminal: false
    });

    session.socket = socket;

    socket.ev.on("creds.update", saveCreds);

    socket.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;

      for (const msg of messages) {
        try {
          if (!msg.message || !msg.key.remoteJid) continue;

          const jid = msg.key.remoteJid;

          if (jid === "status@broadcast") continue;

          const message = unwrapMessage(msg.message);
          const rawText = getMessageText(message).trim();
          const prefix = userPrefixes.get(sessionId) || ".";
          const isCommand = rawText.startsWith(prefix);

          const commandParts = isCommand
            ? rawText.slice(prefix.length).trim().split(/\s+/)
            : [];

          const command = commandParts[0]
            ? `.${commandParts[0].toLowerCase()}`
            : "";

          const args = commandParts.slice(1);
          const context = findContextInfo(message);
          const sender = getSenderJid(msg, jid);

          const sendText = async content =>
            socket.sendMessage(jid, { text: content });

          const sendMentionVideo = async () => {
            if (!fs.existsSync(audioPath)) {
              await sendText(
                "⚠️ Mention audio is not set. Reply to an audio with .setaudio"
              );
              return;
            }

            try {
              const videoBuffer = await createMentionVideo(
                audioPath,
                sessionDir
              );

              await socket.sendMessage(jid, {
                video: videoBuffer,
                mimetype: "video/mp4",
                caption: "🐉 RFK MD | 💜 CYBER GHOST MD"
              });
            } catch (error) {
              console.error("Mention video error:", error);
              await sendText("❌ Could not create the mention video.");
            }
          };

          if (
            session.mode === "private" &&
            !msg.key.fromMe &&
            command
          ) {
            continue;
          }

          switch (command) {
            case ".ping":
              await sendText("🏓 PONG!\n🐉 RFK MD is online.");
              break;

            case ".alive":
              await sendText(
                `🐉 ${BOT_NAME} ALIVE!\n💜 ${BRAND_NAME}\n✅ WhatsApp connected.`
              );
              break;

            case ".menu":
            case ".help":
            case ".list":
              await sendWhatsAppMenu(socket, jid);
              break;

            case ".owner":
              await sendText(
                `👑 Owner: ${BRAND_NAME}\n🐉 Bot: ${BOT_NAME}`
              );
              break;

            case ".runtime":
              await sendText(
                `⏱️ Runtime: ${formatUptime(Date.now() - START_TIME)}`
              );
              break;

            case ".speed": {
              const start = Date.now();

              await socket.sendMessage(jid, {
                text: "⚡ RFK MD Speed Test"
              });

              await sendText(
                `🚀 Response Latency: ${Date.now() - start} ms`
              );
              break;
            }

            case ".platform":
              await sendText(
                `🖥️ Platform: ${process.platform}\n` +
                `📦 Node.js: ${process.version}\n` +
                `🐉 Bot: ${BOT_NAME}`
              );
              break;

            case ".info":
              await sendText(
                `🐉 ${BOT_NAME}\n💜 ${BRAND_NAME}\n` +
                `📦 Version: 1.0.0\n🔗 ${REPO_URL}`
              );
              break;

            case ".repo":
            case ".gitrepo":
              await sendText(`🔗 RFK MD Repository:\n${REPO_URL}`);
              break;

            case ".privacy":
              await sendText(
                "🔒 Each Telegram user has a separate WhatsApp session. Do not share pairing codes or session files."
              );
              break;

            case ".setaudio":
            case ".setmention": {
              if (!msg.key.fromMe) {
                await sendText(
                  "⛔ Only the linked WhatsApp account can set mention audio."
                );
                break;
              }
              
case ".vv":
case ".viewonce": {
  const quotedMessage = context?.quotedMessage;
  const quotedRoot = unwrapMessage(quotedMessage);
  const imageMessage = quotedRoot?.imageMessage;

  if (!imageMessage || !context?.stanzaId) {
    await sendText(
      "⚠️ Reply to an image with .vv\n\n💜 CYBER GHOST MD"
    );
    break;
  }

  try {
    const quotedKey = {
      remoteJid: jid,
      id: context.stanzaId,
      fromMe: Boolean(
        context.participant &&
        normalizeJid(context.participant) ===
        normalizeJid(socket.user?.id)
      )
    };

    if (context.participant) {
      quotedKey.participant = context.participant;
    }

    const quoted = {
      key: quotedKey,
      message: quotedMessage
    };

    const buffer = await downloadMediaMessage(
      quoted,
      "buffer",
      {},
      {
        logger: P({ level: "silent" }),
        reuploadRequest: socket.updateMediaMessage
      }
    );

    if (!buffer || !buffer.length) {
      throw new Error("Image download failed.");
    }

    await socket.sendMessage(jid, {
      image: buffer,
      mimetype: imageMessage.mimetype || "image/jpeg",
      caption: "💜 CYBER GHOST MD 👻",
      viewOnce: true
    });

    console.log("View Once image sent.");

  } catch (error) {
    console.error("View Once error:", error);

    await sendText(
      "❌ Could not send View Once image.\nPlease try again."
    );
  }

  break;
}


              const quotedMessage = context?.quotedMessage;
              const audioMessage = quotedMessage?.audioMessage;

              if (!audioMessage || !context?.stanzaId) {
                await sendText(
                  "⚠️ Reply directly to an audio message with .setaudio"
                );
                break;
              }

              const quotedKey = {
                remoteJid: jid,
                id: context.stanzaId,
                fromMe: false
              };

              if (context.participant) {
                quotedKey.participant = context.participant;
              }

              const quoted = {
                key: quotedKey,
                message: quotedMessage
              };

              try {
                const buffer = await downloadMediaMessage(
                  quoted,
                  "buffer",
                  {},
                  {
                    logger: P({ level: "silent" }),
                    reuploadRequest: socket.updateMediaMessage
                  }
                );

                if (!buffer || !buffer.length) {
                  throw new Error("Downloaded audio is empty.");
                }

                const tempPath = `${audioPath}.tmp`;
                const tempMetaPath = `${audioMetaPath}.tmp`;

                fs.writeFileSync(tempPath, buffer);

                fs.writeFileSync(
                  tempMetaPath,
                  JSON.stringify({
                    mimetype: audioMessage.mimetype || "audio/mpeg",
                    ptt: Boolean(audioMessage.ptt),
                    updatedAt: new Date().toISOString()
                  })
                );

                fs.renameSync(tempPath, audioPath);
                fs.renameSync(tempMetaPath, audioMetaPath);

                await sendText(
                  "✅ RFK MD Mention Audio Updated!\n\nUse .testmention to test it."
                );
              } catch (error) {
                console.error("Set audio error:", error);

                await sendText(
                  "❌ Could not save this audio.\nPlease try replying to the original audio again."
                );
              }

              break;
            }

            case ".testmention":
              await sendMentionVideo();
              break;

            case ".groupid":
              if (!jid.endsWith("@g.us")) {
                await sendText("⚠️ This command works in groups only.");
                break;
              }

              await sendText(`🆔 Group ID:\n${jid}`);
              break;

            case ".groupinfo":
              if (!jid.endsWith("@g.us")) {
                await sendText("⚠️ This command works in groups only.");
                break;
              }

              try {
                const metadata = await socket.groupMetadata(jid);

                await sendText(
                  `👥 GROUP INFO\n\n` +
                  `📛 Name: ${metadata.subject}\n` +
                  `🆔 ID: ${jid}\n` +
                  `👤 Members: ${metadata.participants.length}\n` +
                  `👑 Owner: ${metadata.owner || "Not available"}`
                );
              } catch (error) {
                await sendText("❌ Unable to fetch group information.");
              }

              break;

            case ".admins":
              if (!jid.endsWith("@g.us")) {
                await sendText("⚠️ This command works in groups only.");
                break;
              }

              try {
                const metadata = await socket.groupMetadata(jid);

                const admins = metadata.participants.filter(
                  item =>
                    item.admin === "admin" ||
                    item.admin === "superadmin"
                );

                if (!admins.length) {
                  await sendText("⚠️ No group admins found.");
                  break;
                }

                await socket.sendMessage(jid, {
                  text:
                    "👑 GROUP ADMINS\n\n" +
                    admins.map(item => `@${item.id.split("@")[0]}`).join("\n"),
                  mentions: admins.map(item => item.id)
                });
              } catch (error) {
                await sendText("❌ Unable to fetch group admins.");
              }

              break;

            case ".tagall":
              try {
                await handleTagAll(socket, jid, msg);
              } catch (error) {
                console.error("Tagall error:", error);
                await sendText("❌ Unable to tag group members.");
              }

              break;

            case ".joke":
              await sendText(
                "😂 Programmer: My code works!\n" +
                "🤖 Bot: Then why are you still debugging?\n" +
                "💻 Programmer: That's the mystery!"
              );
              break;

            case ".quote":
              await sendText(
                "💜 DAILY QUOTE\n\n" +
                "\"Small steps every day lead to big results.\"\n\n" +
                "🐉 RFK MD | CYBER GHOST MD"
              );
              break;

            case ".dice": {
              const result = Math.floor(Math.random() * 6) + 1;

              await sendText(
                `🎲 DICE ROLL\n\nResult: ${result}\n🐉 RFK MD`
              );

              break;
            }

            case ".flip": {
              const result =
                Math.random() < 0.5 ? "HEADS 🪙" : "TAILS 🪙";

              await sendText(
                `🪙 COIN FLIP\n\nResult: ${result}\n🐉 RFK MD`
              );

              break;
            }

            case ".meme":
              await sendText(
                "😂 PROGRAMMER MEME\n\n" +
                "Me: Just one small code change.\n" +
                "Also me: 47 errors later... 💀\n\n" +
                "🐉 RFK MD | CYBER GHOST MD"
              );
              break;

            case ".settings":
              if (!msg.key.fromMe) {
                await sendText("⛔ Owner only command.");
                break;
              }

              await sendText(
                "⚙️ RFK MD SETTINGS\n\n" +
                `🐉 Bot: ${BOT_NAME}\n` +
                `💜 Brand: ${BRAND_NAME}\n` +
                `🔊 Mention Audio: ${fs.existsSync(audioPath) ? "Set" : "Not set"}\n` +
                `📱 Platform: WhatsApp\n` +
                `🔒 Session Mode: ${session.mode.toUpperCase()}`
              );

              break;

            case ".setprefix": {
              if (!msg.key.fromMe) {
                await sendText("⛔ Owner only command.");
                break;
              }

              const newPrefix = args[0];

              if (
                !newPrefix ||
                newPrefix.length > 3 ||
                /\s/.test(newPrefix)
              ) {
                await sendText("⚠️ Usage: .setprefix !");
                break;
              }

              userPrefixes.set(sessionId, newPrefix);

              await sendText(
                `✅ Prefix updated!\n\nNew prefix: ${newPrefix}\nExample: ${newPrefix}ping`
              );

              break;
            }

            case ".setmode": {
              if (!msg.key.fromMe) {
                await sendText("⛔ Owner only command.");
                break;
              }

              const mode = args[0]?.toLowerCase();

              if (!["public", "private"].includes(mode)) {
                await sendText(
                  "⚙️ Usage:\n.setmode public\n.setmode private"
                );
                break;
              }

              session.mode = mode;

              await sendText(
                `✅ Bot mode updated!\n\nMode: ${mode.toUpperCase()}`
              );

              break;
            }

            default:
              break;
          }

          if (
            jid.endsWith("@g.us") &&
            !msg.key.fromMe &&
            !isCommand
          ) {
            const mentions = getMentionedJids(message);

            const ownIds = [
              socket.user?.id,
              socket.user?.lid
            ]
              .filter(Boolean)
              .map(normalizeJid);

            const mentionedBot = mentions.some(id =>
              ownIds.includes(normalizeJid(id))
            );

            if (mentionedBot) {
              await sendMentionVideo();
            }
          }
        } catch (error) {
          console.error("WhatsApp message error:", error);
        }
      }
    });

    socket.ev.on("connection.update", async update => {
      if (session.closed || session.socket !== socket) return;

      const { connection, qr, lastDisconnect } = update;

      if (connection === "open") {
        session.retries = 0;

        console.log(`WhatsApp connected: ${sessionId}`);

        // പുതിയ pairing വിജയിച്ചാൽ മാത്രം സ്വന്തം WhatsApp DM-ൽ welcome അയക്കുക
        if (
          session.isNewPairing &&
          !session.welcomeSent &&
          socket.user?.id
        ) {
          session.welcomeSent = true;

          try {
            await socket.sendMessage(socket.user.id, {
              text: WELCOME_MESSAGE
            });

            console.log(`Welcome message sent: ${sessionId}`);
          } catch (error) {
            console.error("Welcome message failed:", error.message);
          }
        }

        if (typeof onStatus === "function") {
          try {
            await onStatus("connected");
          } catch (error) {
            console.error("Status notification failed:", error.message);
          }
        }
      }

      if (connection === "close") {
        const statusCode =
          lastDisconnect?.error?.output?.statusCode;

        console.log(
          `WhatsApp disconnected: ${sessionId}, status: ${statusCode}`
        );

        if (statusCode === DisconnectReason.loggedOut) {
          cleanup();

          try {
            await deleteMongoAuthState(sessionId);
          } catch (error) {
            console.error(
              `❌ Could not delete logged-out session for ${sessionId}:`,
              error.message
            );
          }

          if (!session.pairingResolved) {
            session.pairingResolved = true;

            session.rejectPairing?.(
              new Error("WhatsApp logged out.")
            );
          }

          return;
        }

        if (session.retries >= 5) {
          cleanup();

          if (!session.pairingResolved) {
            session.pairingResolved = true;

            session.rejectPairing?.(
              new Error("WhatsApp reconnect attempts failed.")
            );
          }

          return;
        }

        session.retries++;

        const delay =
          statusCode === DisconnectReason.restartRequired
            ? 1000
            : Math.min(session.retries * 2000, 10000);

        setTimeout(() => {
          if (!session.closed && session.socket === socket) {
            connect();
          }
        }, delay);
      }

      if (!session.pairingRequested && qr && !state.creds.registered) {
        session.pairingRequested = true;

        try {
          const code = await socket.requestPairingCode(number);

          if (!session.closed && !session.pairingResolved) {
            session.pairingResolved = true;
            clearTimeout(session.timeout);
            session.resolvePairing?.(code);
          }
        } catch (error) {
          cleanup();

          if (!session.pairingResolved) {
            session.pairingResolved = true;
            session.rejectPairing?.(error);
          }
        }
      }
    });
  };

  if (state.creds.registered) {
    session.pairingResolved = true;
    connect();
    return "ALREADY_CONNECTED";
  }

  const pairingPromise = new Promise((resolve, reject) => {
    session.resolvePairing = resolve;
    session.rejectPairing = reject;

    session.timeout = setTimeout(() => {
      if (!session.pairingResolved) {
        session.pairingResolved = true;
        cleanup();

        reject(new Error("Pairing code request timed out."));
      }
    }, 60000);
  });

  try {
    connect();
  } catch (error) {
    cleanup();

    if (!session.pairingResolved) {
      session.pairingResolved = true;
      session.rejectPairing?.(error);
    }
  }

  return pairingPromise;
}

/* =========================================
   RESTORE SAVED WHATSAPP SESSIONS
========================================= */

export async function restoreWhatsAppSessions() {
  const userIds = await listSavedWhatsAppUserIds();

  console.log(
    `🔄 Restoring ${userIds.length} WhatsApp sessions...`
  );

  for (const userId of userIds) {
    try {
      const result = await startWhatsApp(
        userId,
        "",
        undefined,
        { restoreOnly: true }
      );

      if (result === "ALREADY_CONNECTED") {
        console.log(`✅ Session restored: ${userId}`);
      }
    } catch (error) {
      console.error(
        `❌ Session restore failed for ${userId}:`,
        error.message
      );
    }
  }

  console.log("✅ WhatsApp session recovery scan completed.");
}
