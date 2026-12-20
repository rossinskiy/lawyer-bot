const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { searchLaws } = require('../utils/lawSearch');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('law')
    .setDescription('Поиск по сохранённой базе законов штата (номер статьи или ключевое слово)')
    .addStringOption((opt) =>
      opt.setName('запрос').setDescription('Например: 12.8 или "оскорбление"').setRequired(true)
    ),

  async execute(interaction) {
    const query = interaction.options.getString('запрос');
    const results = searchLaws(query, 8);

    if (results.length === 0) {
      await interaction.reply({
        content: `По запросу «${query}» ничего не найдено в базе законов.`,
        ephemeral: true,
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`🔎 Результаты по запросу: ${query}`)
      .setDescription(
        results
          .map((r) => `**${r.law}**\n${r.line}`)
          .join('\n\n')
          .slice(0, 4000)
      )
      .setFooter({ text: 'Поиск по вашей локальной базе /laws' });

    await interaction.reply({ embeds: [embed] });
  },
};
