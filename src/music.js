import fs from "fs";
import path from "path";

const AUDIO_PATH = path.join(
  process.cwd(),
  "assets",
  "Aeroplane X Udi Udi Mashup LAXMI ENIO.m4a"
);

export async function sendMentionAudio(ctx) {
  if (!fs.existsSync(AUDIO_PATH)) {
    return ctx.reply("⚠️ Mention audio file was not found.");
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
