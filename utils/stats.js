const fs = require('fs');
const path = require('path');

// Статистика побед/поражений по задержаниям/делам — хранится отдельно от договоров.
const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'stats.json');

function load() {
  if (!fs.existsSync(DATA_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

function save(data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function getGuildData(guildId) {
  const data = load();
  if (!data[guildId]) data[guildId] = { messageId: null, cases: [] };
  return data;
}

// result: 'win' | 'loss'
function addCase(guildId, result, note) {
  const data = getGuildData(guildId);
  const entry = {
    id: Date.now().toString(36),
    result,
    note: note || '',
    dateIso: new Date().toISOString(),
  };
  data[guildId].cases.push(entry);
  save(data);
  return entry;
}

function getStats(guildId) {
  const cases = getGuildData(guildId)[guildId].cases;
  const wins = cases.filter((c) => c.result === 'win').length;
  const losses = cases.filter((c) => c.result === 'loss').length;
  const total = wins + losses;
  const winRate = total === 0 ? 0 : Math.round((wins / total) * 100);
  return { total, wins, losses, winRate };
}

function setMessageId(guildId, messageId) {
  const data = getGuildData(guildId);
  data[guildId].messageId = messageId;
  save(data);
}

function getMessageId(guildId) {
  return getGuildData(guildId)[guildId].messageId;
}

function renderStats(stats) {
  if (stats.total === 0) {
    return 'Пока нет ни одного зафиксированного дела.';
  }
  const bar = (pct) => {
    const filled = Math.round(pct / 10);
    return '🟩'.repeat(filled) + '⬜'.repeat(10 - filled);
  };
  return (
    `**Всего дел:** ${stats.total}\n` +
    `**Выиграно:** ${stats.wins} ✅\n` +
    `**Проиграно:** ${stats.losses} ❌\n` +
    `**Процент побед:** ${stats.winRate}%\n` +
    `${bar(stats.winRate)}`
  );
}

// Отправляет либо редактирует единое сообщение со статистикой в канале "статистика"
async function syncStatsMessage(guild) {
  const channel = guild.channels.cache.find((c) => c.name.includes('статистика'));
  if (!channel) return null;

  const stats = getStats(guild.id);
  const content = '📊 **Статистика работы адвоката**\n\n' + renderStats(stats);
  const messageId = getMessageId(guild.id);

  if (messageId) {
    try {
      const existing = await channel.messages.fetch(messageId);
      await existing.edit(content);
      return existing;
    } catch {
      // сообщение удалили/не нашли — отправим новое ниже
    }
  }

  const sent = await channel.send(content);
  setMessageId(guild.id, sent.id);
  return sent;
}

module.exports = {
  addCase,
  getStats,
  renderStats,
  syncStatsMessage,
};
