import { logger } from '../utils/logger.js';

const DIVIDER_CONFIG_KEY_PREFIX = 'dividerConfig:';

const DEFAULT_DIVIDER_CONFIG = {
  enabled: false,
  channelId: null,
  url: null,
  sticky: false,
  lastMessageId: null,
};

const DEFAULT_DIVIDER_STATE = {
  presets: {},
  channels: {},
};

function normalizeDividerConfig(state) {
  return {
    ...DEFAULT_DIVIDER_CONFIG,
    ...(state || {}),
  };
}

function normalizeDividerState(raw) {
  // Migrate legacy single-channel config if present
  if (raw && !raw.channels && !raw.presets) {
    const state = { presets: {}, channels: {} };
    if (raw.channelId && raw.url) {
      state.presets.default = raw.url;
      state.channels[raw.channelId] = {
        enabled: Boolean(raw.enabled),
        preset: 'default',
        url: raw.url,
        sticky: Boolean(raw.sticky),
        lastMessageId: raw.lastMessageId || null,
      };
    }
    return state;
  }

  return {
    presets: raw?.presets && typeof raw.presets === 'object' ? { ...raw.presets } : {},
    channels: raw?.channels && typeof raw.channels === 'object' ? { ...raw.channels } : {},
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

export async function getDividerState(client, guildId) {
  try {
    const raw = await client.db.get(getStorageKey(guildId));
    return normalizeDividerState(raw);
  } catch (error) {
    logger.error('Failed to load divider state:', { guildId, error });
    return normalizeDividerState();
  }
}

export async function saveDividerState(client, guildId, state) {
  const normalized = normalizeDividerState(state);
  await client.db.set(getStorageKey(guildId), normalized);
  return normalized;
}

export async function saveDividerPreset(client, guildId, name, url) {
  const state = await getDividerState(client, guildId);
  const key = name.trim().toLowerCase();
  state.presets[key] = url;
  return saveDividerState(client, guildId, state);
}

export async function deleteDividerPreset(client, guildId, name) {
  const state = await getDividerState(client, guildId);
  const key = name.trim().toLowerCase();
  if (!state.presets[key]) return { deleted: false, state };
  delete state.presets[key];
  await saveDividerState(client, guildId, state);
  return { deleted: true, state };
}

export async function setChannelDivider(client, guildId, channelId, config) {
  const state = await getDividerState(client, guildId);
  state.channels[channelId] = {
    enabled: true,
    preset: config.preset || null,
    url: config.url,
    sticky: Boolean(config.sticky),
    lastMessageId: config.lastMessageId ?? null,
  };
  return saveDividerState(client, guildId, state);
}

export async function disableChannelDivider(client, guildId, channelId) {
  const state = await getDividerState(client, guildId);
  if (!state.channels[channelId]) return { found: false, state };
  state.channels[channelId] = {
    ...state.channels[channelId],
    enabled: false,
    lastMessageId: null,
  };
  await saveDividerState(client, guildId, state);
  return { found: true, state };
}

export async function getChannelDivider(client, guildId, channelId) {
  const state = await getDividerState(client, guildId);
  return state.channels[channelId] || null;
}

export async function updateChannelLastMessage(client, guildId, channelId, lastMessageId) {
  const state = await getDividerState(client, guildId);
  if (!state.channels[channelId]) return;
  state.channels[channelId].lastMessageId = lastMessageId;
  await saveDividerState(client, guildId, state);
}
