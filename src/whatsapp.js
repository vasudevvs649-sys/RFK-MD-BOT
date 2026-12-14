
import * as Baileys from "@whiskeysockets/baileys";

const makeWASocket =
  Baileys.default?.default ??
  Baileys.default ??
  Baileys.makeWASocket;

if (typeof makeWASocket !== "function") {
  throw new Error(
    "Baileys socket export is not a function."
  );
}

const {
  useMultiFileAuthState,
  DisconnectReason
} = Baileys;

import P from "pino";
import fs from "fs";
import path from "path";

const sessions = new Map();

export async function startWhatsApp(userId, phoneNumber) {
  const sessionId = String(userId);
  const sessionDir = path.join("sessions", sessionId);

  fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } =
    await useMultiFileAuthState(sessionDir);

  const socket = makeWASocket({
    auth: state,
    logger: P({ level: "silent" }),
    printQRInTerminal: false,
    browser: ["RFK MD", "Chrome", "1.0.0"]
  });

  sessions.set(sessionId, socket);

  socket.ev.on("creds.update", saveCreds);

  socket.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === "open") {
      console.log(`WhatsApp connected for ${sessionId}`);
    }

    if (connection === "close") {
      sessions.delete(sessionId);

      const statusCode =
        lastDisconnect?.error?.output?.statusCode;

      if (statusCode !== DisconnectReason.loggedOut) {
        console.log(`WhatsApp disconnected: ${sessionId}`);
      }
    }
  });

  if (!state.creds.registered) {
    const code = await socket.requestPairingCode(
      phoneNumber.replace(/\D/g, "")
    );

    return code;
  }

  return "ALREADY_CONNECTED";
}
