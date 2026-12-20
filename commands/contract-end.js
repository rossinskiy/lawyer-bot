const { SlashCommandBuilder } = require('discord.js');
const { endContractsByClient, syncContractsMessage, getActiveClients } = require('../utils/contracts');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('contract-end')
    .setDescription('Досрочно завершить активный договор с клиентом')
    .addStringOption((opt) =>
      opt
        .setName('клиент')
        .setDescription('Клиент из списка активных договоров')
        .setRequired(true)
        .setAutocomplete(true)
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused().toLowerCase();
    const clients = getActiveClients(interaction.guild.id);
    const filtered = clients.filter((c) => c.toLowerCase().includes(focused)).slice(0, 25);
    await interaction.respond(filtered.map((c) => ({ name: c, value: c })));
  },

  async execute(interaction) {
    const client = interaction.options.getString('клиент');
    await interaction.deferReply({ ephemeral: true });

    const ended = endContractsByClient(interaction.guild.id, client);
    if (ended.length === 0) {
      await interaction.editReply({
        content: `❗ Активного договора с клиентом «${client}» не найдено. Выбери клиента из подсказки при вводе команды.`,
      });
      return;
    }

    await syncContractsMessage(interaction.guild);
    await interaction.editReply({
      content: `✅ Договор с **${client}** расторгнут досрочно. Таблица в канале «мои-договоры» обновлена.`,
    });
  },
};
