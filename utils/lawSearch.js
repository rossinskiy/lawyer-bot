const fs = require('fs');
const path = require('path');

// Markdown files in laws/ are loaded as a local search corpus.
const LAWS_DIR = path.join(__dirname, '..', 'laws');

let cache = null;

function loadLaws() {
  if (cache) return cache;
  cache = [];
  if (!fs.existsSync(LAWS_DIR)) return cache;

  const files = fs.readdirSync(LAWS_DIR).filter((f) => f.endsWith('.md'));
  for (const file of files) {
    const full = path.join(LAWS_DIR, file);
    const content = fs.readFileSync(full, 'utf-8');
    const lines = content.split('\n');
    const title = (lines.find((l) => l.startsWith('# ')) || file).replace(/^#\s*/, '');
    cache.push({ file, title, content, lines });
  }
  return cache;
}

// Ищет по номеру статьи (например "12.8" или "ст. 25.1") либо по ключевому слову
function searchLaws(query, maxResults = 5) {
  const laws = loadLaws();
  const q = query.trim().toLowerCase();
  const results = [];

  // Прямой поиск по номеру статьи: строки, где встречается "12.8" рядом со словом "ст" или как отдельный номер
  const articleMatch = q.match(/(\d+(?:\.\d+)*)/);

  for (const law of laws) {
    for (let i = 0; i < law.lines.length; i++) {
      const line = law.lines[i];
      const lower = line.toLowerCase();
      let hit = false;

      if (articleMatch && lower.includes(articleMatch[1])) hit = true;
      if (!hit && q.length > 2 && lower.includes(q)) hit = true;

      if (hit) {
        results.push({
          law: law.title,
          file: law.file,
          line: line.trim(),
        });
      }
      if (results.length >= maxResults) break;
    }
    if (results.length >= maxResults) break;
  }

  return results;
}

module.exports = { searchLaws, loadLaws };
