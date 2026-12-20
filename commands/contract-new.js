const { SlashCommandBuilder } = require('discord.js');
const { addContract, syncContractsMessage, formatDate } = require('../utils/contracts');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('contract-new')
    .setDescription('Зафиксировать подписанный договор с клиентом (ровно на 7 дней)')
    .addStringOption((opt) =>
      opt.setName('клиент').setDescription('Имя и фамилия клиента').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('заметка').setDescription('Необязательная заметка (например, какой пакет/услуга)').setRequired(false)
    ),

  async execute(interaction) {
    const client = interaction.options.getString('клиент');
    const note = interaction.options.getString('заметка');

    await interaction.deferReply({ ephemeral: true });

    const contract = addContract(interaction.guild.id, { client, note });
    await syncContractsMessage(interaction.guild);

    await interaction.editReply({
      content:
        `✅ Договор с **${client}** зафиксирован.\n` +
        `Срок: ${formatDate(contract.startIso)} — ${formatDate(contract.endIso)} (7 дней).\n` +
        'Таблица в канале «мои-договоры» обновлена.',
    });
  },
};
