const fs = require('fs');
const path = require('path');

// Храним договоры в JSON-файле рядом с ботом — переживает перезапуски.
const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'contracts.json');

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
  if (!data[guildId]) data[guildId] = { messageId: null, contracts: [] };
  return data;
}

// Формат США: сначала месяц, потом число
function formatDate(dateOrIso) {
  if (!dateOrIso) return '—';
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${mm}.${dd}.${yyyy}`;
}

const CONTRACT_DAYS = 7;

function addDays(date, days) {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

// Договор всегда ровно на 7 календарных дней от даты подписания
function addContract(guildId, { client, note }) {
  const data = getGuildData(guildId);
  const now = new Date();
  const contract = {
    id: Date.now().toString(36),
    client,
    startIso: now.toISOString(),
    endIso: addDays(now, CONTRACT_DAYS).toISOString(),
    note: note || '',
    endedEarly: false,
  };
  data[guildId].contracts.push(contract);
  save(data);
  return contract;
}

function isActive(c) {
  return !c.endedEarly && new Date(c.endIso) >= new Date();
}

// Все клиенты с активным договором прямо сейчас
function getActiveClients(guildId) {
  return getContracts(guildId).filter(isActive).map((c) => c.client);
}

// Все клиенты, у которых вообще когда-либо был договор (последний по дате первым)
function getAllClients(guildId) {
  const byClient = new Map();
  for (const c of [...getContracts(guildId)].sort((a, b) => new Date(b.startIso) - new Date(a.startIso))) {
    if (!byClient.has(c.client)) byClient.set(c.client, true);
  }
  return [...byClient.keys()];
}

// Ищет активные договоры клиента по точному имени и завершает их досрочно
function endContractsByClient(guildId, clientQuery) {
  const data = getGuildData(guildId);
  const q = clientQuery.trim().toLowerCase();
  const now = new Date();
  const ended = [];
  for (const c of data[guildId].contracts) {
    if (isValidContract(c) && isActive(c) && c.client.toLowerCase() === q) {
      c.endedEarly = true;
      c.endIso = now.toISOString();
      ended.push(c);
    }
  }
  save(data);
  return ended;
}

// Продлевает договор клиента: новый срок — 7 дней от даты продления (сейчас)
function renewContractByClient(guildId, clientQuery) {
  const data = getGuildData(guildId);
  const q = clientQuery.trim().toLowerCase();
  const now = new Date();

  const clientContracts = data[guildId].contracts
    .filter((c) => isValidContract(c) && c.client.toLowerCase() === q)
    .sort((a, b) => new Date(b.startIso) - new Date(a.startIso));

  if (clientContracts.length === 0) return null;

  const latest = clientContracts[0];
  latest.startIso = now.toISOString();
  latest.endIso = addDays(now, CONTRACT_DAYS).toISOString();
  latest.endedEarly = false;

  save(data);
  return latest;
}

function setMessageId(guildId, messageId) {
  const data = getGuildData(guildId);
  data[guildId].messageId = messageId;
  save(data);
}

function getMessageId(guildId) {
  return getGuildData(guildId)[guildId].messageId;
}

// Отсеивает битые записи (например, оставшиеся от старой схемы хранения без startIso/endIso)
function isValidContract(c) {
  return c && typeof c.client === 'string' && !Number.isNaN(new Date(c.startIso).getTime()) && !Number.isNaN(new Date(c.endIso).getTime());
}

function getContracts(guildId) {
  return getGuildData(guildId)[guildId].contracts.filter(isValidContract);
}

function statusOf(contract) {
  const now = new Date();
  if (contract.endedEarly) return '❌ расторгнут';
  if (new Date(contract.endIso) < now) return '⚪ завершён';
  return '🟢 активен';
}

// Строит текстовую таблицу для отправки в канал (моноширинный блок)
function renderTable(contracts) {
  if (contracts.length === 0) {
    return 'Пока нет ни одного зафиксированного договора.';
  }

  const sorted = [...contracts].sort((a, b) => new Date(b.startIso) - new Date(a.startIso));

  const rows = sorted.map((c) => ({
    client: c.client,
    start: formatDate(c.startIso),
    end: formatDate(c.endIso),
    status: statusOf(c),
  }));

  const clientW = Math.max(6, ...rows.map((r) => r.client.length));
  const startW = 10;
  const endW = 10;

  const pad = (s, w) => s + ' '.repeat(Math.max(0, w - s.length));

  let table = pad('Клиент', clientW) + ' | ' + pad('Начало', startW) + ' | ' + pad('Окончание', endW) + ' | Статус\n';
  table += '-'.repeat(clientW) + '-+-' + '-'.repeat(startW) + '-+-' + '-'.repeat(endW) + '-+---------\n';
  for (const r of rows) {
    table += pad(r.client, clientW) + ' | ' + pad(r.start, startW) + ' | ' + pad(r.end, endW) + ' | ' + r.status + '\n';
  }

  return '```\n' + table + '```';
}

// Отправляет либо редактирует единое сообщение-таблицу в канале "мои-договоры"
async function syncContractsMessage(guild) {
  const channel = guild.channels.cache.find((c) => c.name.includes('мои-договоры'));
  if (!channel) return null;

  const contracts = getContracts(guild.id);
  const content = '📁 **Договоры**\n' + renderTable(contracts);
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
  formatDate,
  addContract,
  endContractsByClient,
  renewContractByClient,
  getActiveClients,
  getAllClients,
  setMessageId,
  getMessageId,
  getContracts,
  renderTable,
  statusOf,
  syncContractsMessage,
};
