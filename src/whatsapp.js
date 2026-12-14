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

const {
  useMultiFileAuthState,
  DisconnectReason
} = Baileys;

if (typeof makeWASocket !== "function") {
  throw new Error("Baileys socket export is invalid.");
}

const sessions = new Map();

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
    pairingRequested: false,
    pairingResolved: false,
    resolvePairing: null,
    rejectPairing: null,
    timeout: null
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
      if (!msg.message || msg.key.remoteJid === "status@broadcast") {
        continue;
      }

      const jid = msg.key.remoteJid;
      const message = msg.message;

      const text =
        message.conversation ||
        message.extendedTextMessage?.text ||
        message.imageMessage?.caption ||
        message.videoMessage?.caption ||
        "";

      const command = text.trim().toLowerCase();

      const context =
        message.extendedTextMessage?.contextInfo;

      const ownJid = socket.user?.id?.split(":")[0] + "@s.whatsapp.net";

      const audioPath = path.join(sessionDir, "mention-audio");

      const sendAudio = async () => {
        if (!fs.existsSync(audioPath)) {
          await socket.sendMessage(jid, {
            text: "⚠️ Mention audio is not set. Reply to an audio with .setaudio"
          });
          return;
        }

        await socket.sendMessage(jid, {
          audio: fs.readFileSync(audioPath),
          mimetype: "audio/mpeg",
          ptt: false
        });
      };

      if (command === ".ping") {
        await socket.sendMessage(jid, {
          text: "🔥 RFK MD is Online!\n✅ WhatsApp Bot Working!"
        });
        continue;
      }

      if (command === ".alive") {
        await socket.sendMessage(jid, {
          text: "🐉 RFK MD ALIVE!\n⚡ WhatsApp Connected Successfully!"
        });
        continue;
      }

      if (command === ".menu") {
        await socket.sendMessage(jid, {
          text:
            "🐉 RFK MD WHATSAPP MENU\n\n" +
            ".ping - Bot Status\n" +
            ".alive - Alive Status\n" +
            ".menu - Command Menu\n" +
            ".owner - Owner Info\n" +
            ".setaudio - Set Mention Audio\n" +
            ".setmention - Set Mention Audio\n" +
            ".testmention - Test Mention Audio"
        });
        continue;
      }

      if (command === ".owner") {
        await socket.sendMessage(jid, {
          text: "👑 Owner: Cyber Ghost MD\n🐉 Bot: RFK MD"
        });
        continue;
      }

      if (command === ".setaudio" || command === ".setmention") {
        if (!msg.key.fromMe) {
          await socket.sendMessage(jid, {
            text: "⛔ Only the linked WhatsApp account can set mention audio."
          });
          continue;
        }

        const quotedMessage = context?.quotedMessage;

        if (!quotedMessage?.audioMessage) {
          await socket.sendMessage(jid, {
            text: "⚠️ Reply to an audio message with .setaudio"
          });
          continue;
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

        await socket.sendMessage(jid, {
          text: "✅ RFK MD Mention Audio Updated!"
        });
        continue;
      }

      if (command === ".testmention") {
        await sendAudio();
        continue;
      }

      if (jid.endsWith("@g.us") && !msg.key.fromMe) {
        const mentions =
          message.extendedTextMessage?.contextInfo?.mentionedJid || [];

        const mentionedBot = mentions.some(
          id => id.split(":")[0] === ownJid.split(":")[0]
        );

        if (mentionedBot) {
          await sendAudio();
        }
      }
    } catch (error) {
      console.error("WhatsApp message error:", error.message);
    }
  }
});

    socket.ev.on("connection.update", async (update) => {
      if (session.closed || session.socket !== socket) return;

      const { connection, qr, lastDisconnect } = update;

      if (connection === "open") {
        session.retries = 0;
        console.log(`WhatsApp connected: ${sessionId}`);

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

        setTimeout(() => {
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
          const code = await socket.requestPairingCode(number);

          if (!session.closed && !session.pairingResolved) {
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
        reject(new Error("Pairing code request timed out."));
      }
    }, 60000);
  });

  connect();

  return pairingPromise;
}
