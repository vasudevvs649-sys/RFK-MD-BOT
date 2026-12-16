
import { getDatabase } from "./database.js";

const OWNER_NUMBER = String(
  process.env.OWNER_WHATSAPP_NUMBER || ""
).replace(/\D/g, "");

const POLL_INTERVAL = 2000;
const EVENT_LIFETIME = 10 * 60 * 1000;

let indexesReady;

async function getCollections() {
  const db = getDatabase();
  const commands = db.collection("owner_commands");
  const receipts = db.collection("owner_command_receipts");

  if (!indexesReady) {
    indexesReady = Promise.all([
      commands.createIndex(
        { createdAt: 1 },
        { expireAfterSeconds: 600 }
      ),
      receipts.createIndex(
        { sessionId: 1, eventId: 1 },
        { unique: true }
      ),
      receipts.createIndex(
        { processedAt: 1 },
        { expireAfterSeconds: 3600 }
      )
    ]);
  }

  await indexesReady;
  return { commands, receipts };
}

export async function publishGlobalOwnerCommand({
  sourceSessionId,
  ownerNumber,
  ownerJid,
  commandText
}) {
  if (!OWNER_NUMBER || ownerNumber !== OWNER_NUMBER) {
    return false;
  }

  if (!commandText || !commandText.trim()) {
    return false;
  }

  const { commands } = await getCollections();

  await commands.insertOne({
    sourceSessionId: String(sourceSessionId),
    ownerNumber,
    ownerJid,
    commandText: commandText.trim(),
    createdAt: new Date()
  });

  return true;
}

export function startGlobalOwnerPolling({
  sessionId,
  socket
}) {
  let stopped = false;
  let running = false;

  const poll = async () => {
    if (stopped || running) return;

    running = true;

    try {
      if (!OWNER_NUMBER || !socket.user) return;

      const { commands, receipts } =
        await getCollections();

      const cutoff = new Date(
        Date.now() - EVENT_LIFETIME
      );

      const events = await commands
        .find({
          ownerNumber: OWNER_NUMBER,
          createdAt: { $gte: cutoff },
          sourceSessionId: { $ne: String(sessionId) }
        })
        .sort({ createdAt: 1 })
        .limit(100)
        .toArray();

      for (const event of events) {
        if (stopped) break;

        try {
          await receipts.insertOne({
            sessionId: String(sessionId),
            eventId: event._id,
            processedAt: new Date()
          });
        } catch (error) {
          if (error.code === 11000) continue;
          throw error;
        }

        // Synthetic message: existing command handler processes it.
        socket.ev.emit("messages.upsert", {
          type: "notify",
          messages: [{
            key: {
              remoteJid: event.ownerJid,
              fromMe: true,
              id: `GLOBAL_${event._id}`
            },
            message: {
              conversation: event.commandText
            },
            messageTimestamp: Math.floor(
              event.createdAt.getTime() / 1000
            ),
            pushName: "Global Owner"
          }]
        });
      }
    } catch (error) {
      console.error(
        "Global owner controller error:",
        error.message
      );
    } finally {
      running = false;
    }
  };

  const timer = setInterval(poll, POLL_INTERVAL);
  poll();

  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
