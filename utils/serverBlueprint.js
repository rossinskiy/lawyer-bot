const { PermissionsBitField, ChannelType } = require('discord.js');

// Права, которые запрещаем @everyone почти везде, чтобы не было спама/тредов/масс-упоминаний
const ANTI_SPAM_DENY = [
  PermissionsBitField.Flags.MentionEveryone,
  PermissionsBitField.Flags.CreatePublicThreads,
  PermissionsBitField.Flags.CreatePrivateThreads,
  PermissionsBitField.Flags.ManageMessages,
  PermissionsBitField.Flags.ManageChannels,
  PermissionsBitField.Flags.ManageRoles,
  PermissionsBitField.Flags.ManageWebhooks,
];

// Названия категорий/ролей, которые создаёт этот бот
const MANAGED_CATEGORY_NAMES = ['📋 ИНФОРМАЦИЯ', '🎫 ЗАЯВКИ КЛИЕНТОВ', '👥 КЛИЕНТЫ', '🗄️ РАБОЧАЯ ЗОНА'];
const MANAGED_ROLE_NAMES = ['Адвокат', 'Помощник', 'Клиент'];

// Полностью удаляет всё, что создал бот (каналы, категории, роли). Сохранена на случай, если
// когда-нибудь понадобится настоящий полный сброс сервера — но /setup-server больше не вызывает
// эту функцию автоматически, чтобы не сносить историю сообщений и существующие каналы/роли.
async function cleanupPrevious(guild) {
  await guild.channels.fetch();
  await guild.roles.fetch();

  const categories = guild.channels.cache.filter(
    (c) => c.type === ChannelType.GuildCategory && MANAGED_CATEGORY_NAMES.includes(c.name)
  );
  for (const category of categories.values()) {
    const children = guild.channels.cache.filter((ch) => ch.parentId === category.id);
    for (const child of children.values()) {
      await child.delete('Полный сброс сервера').catch(() => {});
    }
    await category.delete('Полный сброс сервера').catch(() => {});
  }

  const orphanTickets = guild.channels.cache.filter(
    (c) => typeof c.topic === 'string' && c.topic.startsWith('ticket-owner:')
  );
  for (const ch of orphanTickets.values()) {
    await ch.delete('Полный сброс: осиротевший тикет-канал').catch(() => {});
  }

  const oldRoles = guild.roles.cache.filter((r) => MANAGED_ROLE_NAMES.includes(r.name));
  for (const role of oldRoles.values()) {
    await role.delete('Полный сброс сервера').catch(() => {});
  }
}

// Находит роль по имени или создаёт новую, если такой ещё нет
async function getOrCreateRole(guild, name, options) {
  const existing = guild.roles.cache.find((r) => r.name === name);
  if (existing) return existing;
  return guild.roles.create({ name, ...options, reason: 'Автонастройка сервера' });
}

// Находит категорию по имени или создаёт новую
async function getOrCreateCategory(guild, name, options) {
  const existing = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === name);
  if (existing) {
    if (options?.permissionOverwrites) {
      await existing.permissionOverwrites.set(options.permissionOverwrites).catch(() => {});
    }
    return existing;
  }
  return guild.channels.create({ name, type: ChannelType.GuildCategory, ...options });
}

// Находит текстовый канал по имени внутри категории или создаёт новый
async function getOrCreateChannel(guild, name, parentId, options) {
  const existing = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildText && c.name === name && c.parentId === parentId
  );
  if (existing) {
    if (options?.permissionOverwrites) {
      await existing.permissionOverwrites.set(options.permissionOverwrites).catch(() => {});
    }
    return existing;
  }
  return guild.channels.create({ name, type: ChannelType.GuildText, parent: parentId, ...options });
}

