
import { Telegraf } from "telegraf";
import dotenv from "dotenv";
import { sendMentionAudio } from "./music.js";
import express from "express";
dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN;
const OWNER_ID = Number(process.env.OWNER_ID);
const OWNER_NAME = "Cyber Ghost MD";
const BOT_NAME = "RFK MD";

if (!BOT_TOKEN || !OWNER_ID) {
  throw new Error("BOT_TOKEN or OWNER_ID is missing in .env");
}

const bot = new Telegraf(BOT_TOKEN);

const isOwner = (ctx) =>
  ctx.from?.id === OWNER_ID;

bot.start(async (ctx) => {
  await ctx.reply(
    `🐉 Welcome to ${BOT_NAME}!\n\n` +
    `🔥 Owner: ${OWNER_NAME}\n` +
    `👑 Original Name: Vasudev V S\n\n` +
    `Type /menu to see commands.`
  );
});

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

bot.command("ping", async (ctx) => {
  await ctx.reply("🔥 RFK MD is Online!");
});

bot.command("owner", async (ctx) => {
  await ctx.reply(
    `👑 Owner: ${OWNER_NAME}\n` +
    `Original Name: Vasudev V S`
  );
});

bot.command("testmention", async (ctx) => {
  if (!isOwner(ctx)) {
    return ctx.reply("⛔ Owner only command!");
  }

  await sendMentionAudio(ctx);
});

// Detect a direct Telegram text mention of the owner.
// Telegram text_mention entities contain the actual user ID.
bot.on("text", async (ctx) => {
  if (!ctx.chat || ctx.chat.type === "private") return;
  if (ctx.from?.id === OWNER_ID) return;

  const entities = ctx.message.entities || [];

  const mentionedOwner = entities.some((entity) => {
    if (entity.type === "text_mention") {
      return entity.user.id === OWNER_ID;
    }
    return false;
  });

  if (!mentionedOwner) return;

  await sendMentionAudio(ctx);

  try {
    await ctx.replyWithAudio(
      { source: AUDIO_PATH },
      {
        title: "RFK MD Mention Song",
        performer: OWNER_NAME,
        caption: `🐉 ${OWNER_NAME} | RFK MD`
      }
    );
  } catch (error) {
    console.error("Mention audio error:", error);
  }
});

bot.catch((error) => {
  console.error("RFK MD Error:", error);
});

const app = express();
const PORT = process.env.PORT || 3000;
const RENDER_URL = process.env.RENDER_EXTERNAL_URL;

app.use(express.json());

app.use(bot.webhookCallback("/telegram"));

app.listen(PORT, async () => {
  console.log(`RFK MD server running on port ${PORT}`);

  if (RENDER_URL) {
    await bot.telegram.setWebhook(`${RENDER_URL}/telegram`);
    console.log("RFK MD Webhook connected!");
  } else {
    console.error("RENDER_EXTERNAL_URL is missing!");
  }
});

console.log("🐉 RFK MD Started Successfully!");

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
