import { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } from 'discord.js';
import {
  getDividerConfig,
  saveDividerConfig,
  updateDividerConfig,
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
    .setDescription('Configure automatic message dividers for a channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Set the divider channel and image URL')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Channel where dividers should be sent')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName('url')
            .setDescription('Direct https:// image URL for the divider')
            .setRequired(true),
        )
        .addBooleanOption((opt) =>
          opt
            .setName('sticky')
            .setDescription('Keep only one divider at the bottom (deletes previous)')
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName('disable').setDescription('Disable auto-dividers in this server'),
    )
    .addSubcommand((sub) =>
      sub.setName('status').setDescription('View the current auto-divider config'),
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'set') {
      const channel = interaction.options.getChannel('channel', true);
      const url = interaction.options.getString('url', true).trim();
      const sticky = interaction.options.getBoolean('sticky') ?? false;

      if (!isValidHttpUrl(url)) {
        return interaction.reply({
          content: 'Please provide a valid `http://` or `https://` direct image URL.',
          flags: MessageFlags.Ephemeral,
        });
      }

      await saveDividerConfig(interaction.client, interaction.guildId, {
        enabled: true,
        channelId: channel.id,
        url,
        sticky,
        lastMessageId: null,
      });

      return interaction.reply({
        content: `Divider enabled in <#${channel.id}> (${sticky ? 'sticky mode' : 'every message'}).`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'disable') {
      await updateDividerConfig(interaction.client, interaction.guildId, {
        enabled: false,
        lastMessageId: null,
      });
      return interaction.reply({ content: 'Auto-dividers disabled.', flags: MessageFlags.Ephemeral });
    }

    const cfg = await getDividerConfig(interaction.client, interaction.guildId);
    if (!cfg.enabled || !cfg.channelId || !cfg.url) {
      return interaction.reply({
        content: 'Auto-dividers are currently disabled.',
        flags: MessageFlags.Ephemeral,
      });
    }

    return interaction.reply({
      content: `Channel: <#${cfg.channelId}>\nMode: ${cfg.sticky ? 'Sticky' : 'Every message'}\nURL: ${cfg.url}`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
