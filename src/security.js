
export function isOwner(userId, ownerId) {
  return Number(userId) === Number(ownerId);
}

export function ownerOnly(userId, ownerId) {
  if (!userId || !ownerId) return false;
  return isOwner(userId, ownerId);
}

export const SECURITY_CONFIG = {
  ownerOnlySettings: true,
  protectBotName: true,
  protectBotPhoto: true,
  protectAudioSettings: true
};
