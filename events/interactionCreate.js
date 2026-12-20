const {
  Events,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ChannelType,
  PermissionsBitField,
  EmbedBuilder,
} = require('discord.js');

// Кулдаун на кнопку "Оставить заявку" — защита от спам-кликов
const buttonCooldown = new Map();
const COOLDOWN_MS = 15_000;

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    // ---------- АВТОДОПОЛНЕНИЕ (например, список клиентов в /contract-end) ----------
    if (interaction.isAutocomplete()) {
      const command = interaction.client.commands.get(interaction.commandName);
      if (!command || !command.autocomplete) return;
      try {
        await command.autocomplete(interaction);
      } catch (err) {
        console.error(err);
      }
      return;
    }

    // ---------- SLASH-КОМАНДЫ ----------
    if (interaction.isChatInputCommand()) {
      const command = interaction.client.commands.get(interaction.commandName);
      if (!command) return;
      try {
        await command.execute(interaction);
      } catch (err) {
        console.error(err);
        const payload = { content: '❌ Произошла ошибка при выполнении команды.', ephemeral: true };
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(payload).catch(() => {});
        } else {
          await interaction.reply(payload).catch(() => {});
        }
      }
      return;
    }

    // ---------- КНОПКА "Оставить заявку" ----------
    if (interaction.isButton() && interaction.customId === 'open_ticket') {
      // Защита от спам-кликов
      const last = buttonCooldown.get(interaction.user.id) || 0;
      if (Date.now() - last < COOLDOWN_MS) {
        await interaction.reply({ content: '⏳ Не так быстро — подождите пару секунд и попробуйте снова.', ephemeral: true });
        return;
      }
      buttonCooldown.set(interaction.user.id, Date.now());

      // Запрет на вторую активную заявку одновременно
      const existing = interaction.guild.channels.cache.find(
        (c) => c.topic === `ticket-owner:${interaction.user.id}`
      );
      if (existing) {
        await interaction.reply({
          content: `❗ У вас уже есть открытая заявка: ${existing}. Дождитесь её закрытия, прежде чем открывать новую.`,
          ephemeral: true,
        });
        return;
      }

      const modal = new ModalBuilder().setCustomId('ticket_modal').setTitle('Заявка на найм адвоката');

      const nameInput = new TextInputBuilder()
        .setCustomId('client_name')
        .setLabel('Ваше имя и фамилия персонажа')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      const caseInput = new TextInputBuilder()
        .setCustomId('client_case')
        .setLabel('Кратко опишите вашу ситуацию')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true);

      const contactInput = new TextInputBuilder()
        .setCustomId('client_contact')
        .setLabel('Как с вами связаться (ник/телефон в игре)')
        .setStyle(TextInputStyle.Short)
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(nameInput),
        new ActionRowBuilder().addComponents(caseInput),
        new ActionRowBuilder().addComponents(contactInput)
      );

      await interaction.showModal(modal);
      return;
    }

    // ---------- ОБРАБОТКА МОДАЛЬНОЙ ФОРМЫ ----------
    if (interaction.isModalSubmit() && interaction.customId === 'ticket_modal') {
      await interaction.deferReply({ ephemeral: true });

      const guild = interaction.guild;

      // Повторная проверка на дубликат (на случай двух одновременных сабмитов)
      const existing = guild.channels.cache.find((c) => c.topic === `ticket-owner:${interaction.user.id}`);
      if (existing) {
        await interaction.editReply({ content: `❗ У вас уже есть открытая заявка: ${existing}.` });
        return;
      }

      const name = interaction.fields.getTextInputValue('client_name');
      const caseDesc = interaction.fields.getTextInputValue('client_case');
      const contact = interaction.fields.getTextInputValue('client_contact') || 'не указано';

      const ticketCategory = guild.channels.cache.find(
        (c) => c.type === ChannelType.GuildCategory && c.name.includes('ЗАЯВКИ КЛИЕНТОВ')
      );

      const advocateRole = guild.roles.cache.find((r) => r.name === 'Адвокат');
      const paralegalRole = guild.roles.cache.find((r) => r.name === 'Помощник');

      const safeName = name.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '-').slice(0, 30) || 'клиент';

      const ticketChannel = await guild.channels.create({
        name: `заявка-${safeName}`,
        type: ChannelType.GuildText,
        parent: ticketCategory ? ticketCategory.id : null,
        topic: `ticket-owner:${interaction.user.id}`,
        rateLimitPerUser: 5,
        permissionOverwrites: [
          { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
          { id: interaction.user.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] },
          ...(advocateRole ? [{ id: advocateRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] }] : []),
          ...(paralegalRole ? [{ id: paralegalRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] }] : []),
        ],
      });

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('📩 Новая заявка на найм')
        .addFields(
          { name: 'Discord', value: `<@${interaction.user.id}>` },
          { name: 'Имя персонажа', value: name },
          { name: 'Ситуация', value: caseDesc },
          { name: 'Контакт', value: contact }
        )
        .setTimestamp();

      await ticketChannel.send({
        content: `${advocateRole ? advocateRole.toString() : ''} новая заявка от <@${interaction.user.id}>`,
        embeds: [embed],
      });

      // Лог в отдельный канал
      const logChannel = guild.channels.cache.find((c) => c.name === 'лог-заявок');
      if (logChannel) {
        await logChannel.send({ embeds: [embed] }).catch(() => {});
      }

      await interaction.editReply({
        content: `✅ Заявка создана! Перейдите в ${ticketChannel} для продолжения общения.`,
      });
    }
  },
};
