
import { Telegraf } from "telegraf";
import dotenv from "dotenv";
import express from "express";
import { sendMentionAudio, setMentionAudio } from "./music.js";

dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN;
const OWNER_ID = Number(process.env.OWNER_ID);
const OWNER_NAME = "Cyber Ghost MD";
const BOT_NAME = "RFK MD";

if (!BOT_TOKEN || !Number.isSafeInteger(OWNER_ID) || OWNER_ID <= 0) {
  throw new Error("BOT_TOKEN or valid OWNER_ID is missing.");
}

const bot = new Telegraf(BOT_TOKEN);
const app = express();

const PORT = process.env.PORT || 3000;
const RENDER_URL = process.env.RENDER_EXTERNAL_URL;

const isOwner = (ctx) => ctx.from?.id === OWNER_ID;

// Health check for Render
app.get("/", (req, res) => {
  res.status(200).send("RFK MD is running!");
});

app.use(express.json());
app.use(bot.webhookCallback("/telegram"));

// Start command
bot.start(async (ctx) => {
  await ctx.reply(
    `🐉 Welcome to ${BOT_NAME}!\n\n` +
    `🔥 Owner: ${OWNER_NAME}\n` +
    `👑 Original Name: Vasudev V S\n\n` +
    `Type /menu to see commands.`
  );
});

// Menu command
bot.command("menu", async (ctx) => {
  await ctx.reply(
    `🐉 ${BOT_NAME} COMMAND MENU\n\n` +
    `/start - Start bot\n` +
    `/menu - Commands\n` +
    `/ping - Bot status\n` +
    `/owner - Owner information\n` +
    `/testmention - Test mention audio`
  );
});

// Ping command
bot.command("ping", async (ctx) => {
  await ctx.reply("🔥 RFK MD is Online!");
});

// Owner command
bot.command("owner", async (ctx) => {
  await ctx.reply(
    `👑 Owner: ${OWNER_NAME}\n` +
    `Original Name: Vasudev V S`
  );
});


// Set mention audio by replying to an audio message
async function saveMentionAudio(ctx) {
  if (!isOwner(ctx)) {
    return ctx.reply("⛔ Only the owner can set mention audio.");
  }

  const replied = ctx.message.reply_to_message;
  const fileId = replied?.audio?.file_id;

  if (!fileId) {
    return ctx.reply(
      "⚠️ Reply to an audio message with /setaudio or /setmention."
    );
  }

  setMentionAudio(fileId);

  return ctx.reply(
    "✅ RFK MD Mention Audio successfully updated!"
  );
}

bot.command("setaudio", saveMentionAudio);
bot.command("setmention", saveMentionAudio);
bot.hears(/^set mention$/i, saveMentionAudio);

// Detect owner text mentions in groups
bot.on("text", async (ctx) => {
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (isOwner(ctx)) return;

  const entities = ctx.message.entities || [];

  const mentionedOwner = entities.some((entity) => {
    return (
      entity.type === "text_mention" &&
      entity.user?.id === OWNER_ID
    );
  });

  if (!mentionedOwner) return;

  try {
    await sendMentionAudio(ctx);
  } catch (error) {
    console.error("Mention audio error:", error);
  }
});

// Error handling
bot.catch((error) => {
  console.error("RFK MD Bot Error:", error);
});

// Start webhook server
const server = app.listen(PORT, async () => {
  console.log(`🐉 ${BOT_NAME} server running on port ${PORT}`);

  try {
    if (!RENDER_URL) {
      throw new Error("RENDER_EXTERNAL_URL is missing.");
    }

    await bot.telegram.setWebhook(`${RENDER_URL}/telegram`);

    console.log("✅ RFK MD Telegram webhook connected!");
  } catch (error) {
    console.error("Webhook setup failed:", error.message);
  }
});

process.once("SIGTERM", () => {
  server.close();
});
