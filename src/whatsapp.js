
import * as Baileys from "@whiskeysockets/baileys";
import P from "pino";
import fs from "fs";
import path from "path";

const makeWASocket =
  Baileys.default?.default ??
  Baileys.default ??
  Baileys.makeWASocket;

const {
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage
} = Baileys;

if (typeof makeWASocket !== "function") {
  throw new Error("Baileys socket export is invalid.");
}

if (typeof downloadMediaMessage !== "function") {
  throw new Error("Baileys downloadMediaMessage export is invalid.");
}

const sessions = new Map();
const tagCooldowns = new Map();
const userPrefixes = new Map();

const BOT_NAME = "RFK MD";
const BRAND_NAME = "CYBER GHOST MD";
const REPO_URL = "https://github.com/vasudevvs649-sys/RFK-MD-BOT";
const START_TIME = Date.now();

export const MENU_TEXT = `
╔══════════════════════════╗
       🐉 RFK MD BOT
   💜 CYBER GHOST MD 💜
╚══════════════════════════╝

          ⚡ MAIN MENU ⚡

┌─────────────┬─────────────┐
│ ⚙️ GENERAL  │ 🔊 AUDIO    │
├─────────────┼─────────────┤
│ .ping       │ .setaudio   │
│ .alive      │ .setmention │
│ .runtime    │ .testmention│
│ .speed      │             │
│ .menu       │             │
│ .owner      │             │
├─────────────┼─────────────┤
│ 🛠️ UTILITY  │ 🎮 FUN      │
├─────────────┼─────────────┤
│ .info       │ .joke       │
│ .repo       │ .quote      │
│ .privacy    │ .meme       │
│ .platform   │ .dice       │
│ .help       │ .flip       │
├─────────────┼─────────────┤
│ 👑 GROUP    │ 🔥 OWNER    │
├─────────────┼─────────────┤
│ .groupid    │ .settings   │
│ .groupinfo  │             │
│ .admins     │ .setprefix  │
│ .tagall     │ .setmode    │
└─────────────┴─────────────┘

💜 POWERED BY CYBER GHOST MD
          ⚡ RFK MD ⚡
`;

export const MENU_CATEGORIES = {
  general: [".ping", ".alive", ".runtime", ".speed", ".menu", ".owner"],
  audio: [".setaudio", ".setmention", ".testmention"],
  utility: [".info", ".repo", ".privacy", ".platform", ".help"],
  fun: [".joke", ".quote", ".meme", ".dice", ".flip"],
  group: [".groupid", ".groupinfo", ".admins", ".tagall"],
  owner: [".settings", ".setprefix", ".setmode"]
};

function getMessageText(message) {
  return (
    message?.conversation ||
    message?.extendedTextMessage?.text ||
    message?.imageMessage?.caption ||
    message?.videoMessage?.caption ||
    message?.documentMessage?.caption ||
    ""
  );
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
  return msg.key?.participant || msg.key?.remoteJid || jid;
}

async function isGroupAdmin(socket, jid, sender) {
  if (!jid.endsWith("@g.us")) return false;

  const metadata = await socket.groupMetadata(jid);

  const participant = metadata.participants.find(
    item =>
      item.id === sender ||
      item.phoneNumber === sender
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
  const isAdmin = await isGroupAdmin(socket, jid, sender);

  if (!isAdmin && !msg.key.fromMe) {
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
      text: "⚠️ This group has more than 50 members. Tagging everyone is disabled to prevent spam."
    });
  }

  tagCooldowns.set(jid, now);

  const mentions = participants
    .map(item => item.id)
    .filter(Boolean);

  return socket.sendMessage(jid, {
    text:
      "📢 Group announcement\n\n" +
      mentions.map(id => "@" + id.split("@")[0]).join(" "),
    mentions
  });
}

