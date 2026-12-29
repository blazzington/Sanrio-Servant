import { logger } from '../utils/logger.js';

const DIVIDER_CONFIG_KEY_PREFIX = 'dividerConfig:';

const DEFAULT_DIVIDER_CONFIG = {
  enabled: false,
  channelId: null,
  url: null,
  sticky: false,
  lastMessageId: null,
};

function normalizeDividerConfig(state) {
  return {
    ...DEFAULT_DIVIDER_CONFIG,
    ...(state || {}),
  };
}

function getStorageKey(guildId) {
  return `${DIVIDER_CONFIG_KEY_PREFIX}${guildId}`;
}

export async function getDividerConfig(client, guildId) {
  try {
    const rawState = await client.db.get(getStorageKey(guildId));
    return normalizeDividerConfig(rawState);
  } catch (error) {
    logger.error('Failed to load divider config:', { guildId, error });
    return normalizeDividerConfig();
  }
}

export async function saveDividerConfig(client, guildId, state) {
  const normalized = normalizeDividerConfig(state);
  await client.db.set(getStorageKey(guildId), normalized);
  return normalized;
}

export async function updateDividerConfig(client, guildId, patch) {
  const current = await getDividerConfig(client, guildId);
  return saveDividerConfig(client, guildId, { ...current, ...patch });
}
