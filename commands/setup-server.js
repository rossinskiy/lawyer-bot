const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  GuildVerificationLevel,
  GuildExplicitContentFilter,
} = require('discord.js');
const { buildServer } = require('../utils/serverBlueprint');

// Если исходное ephemeral-сообщение было закрыто пользователем (или истёк токен),
// interaction.editReply() падает с "Unknown Message". В таком случае пробуем followUp,
// а если и это не сработало — просто логируем в консоль, чтобы не уронить весь процесс.
async function safeFinish(interaction, content) {
  try {
    await interaction.editReply({ content });
  } catch (err) {
    try {
      await interaction.followUp({ content, ephemeral: true });
    } catch (err2) {
      console.error('Не удалось доставить итоговое сообщение пользователю (сервер при этом уже настроен/попытка выполнена):', err2.message);
    }
  }
}

// Ищет последнее сообщение бота в канале и редактирует его новым содержимым;
// если бот там ещё не писал — отправляет новое сообщение. Так старая информация
// (например, прайс-лист) просто заменяется новой, без удаления канала/истории.
async function upsertBotMessage(channel, payload) {
  const recent = await channel.messages.fetch({ limit: 20 }).catch(() => null);
  const own = recent?.find((m) => m.author.id === channel.client.user.id);
  if (own) {
    return own.edit(payload);
  }
  return channel.send(payload);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-server')
    .setDescription('Полностью настраивает этот сервер под адвокатскую практику (роли, категории, каналы, права)')
    .addStringOption((opt) =>
      opt.setName('название').setDescription('Новое название сервера (необязательно)').setRequired(false)
    )
    .addAttachmentOption((opt) =>
      opt.setName('иконка').setDescription('Картинка для аватарки сервера (необязательно)').setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    await interaction.reply({ content: '⚙️ Настраиваю сервер (создаю недостающее, обновляю информацию в существующих каналах)...', ephemeral: true });

    const guild = interaction.guild;
    const newName = interaction.options.getString('название');
    const icon = interaction.options.getAttachment('иконка');

    try {
      // ---------- НАЗВАНИЕ И ИКОНКА СЕРВЕРА ----------
      if (newName) {
        await guild.setName(newName).catch((e) => console.error('Не удалось переименовать сервер:', e));
      }
      if (icon) {
        await guild.setIcon(icon.url).catch((e) => console.error('Не удалось установить иконку сервера:', e));
      }

      // ---------- ОБЩИЕ НАСТРОЙКИ БЕЗОПАСНОСТИ СЕРВЕРА ----------
      await guild
        .edit({
          verificationLevel: GuildVerificationLevel.Low, // нужен подтверждённый email в Discord
          explicitContentFilter: GuildExplicitContentFilter.AllMembers, // фильтр NSFW-медиа от всех
        })
        .catch((e) => console.error('Не удалось изменить настройки безопасности сервера:', e));

      // ---------- РОЛИ И КАНАЛЫ ----------
      const { roles, channels } = await buildServer(guild);

      // Выдаём роль "Адвокат" тому, кто запустил команду
      await interaction.member.roles.add(roles.roleAdvocate).catch(() => {});

      // Приветственное сообщение
      const welcomeEmbed = new EmbedBuilder()
        .setColor(0xd4af37)
        .setTitle('⚖️ Добро пожаловать')
        .setDescription(
          'Это официальный сервер юридической практики.\n\n' +
          'Здесь вы можете:\n' +
          '• Ознакомиться с услугами и прайс-листом\n' +
          '• Оставить заявку на найм адвоката\n' +
          '• Получить консультацию по вашему делу'
        );
      await upsertBotMessage(channels.welcome, { embeds: [welcomeEmbed] });

      // This public template leaves service descriptions and fees to the owner.
      const priceEmbed = new EmbedBuilder()
        .setColor(0xd4af37)
        .setTitle('Услуги и условия')
        .setDescription('Добавьте сюда описание услуг и согласованные условия перед запуском сервера.');
      await upsertBotMessage(channels.priceList, { embeds: [priceEmbed] });

      // Канал найма с кнопкой открытия тикета
      const hireEmbed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('🤝 Нанять адвоката')
        .setDescription('Нажмите кнопку ниже, чтобы открыть приватный канал и обсудить ваше дело.\nУ вас может быть только одна активная заявка одновременно.');

      const hireButton = new ButtonBuilder()
        .setCustomId('open_ticket')
        .setLabel('Оставить заявку')
        .setStyle(ButtonStyle.Success)
        .setEmoji('📩');

      const row = new ActionRowBuilder().addComponents(hireButton);

      await upsertBotMessage(channels.hireChannel, { embeds: [hireEmbed], components: [row] });

      const successText =
        '✅ Сервер настроен!\n' +
        (newName ? `Название сервера обновлено на «${newName}».\n` : '') +
        (icon ? 'Иконка сервера установлена.\n' : '') +
        `Роли: ${roles.roleAdvocate}, ${roles.roleParalegal}, ${roles.roleClient}\n` +
        `Канал найма: ${channels.hireChannel}\n\n` +
        'Добавьте свои условия и цены в канал услуг перед публикацией. Права настроены: у @everyone нет доступа к упоминанию всех, созданию тредов и управлению сервером.';

      // Дублируем результат в бот-логи — надёжное место, куда сообщение точно дойдёт,
      // даже если ephemeral-ответ на саму команду не смог отредактироваться.
      const logChannel = guild.channels.cache.find((c) => c.name === 'бот-логи');
      if (logChannel) await logChannel.send(successText).catch(() => {});

      await safeFinish(interaction, successText);
    } catch (err) {
      console.error(err);
      await safeFinish(
        interaction,
        '❌ Ошибка при настройке сервера. Убедитесь, что у бота есть право «Управление сервером» и роль бота выше создаваемых ролей. Подробности — в консоли бота.'
      );
    }
  },
};
