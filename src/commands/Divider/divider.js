import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} from 'discord.js';
import {
  getDividerState,
  saveDividerPreset,
  deleteDividerPreset,
  setChannelDivider,
  disableChannelDivider,
} from '../../services/dividerConfig.js';

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export default {
  data: new SlashCommandBuilder()
    .setName('divider')
    .setDescription('Configure automatic message dividers, presets, and bot sends')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('save')
        .setDescription('Save a divider URL as a reusable preset')
        .addStringOption((opt) =>
          opt.setName('name').setDescription('Short preset name (e.g. gothic-bow)').setRequired(true),
        )
        .addStringOption((opt) =>
          opt.setName('url').setDescription('Direct http:// or https:// image URL').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Set the divider channel using a saved preset or URL')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Channel where dividers should be sent')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt.setName('preset').setDescription('Saved preset name (from /divider list)').setRequired(false),
        )
        .addStringOption((opt) =>
          opt.setName('url').setDescription('Direct http:// or https:// image URL').setRequired(false),
        )
        .addBooleanOption((opt) =>
          opt
            .setName('sticky')
            .setDescription('Keep only one divider at the bottom (deletes previous)')
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('disable')
        .setDescription('Disable auto-dividers for a specific channel')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Channel to disable')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('View all saved divider presets and configured channels'),
    )
    .addSubcommand((sub) =>
      sub.setName('status').setDescription('View the current auto-divider config'),
    )
    .addSubcommand((sub) =>
      sub
        .setName('send')
        .setDescription('Send a saved divider preset or custom message as the bot')
        .addStringOption((opt) =>
          opt.setName('preset').setDescription('Saved preset name to send').setRequired(false),
        )
        .addStringOption((opt) =>
          opt.setName('text').setDescription('Optional custom text or URL to send').setRequired(false),
        )
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Channel to send into (defaults to current)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('delete')
        .setDescription('Delete a saved divider preset')
        .addStringOption((opt) =>
          opt.setName('name').setDescription('Preset name to delete').setRequired(true),
        ),
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const { client, guildId } = interaction;

    if (sub === 'save') {
      const name = interaction.options.getString('name', true).trim().toLowerCase();
      const url = interaction.options.getString('url', true).trim();

      if (!isValidHttpUrl(url)) {
        return interaction.reply({
          content: 'Please provide a valid `http://` or `https://` direct image URL.',
          flags: MessageFlags.Ephemeral,
        });
      }

      await saveDividerPreset(client, guildId, name, url);
      return interaction.reply({
        content: `Saved preset **\`${name}\`**. Use it with \`/divider set\` or \`/divider send\`.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'set') {
      const channel = interaction.options.getChannel('channel', true);
      const presetName = interaction.options.getString('preset')?.trim().toLowerCase() || null;
      const rawUrl = interaction.options.getString('url')?.trim() || null;
      const sticky = interaction.options.getBoolean('sticky') ?? false;

      const state = await getDividerState(client, guildId);
      let finalUrl = rawUrl;

      if (presetName) {
        if (!state.presets[presetName]) {
          return interaction.reply({
            content: `Preset **\`${presetName}\`** not found. Run \`/divider list\` to see saved presets.`,
            flags: MessageFlags.Ephemeral,
          });
        }
        finalUrl = state.presets[presetName];
      }

      if (!finalUrl || !isValidHttpUrl(finalUrl)) {
        return interaction.reply({
          content: 'Provide either a saved `preset` name or a valid `http://` / `https://` `url`.',
          flags: MessageFlags.Ephemeral,
        });
      }

      await setChannelDivider(client, guildId, channel.id, {
        preset: presetName,
        url: finalUrl,
        sticky,
        lastMessageId: null,
      });

      return interaction.reply({
        content: `Divider enabled in <#${channel.id}> (${sticky ? 'sticky mode' : 'every message'}) using ${presetName ? `preset **\`${presetName}\`**` : finalUrl}.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'disable') {
      const channel = interaction.options.getChannel('channel', true);
      const { found } = await disableChannelDivider(client, guildId, channel.id);

      if (!found) {
        return interaction.reply({
          content: `No divider config found for <#${channel.id}>.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        content: `Auto-dividers disabled for <#${channel.id}>. Other channels were not changed.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'list') {
      const state = await getDividerState(client, guildId);
      const presetEntries = Object.entries(state.presets);
      const channelEntries = Object.entries(state.channels);

      const presetLines = presetEntries.length
        ? presetEntries.map(([name, url]) => `• **\`${name}\`** — ${url}`).join('\n')
        : '_No saved presets yet. Use `/divider save` to add one._';

      const channelLines = channelEntries.length
        ? channelEntries
            .map(([chId, cfg]) => {
              const status = cfg.enabled ? '🟢 ON' : '🔴 OFF';
              const mode = cfg.sticky ? 'Sticky' : 'Every message';
              const source = cfg.preset ? `preset \`${cfg.preset}\`` : cfg.url;
              return `• <#${chId}> — ${status} | ${mode} | ${source}`;
            })
            .join('\n')
        : '_No channels configured yet._';

      return interaction.reply({
        content: `**Saved Divider Presets**\n${presetLines}\n\n**Configured Channels**\n${channelLines}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'send') {
      const presetName = interaction.options.getString('preset')?.trim().toLowerCase() || null;
      const text = interaction.options.getString('text')?.trim() || null;
      const targetChannel = interaction.options.getChannel('channel') || interaction.channel;

      let content = text;
      if (presetName) {
        const state = await getDividerState(client, guildId);
        if (!state.presets[presetName]) {
          return interaction.reply({
            content: `Preset **\`${presetName}\`** not found. Run \`/divider list\` to check saved names.`,
            flags: MessageFlags.Ephemeral,
          });
        }
        content = text ? `${text}\n${state.presets[presetName]}` : state.presets[presetName];
      }

      if (!content) {
        return interaction.reply({
          content: 'Provide a `preset`, `text`, or both.',
          flags: MessageFlags.Ephemeral,
        });
      }

      await targetChannel.send(content);
      return interaction.reply({
        content: `Sent to <#${targetChannel.id}>.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'delete') {
      const name = interaction.options.getString('name', true).trim().toLowerCase();
      const { deleted } = await deleteDividerPreset(client, guildId, name);

      return interaction.reply({
        content: deleted
          ? `Deleted preset **\`${name}\`**.`
          : `Preset **\`${name}\`** does not exist.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // status
    const state = await getDividerState(client, guildId);
    const currentChannelCfg = state.channels[interaction.channelId];

    if (currentChannelCfg?.enabled && currentChannelCfg.url) {
      return interaction.reply({
        content: `Channel: <#${interaction.channelId}>\nMode: ${currentChannelCfg.sticky ? 'Sticky' : 'Every message'}\nSource: ${currentChannelCfg.preset ? `preset \`${currentChannelCfg.preset}\`` : currentChannelCfg.url}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const activeChannels = Object.entries(state.channels).filter(([, cfg]) => cfg.enabled);
    if (activeChannels.length === 0) {
      return interaction.reply({
        content: 'Auto-dividers are currently disabled.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const summary = activeChannels
      .map(([chId, cfg]) => `• <#${chId}> (${cfg.sticky ? 'Sticky' : 'Every message'})`)
      .join('\n');

    return interaction.reply({
      content: `No active divider in <#${interaction.channelId}>, but enabled in:\n${summary}`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
