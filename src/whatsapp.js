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
    socket.ev.on("messages.upsert", async ({ messages }) => {
  for (const msg of messages) {
    if (!msg.message || msg.key.remoteJid === "status@broadcast") {
      continue;
    }

    const jid = msg.key.remoteJid;

    const text =
      msg.message.conversation ||
      msg.message.extendedTextMessage?.text ||
      "";

    const command = text.trim().toLowerCase();

    if (command === ".ping") {
      await socket.sendMessage(jid, {
        text: "🔥 RFK MD is Online!\n✅ WhatsApp Bot Working!"
      });
    }

    if (command === ".menu") {
      await socket.sendMessage(jid, {
        text:
          "🐉 RFK MD WHATSAPP MENU\n\n" +
          ".ping - Bot Status\n" +
          ".menu - Command Menu"
      });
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
