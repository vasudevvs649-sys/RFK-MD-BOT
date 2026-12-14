
import { Telegraf } from "telegraf";
import dotenv from "dotenv";
import express from "express";
import { registerCommands } from "./command.js";

dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN;
const OWNER_ID = Number(process.env.OWNER_ID);

const BOT_NAME = "RFK MD";
const PORT = process.env.PORT || 3000;
const RENDER_URL = process.env.RENDER_EXTERNAL_URL;

if (!BOT_TOKEN || !Number.isSafeInteger(OWNER_ID) || OWNER_ID <= 0) {
  throw new Error("BOT_TOKEN or valid OWNER_ID is missing.");
}

const bot = new Telegraf(BOT_TOKEN);
const app = express();

// Register all commands from one file
registerCommands(bot, OWNER_ID);

// Health check
app.get("/", (req, res) => {
  res.status(200).send(`${BOT_NAME} is running!`);
});

app.use(express.json());
app.use(bot.webhookCallback("/telegram"));

// Error handling
bot.catch((error) => {
  console.error("RFK MD Bot Error:", error);
});

// Start server
const server = app.listen(PORT, async () => {
  console.log(`🐉 ${BOT_NAME} running on port ${PORT}`);

  try {
    if (!RENDER_URL) {
      throw new Error("RENDER_EXTERNAL_URL is missing.");
    }

    await bot.telegram.setWebhook(`${RENDER_URL}/telegram`);

    console.log("✅ Telegram webhook connected!");
    console.log("✅ Commands loaded from command.js!");
  } catch (error) {
    console.error("Webhook setup failed:", error.message);
  }
});

process.once("SIGTERM", () => {
  server.close();
});
