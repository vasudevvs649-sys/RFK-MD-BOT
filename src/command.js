
import { sendMentionAudio, setMentionAudio } from "./music.js";

export function registerCommands(bot, OWNER_ID) {
  const isOwner = (ctx) =>
    Number(ctx.from?.id) === Number(OWNER_ID);

  bot.start(async (ctx) => {
    await ctx.reply(
      "🐉 Welcome to RFK MD!\n\n" +
      "🔥 Owner: Cyber Ghost MD\n" +
      "Type /menu to see commands."
    );
  });

  bot.command("menu", async (ctx) => {
    await ctx.reply(
      "🐉 RFK MD COMMAND MENU\n\n" +
      "/start - Start Bot\n" +
      "/menu - Commands\n" +
      "/ping - Bot Status\n" +
      "/owner - Owner Info\n" +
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
      "👑 Owner: Cyber Ghost MD\n" +
      "🐉 Bot: RFK MD"
    );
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
