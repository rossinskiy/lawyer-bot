const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('close-ticket')
    .setDescription('Закрывает текущий тикет-канал (использовать внутри канала заявки)'),

  async execute(interaction) {
    if (!interaction.channel.name.startsWith('заявка-')) {
      await interaction.reply({ content: 'Эту команду можно использовать только внутри канала заявки.', ephemeral: true });
      return;
    }

    await interaction.reply('🔒 Заявка будет закрыта через 5 секунд...');
    setTimeout(() => {
      interaction.channel.delete().catch(() => {});
    }, 5000);
  },
};
