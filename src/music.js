
import fs from "fs";
import path from "path";

const AUDIO_PATH = path.join(
  process.cwd(),
  "assets",
  "mention.mp3"
);

export async function sendMentionAudio(ctx) {
  if (!fs.existsSync(AUDIO_PATH)) {
    return ctx.reply("⚠️ Mention audio is not uploaded yet.");
  }

  return ctx.replyWithAudio(
    { source: AUDIO_PATH },
    {
      title: "RFK MD Mention Audio",
      performer: "Cyber Ghost MD",
      caption: "🐉 RFK MD | Cyber Ghost MD"
    }
  );
}
