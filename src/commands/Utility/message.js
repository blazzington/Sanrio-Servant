import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} from 'discord.js';
import { getDividerState } from '../../services/dividerConfig.js';

export default {
  data: new SlashCommandBuilder()
    .setName('message')
    .setDescription('Make the bot send a message or a saved divider')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((opt) =>
      opt
        .setName('text')
        .setDescription('Text or URL to send as the bot')
        .setRequired(false),
    )
    .addStringOption((opt) =>
      opt
        .setName('divider')
        .setDescription('Optional saved divider preset name (from /divider list)')
        .setRequired(false),
    )
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('Channel to send into (defaults to current channel)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false),
    ),

  async execute(interaction) {
    const text = interaction.options.getString('text')?.trim() || null;
    const presetName = interaction.options.getString('divider')?.trim().toLowerCase() || null;
    const targetChannel = interaction.options.getChannel('channel') || interaction.channel;

    let content = text;

    if (presetName) {
      const state = await getDividerState(interaction.client, interaction.guildId);
      if (!state.presets?.[presetName]) {
        return interaction.reply({
          content: `Divider preset **\`${presetName}\`** not found. Check \`/divider list\`.`,
          flags: MessageFlags.Ephemeral,
        });
      }
      content = text ? `${text}\n${state.presets[presetName]}` : state.presets[presetName];
    }

    if (!content) {
      return interaction.reply({
        content: 'Provide `text`, a saved `divider` name, or both.',
        flags: MessageFlags.Ephemeral,
      });
    }

    await targetChannel.send(content);
    return interaction.reply({
      content: `Sent to <#${targetChannel.id}>.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