// Гарантирует, что на сервере есть вся нужная структура (роли, категории, каналы, права),
// переиспользуя всё, что уже существует, и создавая только недостающее. Ничего не удаляет —
// ни каналы, ни сообщения в них, ни роли.
async function buildServer(guild) {
  await guild.channels.fetch();
  await guild.roles.fetch();

  const everyone = guild.roles.everyone;

  // Базовые ограничения на уровне @everyone для всего сервера (защита от спама/самоуправства)
  await everyone.setPermissions(
    everyone.permissions.remove(ANTI_SPAM_DENY)
  ).catch(() => {});

  // ---------- РОЛИ ----------
  const roleAdvocate = await getOrCreateRole(guild, 'Адвокат', {
    color: 0xd4af37,
    hoist: true,
    mentionable: true,
    permissions: [PermissionsBitField.Flags.Administrator],
  });

  const roleParalegal = await getOrCreateRole(guild, 'Помощник', {
    color: 0x5865f2,
    hoist: true,
    mentionable: true,
  });

  const roleClient = await getOrCreateRole(guild, 'Клиент', {
    color: 0x2ecc71,
    hoist: true,
    mentionable: false,
  });

  const readOnlyOverwrite = { id: everyone.id, deny: [PermissionsBitField.Flags.SendMessages, ...ANTI_SPAM_DENY] };

  // ---------- КАТЕГОРИЯ: ИНФОРМАЦИЯ ----------
  const catInfo = await getOrCreateCategory(guild, '📋 ИНФОРМАЦИЯ', {
    permissionOverwrites: [readOnlyOverwrite],
  });

  const welcome = await getOrCreateChannel(guild, '👋・добро-пожаловать', catInfo.id);
  const rules = await getOrCreateChannel(guild, '📜・правила-и-услуги', catInfo.id);
  const priceList = await getOrCreateChannel(guild, '📋・услуги-и-условия', catInfo.id);
  const hireChannel = await getOrCreateChannel(guild, '🤝・нанять-адвоката', catInfo.id);
  await getOrCreateChannel(guild, '📊・статистика', catInfo.id);

  // ---------- КАТЕГОРИЯ: ТИКЕТЫ ----------
  const catTickets = await getOrCreateCategory(guild, '🎫 ЗАЯВКИ КЛИЕНТОВ', {
    permissionOverwrites: [
      { id: everyone.id, deny: [PermissionsBitField.Flags.ViewChannel, ...ANTI_SPAM_DENY] },
    ],
  });

  const ticketLog = await getOrCreateChannel(guild, 'лог-заявок', catTickets.id, {
    permissionOverwrites: [
      { id: everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
      { id: roleAdvocate.id, allow: [PermissionsBitField.Flags.ViewChannel] },
      { id: roleParalegal.id, allow: [PermissionsBitField.Flags.ViewChannel] },
    ],
  });

  // ---------- КАТЕГОРИЯ: КЛИЕНТСКАЯ ЗОНА ----------
  const catClients = await getOrCreateCategory(guild, '👥 КЛИЕНТЫ', {
    permissionOverwrites: [
      { id: everyone.id, deny: [PermissionsBitField.Flags.ViewChannel, ...ANTI_SPAM_DENY] },
      { id: roleClient.id, allow: [PermissionsBitField.Flags.ViewChannel], deny: ANTI_SPAM_DENY },
    ],
  });

  await getOrCreateChannel(guild, '📁・мои-договоры', catClients.id, {
    rateLimitPerUser: 10,
    // Видна только адвокату и помощнику — клиентам список чужих договоров видеть не нужно
    permissionOverwrites: [
      { id: everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
      { id: roleClient.id, deny: [PermissionsBitField.Flags.ViewChannel] },
      { id: roleAdvocate.id, allow: [PermissionsBitField.Flags.ViewChannel] },
      { id: roleParalegal.id, allow: [PermissionsBitField.Flags.ViewChannel] },
    ],
  });

  await getOrCreateChannel(guild, '💬・вопрос-адвокату', catClients.id, { rateLimitPerUser: 10 });

  // ---------- КАТЕГОРИЯ: РАБОЧАЯ ЗОНА (только адвокат/помощник) ----------
  const catStaff = await getOrCreateCategory(guild, '🗄️ РАБОЧАЯ ЗОНА', {
    permissionOverwrites: [
      { id: everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
      { id: roleAdvocate.id, allow: [PermissionsBitField.Flags.ViewChannel] },
      { id: roleParalegal.id, allow: [PermissionsBitField.Flags.ViewChannel] },
    ],
  });

  await getOrCreateChannel(guild, 'заметки-по-делам', catStaff.id);
  await getOrCreateChannel(guild, 'шаблоны-исков', catStaff.id);
  await getOrCreateChannel(guild, 'бот-логи', catStaff.id);

  return {
    roles: { roleAdvocate, roleParalegal, roleClient },
    channels: { welcome, rules, priceList, hireChannel, ticketLog, catTickets },
  };
}

module.exports = { buildServer, cleanupPrevious, ANTI_SPAM_DENY };
