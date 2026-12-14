
let mentionAudioFileId = null;

export function setMentionAudio(fileId) {
  mentionAudioFileId = fileId;
}

export async function sendMentionAudio(ctx) {
  if (!mentionAudioFileId) {
    return ctx.reply("⚠️ Mention audio is not set yet. Use /setaudio first.");
  }

  return ctx.replyWithAudio(mentionAudioFileId, {
    title: "RFK MD Mention Audio",
    performer: "Cyber Ghost MD",
    caption: "🐉 RFK MD | Cyber Ghost MD"
  });
}
