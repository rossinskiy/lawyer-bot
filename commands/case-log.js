const { SlashCommandBuilder } = require('discord.js');
const { addCase, syncStatsMessage } = require('../utils/stats');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('case-log')
    .setDescription('Зафиксировать исход дела/задержания для публичной статистики')
    .addStringOption((opt) =>
      opt
        .setName('результат')
        .setDescription('Чем закончилось дело')
        .setRequired(true)
        .addChoices(
          { name: '✅ Выиграно (задефал/добился нужного результата)', value: 'win' },
          { name: '❌ Проиграно (не получилось)', value: 'loss' }
        )
    )
    .addStringOption((opt) =>
      opt.setName('заметка').setDescription('Необязательная заметка (например, номер дела)').setRequired(false)
    ),

  async execute(interaction) {
    const result = interaction.options.getString('результат');
    const note = interaction.options.getString('заметка');

    await interaction.deferReply({ ephemeral: true });

    addCase(interaction.guild.id, result, note);
    await syncStatsMessage(interaction.guild);

    await interaction.editReply({
      content:
        result === 'win'
          ? '✅ Записано как победа. Статистика в канале «статистика» обновлена.'
          : '❌ Записано как поражение. Статистика в канале «статистика» обновлена.',
    });
  },
};
