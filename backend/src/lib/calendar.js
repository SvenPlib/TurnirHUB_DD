const { UUID_RE } = require('./tournamentRules');

function utc(value) {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime()) ||
    value.getUTCFullYear() < 1 || value.getUTCFullYear() > 9999) {
    throw new TypeError('Neveljaven čas koledarskega dogodka');
  }
  return value.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z';
}

function escapeText(value) {
  if (typeof value !== 'string') throw new TypeError('Neveljavno besedilo dogodka');
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,').replace(/;/g, '\\;');
}

// Nadaljevalni presledek šteje v omejitev 75 oktetov. Nikoli ne razcepimo
// kodne točke UTF-8, tudi če besedilo vsebuje večbajtne znake.
function foldLine(line) {
  const parts = [];
  let part = '';
  let size = 0;
  for (const character of line) {
    const bytes = Buffer.byteLength(character, 'utf8');
    if (size + bytes > 75) {
      parts.push(part);
      part = ' ';
      size = 1;
    }
    part += character;
    size += bytes;
  }
  parts.push(part);
  return parts.join('\r\n');
}

function generateCalendar(matches, generatedAt = new Date()) {
  if (!Array.isArray(matches) || matches.length === 0) {
    throw new TypeError('Koledar potrebuje vsaj eno tekmo');
  }
  const stamp = utc(generatedAt);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TurnirHUB//Calendar Export//SL'];
  for (const match of matches) {
    if (!match || typeof match.id !== 'string' || !UUID_RE.test(match.id)) {
      throw new TypeError('Neveljaven identifikator tekme');
    }
    const start = utc(match.scheduledAt);
    const end = utc(new Date(match.scheduledAt.getTime() + 60 * 60 * 1000));
    const home = escapeText(match.homeTeam?.name);
    const away = escapeText(match.awayTeam?.name);
    const location = escapeText(match.tournament?.location);
    lines.push('BEGIN:VEVENT', `UID:match-${match.id}@turnirhub`,
      `DTSTAMP:${stamp}`, `DTSTART:${start}`, `DTEND:${end}`,
      `SUMMARY:${home} vs ${away}`, `LOCATION:${location}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

module.exports = { generateCalendar };