export async function startWhatsApp(userId, phoneNumber, onStatus) {
  const sessionId = String(userId);
  const number = String(phoneNumber).replace(/\D/g, "");

  if (number.length < 10 || number.length > 15) {
    throw new Error("Invalid phone number.");
  }

  if (sessions.has(sessionId)) {
    throw new Error("A WhatsApp session is already running.");
  }

  const sessionDir = path.join("sessions", sessionId);

  fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } =
    await useMultiFileAuthState(sessionDir);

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
    reconnectTimer: null
  };

  sessions.set(sessionId, session);

  const cleanup = () => {
    session.closed = true;

    clearTimeout(session.timeout);
    clearTimeout(session.reconnectTimer);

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
          if (
            !msg.message ||
            !msg.key.remoteJid ||
            msg.key.remoteJid === "status@broadcast"
          ) {
            continue;
          }

          const jid = msg.key.remoteJid;
          const message = msg.message;

          const text = getMessageText(message).trim();
          const prefix = userPrefixes.get(sessionId) || ".";

          const isCommand = text.startsWith(prefix);

          const commandParts = isCommand
            ? text.slice(prefix.length).trim().split(/\s+/)
            : [];

          const commandName = commandParts[0] || "";

          const command = commandName
            ? "." + commandName.toLowerCase()
            : "";

          const args = commandParts.slice(1);

          const context =
            message.extendedTextMessage?.contextInfo;

          const sender = getSenderJid(msg, jid);

          const audioPath = path.join(
            sessionDir,
            "mention-audio"
          );

          const sendText = async content =>
            socket.sendMessage(jid, { text: content });

          const sendAudio = async () => {
            if (!fs.existsSync(audioPath)) {
              await sendText(
                "⚠️ Mention audio is not set. Reply to an audio with .setaudio"
              );
              return;
            }

            await socket.sendMessage(jid, {
              audio: fs.readFileSync(audioPath),
              mimetype: "audio/mpeg",
              ptt: false
            });
          };

          if (
            session.mode === "private" &&
            !msg.key.fromMe &&
            command !== ""
          ) {
            continue;
          }

          switch (command) {
            case ".ping":
              await sendText(
                "🏓 PONG!\n🐉 RFK MD is online."
              );
              break;

            case ".alive":
              await sendText(
                `🐉 ${BOT_NAME} ALIVE!\n💜 ${BRAND_NAME}\n✅ WhatsApp connected.`
              );
              break;

            case ".menu":
              await sendText(MENU_TEXT);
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

              const latency = Date.now() - start;

              await sendText(
                `🚀 Send Latency: ${latency} ms`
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
                `📦 Version: 1.0.0\n` +
                `🔗 ${REPO_URL}`
              );
              break;

            case ".repo":
            case ".gitrepo":
              await sendText(
                `🔗 RFK MD Repository:\n${REPO_URL}`
              );
              break;

            case ".privacy":
              await sendText(
                "🔒 Privacy: This bot uses a separate WhatsApp session folder for each Telegram user. Do not share pairing codes or session files."
              );
              break;

            case ".help":
            case ".list":
              await sendText(MENU_TEXT);
              break;

            case ".setaudio":
            case ".setmention": {
              if (!msg.key.fromMe) {
                await sendText(
                  "⛔ Only the linked WhatsApp account can set mention audio."
                );
                break;
              }

              const quotedMessage = context?.quotedMessage;

              if (!quotedMessage?.audioMessage) {
                await sendText(
                  "⚠️ Reply to an audio message with .setaudio"
                );
                break;
              }

              const quoted = {
                key: {
                  remoteJid: jid,
                  id: context.stanzaId,
                  participant: context.participant,
                  fromMe: false
                },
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

              fs.writeFileSync(audioPath, buffer);

              await sendText(
                "✅ RFK MD Mention Audio Updated!"
              );
              break;
            }

            case ".testmention":
              await sendAudio();
              break;

            case ".groupid":
              if (!jid.endsWith("@g.us")) {
                await sendText(
                  "⚠️ This command works in groups only."
                );
                break;
              }

              await sendText(`🆔 Group ID:\n${jid}`);
              break;

            case ".groupinfo":
              if (!jid.endsWith("@g.us")) {
                await sendText(
                  "⚠️ This command works in groups only."
                );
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
                await sendText(
                  "❌ Unable to fetch group information."
                );
              }
              break;

            case ".admins":
              if (!jid.endsWith("@g.us")) {
                await sendText(
                  "⚠️ This command works in groups only."
                );
                break;
              }

              try {
                const metadata = await socket.groupMetadata(jid);

                const admins = metadata.participants.filter(
                  item =>
                    item.admin === "admin" ||
                    item.admin === "superadmin"
                );

                if (admins.length === 0) {
                  await sendText(
                    "⚠️ No group admins found."
                  );
                  break;
                }

                await socket.sendMessage(jid, {
                  text:
                    "👑 GROUP ADMINS\n\n" +
                    admins
                      .map(item => `@${item.id.split("@")[0]}`)
                      .join("\n"),
                  mentions: admins.map(item => item.id)
                });
              } catch (error) {
                await sendText(
                  "❌ Unable to fetch group admins."
                );
              }
              break;

            case ".tagall":
              try {
                await handleTagAll(socket, jid, msg);
              } catch (error) {
                await sendText(
                  "❌ Unable to process .tagall."
                );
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
              const result =
                Math.floor(Math.random() * 6) + 1;

              await sendText(
                `🎲 DICE ROLL\n\nResult: ${result}\n🐉 RFK MD`
              );
              break;
            }

            case ".flip": {
              const result =
                Math.random() < 0.5
                  ? "HEADS 🪙"
                  : "TAILS 🪙";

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
                await sendText(
                  "⛔ Owner only command."
                );
                break;
              }

              await sendText(
                "⚙️ RFK MD SETTINGS\n\n" +
                "🐉 Bot: RFK MD\n" +
                "💜 Brand: CYBER GHOST MD\n" +
                "🔊 Mention Audio: Available\n" +
                "📱 Platform: WhatsApp\n" +
                `🔒 Session Mode: ${session.mode.toUpperCase()}`
              );
              break;

            case ".setprefix": {
              if (!msg.key.fromMe) {
                await sendText(
                  "⛔ Owner only command."
                );
                break;
              }

              const newPrefix = args[0];

              if (
                !newPrefix ||
                newPrefix.length > 3 ||
                /\s/.test(newPrefix)
              ) {
                await sendText(
                  "⚠️ Usage: .setprefix !"
                );
                break;
              }

              userPrefixes.set(sessionId, newPrefix);

              await sendText(
                `✅ Prefix updated successfully!\n\n` +
                `New prefix: ${newPrefix}\n` +
                `Example: ${newPrefix}ping`
              );
              break;
            }

            case ".setmode": {
              if (!msg.key.fromMe) {
                await sendText(
                  "⛔ Owner only command."
                );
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

          // Automatically send mention audio when the bot is mentioned.
          if (
            jid.endsWith("@g.us") &&
            !msg.key.fromMe &&
            command === ""
          ) {
            const mentions =
              message.extendedTextMessage?.contextInfo?.mentionedJid || [];

            const ownJid = socket.user?.id
              ?.split(":")[0];

            const mentionedBot = mentions.some(
              id =>
                id.split("@")[0].split(":")[0] === ownJid
            );

            if (mentionedBot) {
              await sendAudio();
            }
          }
        } catch (error) {
          console.error(
            "WhatsApp message error:",
            error.message
          );
        }
      }
    });

    socket.ev.on("connection.update", async update => {
      if (session.closed || session.socket !== socket) {
        return;
      }

      const {
        connection,
        qr,
        lastDisconnect
      } = update;

      if (connection === "open") {
        session.retries = 0;

        console.log(
          `WhatsApp connected: ${sessionId}`
        );

        if (typeof onStatus === "function") {
          try {
            await onStatus("connected");
          } catch (error) {
            console.error(
              "Status notification failed:",
              error.message
            );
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

          if (!session.pairingResolved) {
            session.rejectPairing?.(
              new Error("WhatsApp logged out.")
            );
          }

          return;
        }

        if (session.retries >= 5) {
          cleanup();

          if (!session.pairingResolved) {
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

        clearTimeout(session.reconnectTimer);

        session.reconnectTimer = setTimeout(() => {
          if (!session.closed && session.socket === socket) {
            connect();
          }
        }, delay);
      }

      if (
        !session.pairingRequested &&
        qr &&
        !state.creds.registered
      ) {
        session.pairingRequested = true;

        try {
          const code =
            await socket.requestPairingCode(number);

          if (
            !session.closed &&
            !session.pairingResolved
          ) {
            session.pairingResolved = true;

            clearTimeout(session.timeout);

            session.resolvePairing(code);
          }
        } catch (error) {
          cleanup();

          if (!session.pairingResolved) {
            session.pairingResolved = true;
            session.rejectPairing(error);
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
        cleanup();
        session.pairingResolved = true;

        reject(
          new Error("Pairing code request timed out.")
        );
      }
    }, 60000);
  });

  connect();

  return pairingPromise;
}
