
import { Telegraf } from "telegraf";
import dotenv from "dotenv";
import express from "express";
import { registerCommands } from "./command.js";
import {
  connectDatabase,
  closeDatabase
} from "./database.js";
import { restoreWhatsAppSessions } from "./whatsapp.js";

dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN;
const OWNER_ID = Number(process.env.OWNER_ID);
const MONGODB_URI = process.env.MONGODB_URI;

const BOT_NAME = "RFK MD";
const PORT = process.env.PORT || 3000;
const RENDER_URL = process.env.RENDER_EXTERNAL_URL;

if (!BOT_TOKEN || !Number.isSafeInteger(OWNER_ID) || OWNER_ID <= 0) {
  throw new Error("BOT_TOKEN or valid OWNER_ID is missing.");
}

const bot = new Telegraf(BOT_TOKEN);
const app = express();

registerCommands(bot, OWNER_ID);

app.get("/", (req, res) => {
  res.status(200).send(`${BOT_NAME} is running!`);
});

app.use(express.json());
app.use(bot.webhookCallback("/telegram"));

bot.catch((error) => {
  console.error("RFK MD Bot Error:", error);
});

let server;

async function start() {
  await connectDatabase(MONGODB_URI);

  console.log("✅ MongoDB connected.");

  try {
    await restoreWhatsAppSessions();
  } catch (error) {
    console.error(
      "❌ WhatsApp session recovery failed:",
      error.message
    );
  }

  server = app.listen(PORT, async () => {
    console.log(`${BOT_NAME} running on port ${PORT}`);

    try {
      if (!RENDER_URL) {
        throw new Error("RENDER_EXTERNAL_URL is missing.");
      }

      await bot.telegram.setWebhook(`${RENDER_URL}/telegram`);

      console.log("Telegram webhook connected!");
    } catch (error) {
      console.error("Webhook setup failed:", error.message);
    }
  });
}

start().catch(async (error) => {
  console.error("Startup failed!");
  console.error("Error name:", error.name);
  console.error("Error code:", error.code);
  console.error("Error message:", error.message);
  console.error("Error cause:", error.cause);
  console.error("Error stack:", error.stack);

  await closeDatabase().catch(() => {});
  process.exit(1);
});

process.once("SIGTERM", async () => {
  if (server) server.close();
  await closeDatabase().catch(() => {});
});
