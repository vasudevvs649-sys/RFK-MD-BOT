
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

export async function startWhatsApp(userId, phoneNumber) {
  const sessionId = String(userId);
  const number = String(phoneNumber).replace(/\D/g, "");

  if (number.length < 10 || number.length > 15) {
    throw new Error("Invalid phone number format.");
  }

  if (sessions.has(sessionId)) {
    throw new Error(
      "A pairing session is already running. Wait before retrying."
    );
  }

  const sessionDir = path.join("sessions", sessionId);
  fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } =
    await useMultiFileAuthState(sessionDir);

  if (state.creds.registered) {
    return "ALREADY_CONNECTED";
  }

  const socket = makeWASocket({
    auth: state,
    logger: P({ level: "silent" }),
    printQRInTerminal: false
  });

  sessions.set(sessionId, socket);
  socket.ev.on("creds.update", saveCreds);

  return new Promise((resolve, reject) => {
    let requested = false;
    let settled = false;

    const timeout = setTimeout(() => {
  if (!settled) {
    settled = true;
    sessions.delete(sessionId);
    socket.end(
      new Error("Pairing request timed out.")
    );
    reject(new Error("Pairing request timed out."));
  }
}, 30000);

    socket.ev.on("connection.update", async (update) => {
      const { connection, qr, lastDisconnect } = update;

      if (connection === "open") {
        console.log(`WhatsApp connected: ${sessionId}`);
      }

      if (connection === "close") {
        sessions.delete(sessionId);

        const statusCode =
          lastDisconnect?.error?.output?.statusCode;

        console.log(
          `WhatsApp connection closed: ${sessionId}, status: ${statusCode}`
        );

        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(
            lastDisconnect?.error ||
            new Error("WhatsApp connection closed.")
          );
        }

        if (statusCode === DisconnectReason.loggedOut) {
          console.log("WhatsApp session logged out.");
        }
      }

      if (!requested && qr) {
        requested = true;

        try {
          const code = await socket.requestPairingCode(number);

          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            resolve(code);
          }
        } catch (error) {
          sessions.delete(sessionId);

          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            reject(error);
          }
        }
      }
    });
  });
}
