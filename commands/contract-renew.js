const { SlashCommandBuilder } = require('discord.js');
const { renewContractByClient, syncContractsMessage, getAllClients, formatDate } = require('../utils/contracts');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('contract-renew')
    .setDescription('Продлить договор с клиентом ещё на 7 дней от сегодняшней даты')
    .addStringOption((opt) =>
      opt
        .setName('клиент')
        .setDescription('Клиент, с которым уже был договор')
        .setRequired(true)
        .setAutocomplete(true)
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused().toLowerCase();
    const clients = getAllClients(interaction.guild.id);
    const filtered = clients.filter((c) => c.toLowerCase().includes(focused)).slice(0, 25);
    await interaction.respond(filtered.map((c) => ({ name: c, value: c })));
  },

  async execute(interaction) {
    const client = interaction.options.getString('клиент');
    await interaction.deferReply({ ephemeral: true });

    const renewed = renewContractByClient(interaction.guild.id, client);
    if (!renewed) {
      await interaction.editReply({
        content: `❗ Договора с клиентом «${client}» не найдено. Выбери клиента из подсказки при вводе команды.`,
      });
      return;
    }

    await syncContractsMessage(interaction.guild);
    await interaction.editReply({
      content:
        `✅ Договор с **${client}** продлён.\n` +
        `Новый срок: ${formatDate(renewed.startIso)} — ${formatDate(renewed.endIso)} (7 дней).\n` +
        'Таблица в канале «мои-договоры» обновлена.',
    });
  },
};
