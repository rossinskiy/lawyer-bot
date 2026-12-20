# Lawyer community bot

A discord.js bot for a legal-services community. It can scaffold a Discord server, accept private intake tickets, track service contracts, record case outcomes, publish statistics, and search local Markdown reference files.

## Commands

- `/setup-server [название] [иконка]` creates roles, categories, channels, intake controls, and starter posts. It changes Discord server settings and grants the invoking member the generated administrator role. Review the setup command and server blueprint before use on a live server.
- `/law <запрос>` searches Markdown files under `laws/`. The repository includes an anonymous fictional sample only. Replace it with material you are authorized to use and verify its source and jurisdiction.
- `/close-ticket` closes the current intake channel.
- `/contract-new`, `/contract-renew`, and `/contract-end` manage contract records.
- `/case-log` records case outcomes and refreshes the statistics message.

The setup template publishes a neutral services and conditions message. Edit that copy with your own approved wording before inviting members.

## Setup

1. Create a Discord application and bot. Enable **Server Members Intent**.
2. Copy `.env.example` to `.env` and set the token and application ID. `GUILD_ID` is optional. Set it to a test server ID for quick command registration during development, or leave it blank for global commands.
3. Install dependencies and register commands:

   ```sh
   npm ci
   npm run deploy
   npm start
   ```

4. Invite the bot with the `bot` and `applications.commands` scopes. The setup flow creates roles and channels, so grant permissions deliberately. Position the bot role above the roles it creates and manages.

## Local data and privacy

Contract and case records are written under `data/`. They can contain names, notes, dates, and Discord IDs. Keep this directory private and back it up securely. The bot has no external legal API. Local law search is not legal advice.

## Adding law documents

Add UTF-8 `.md` files in `laws/`. Start each file with a level-one Markdown heading. Search matches lines by article number or keyword. Files are loaded locally when the bot starts.

## Checks

Run `node --check` on the JavaScript files for syntax. To check the local corpus without Discord, run a Node process from this folder and call `require('./utils/lawSearch').searchLaws('fictional')`. `npm run deploy` contacts Discord and should only run with valid credentials and an intentional target server.