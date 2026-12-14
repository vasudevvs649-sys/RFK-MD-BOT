
import {
  sendMentionAudio,
  setMentionAudio
} from "./music.js";

import { startWhatsApp } from "./whatsapp.js";

export function registerCommands(bot, OWNER_ID) {
  const isOwner = (ctx) =>
    Number(ctx.from?.id) === Number(OWNER_ID);

  bot.start(async (ctx) => {
    await ctx.reply(
      "🐉 Welcome to RFK MD!\n\n" +
      "🔥 Owner: Cyber Ghost MD\n" +
      "Use /menu to see commands."
    );
  });

  bot.command("menu", async (ctx) => {
    await ctx.reply(
      "🐉 RFK MD COMMAND MENU\n\n" +
      "/start - Start Bot\n" +
      "/menu - Commands\n" +
      "/ping - Bot Status\n" +
      "/owner - Owner Info\n" +
      "/pair 9190748041xx - Pair your WhatsApp\n" +
      "/testmention - Test Audio\n" +
      "/setaudio - Set Mention Audio\n" +
      "/setmention - Set Mention Audio"
    );
  });

  bot.command("ping", async (ctx) => {
    await ctx.reply("🔥 RFK MD is Online!");
  });

  bot.command("owner", async (ctx) => {
    await ctx.reply(
      "👑 Owner: Cyber Ghost MD\n🐉 Bot: RFK MD"
    );
  });

  bot.command("pair", async (ctx) => {
    if (ctx.chat.type !== "private") {
  return ctx.reply(
    "⚠️ For security, use /pair only in the bot's private chat."
  );
    }
    const args = ctx.message.text.trim().split(/\s+/);
    const phoneNumber = (args[1] || "").replace(/\D/g, "");

    if (!phoneNumber || phoneNumber.length < 10 ||
        phoneNumber.length > 15) {
      return ctx.reply(
        "⚠️ Usage: /pair 91XXXXXXXXXX\n" +
        "Use your own WhatsApp number with country code."
      );
    }

    await ctx.reply("⏳ Generating your WhatsApp pairing code...");

    try {
      const code = await startWhatsApp(
  ctx.from.id,
  phoneNumber,
  async (status) => {
    if (status === "connected") {
      await ctx.reply(
        "✅ WhatsApp Connected Successfully!\n🐉 RFK MD is ready!"
      );
    }
  }
);

      if (code === "ALREADY_CONNECTED") {
        return ctx.reply("✅ WhatsApp is already connected!");
      }

      await ctx.reply(
        "🔐 Your WhatsApp Pairing Code:\n\n" +
        `${code}\n\n` +
        "Open WhatsApp → Linked Devices → Link a Device → Link with phone number.\n" +
        "Enter this code in your own WhatsApp."
      );
    } catch (error) {
      console.error("Pairing failed:", error.message);
      await ctx.reply(
        "❌ Pairing failed. Please check the number and try again."
      );
    }
  });

  async function saveAudio(ctx) {
    if (!isOwner(ctx)) {
      return ctx.reply("⛔ Owner Only Command!");
    }

    const audio = ctx.message.reply_to_message?.audio;

    if (!audio) {
      return ctx.reply(
        "⚠️ Reply to an audio message with /setaudio."
      );
    }

    setMentionAudio(audio.file_id);
    return ctx.reply("✅ Mention Audio Updated!");
  }

  bot.command("setaudio", saveAudio);
  bot.command("setmention", saveAudio);

  bot.command("testmention", async (ctx) => {
    await sendMentionAudio(ctx);
  });

  bot.on("text", async (ctx) => {
    if (ctx.chat.type === "private") return;
    if (isOwner(ctx)) return;

    const entities = ctx.message.entities || [];

    const mentioned = entities.some((entity) =>
      entity.type === "text_mention" &&
      Number(entity.user?.id) === Number(OWNER_ID)
    );

    if (mentioned) {
      await sendMentionAudio(ctx);
    }
  });

  console.log("✅ RFK MD Commands Loaded!");
}
