require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { REST, Routes } = require('discord.js');

const commands = [];
const commandsPath = path.join(__dirname, 'commands');
for (const file of fs.readdirSync(commandsPath).filter((f) => f.endsWith('.js'))) {
  const command = require(path.join(commandsPath, file));
  commands.push(command.data.toJSON());
}

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !CLIENT_ID) {
  console.error('Set DISCORD_TOKEN and CLIENT_ID in .env before registering commands.');
  process.exit(1);
}

const rest = new REST().setToken(DISCORD_TOKEN);

(async () => {
  try {
    console.log(`Регистрирую ${commands.length} слэш-команд...`);

    if (process.env.GUILD_ID) {
      // Мгновенное обновление на одном сервере — удобно во время разработки
      await rest.put(
        Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
        { body: commands }
      );
      console.log('✅ Команды зарегистрированы на тестовом сервере (GUILD_ID).');
    } else {
      // Глобально — обновление до 1 часа
      await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
      console.log('✅ Команды зарегистрированы глобально (может занять до 1 часа).');
    }
  } catch (err) {
    console.error(err);
  }
})();
