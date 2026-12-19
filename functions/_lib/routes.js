// Decides where an uploaded file belongs in the repo. The server is the only authority:
// anything not matched here is refused, so a stray .php (or anything else) can never be published.
export const MAX_FILE = 20 * 1024 * 1024;
export const MAX_TOTAL = 90 * 1024 * 1024;
const WEB_BUILDER = /^(leaguedata|leaders|totals|ECtotals|WCtotals|ECleaders|WCleaders)\.js$|^[bp][A-Z]{2,4}\.js$|^team[a-z]{2,4}\.js$/;
const WEB_BUILDER_EXTRAS = /\.(html?|gif|jpe?g|png|css|log)$|^(stats|players|teams|custom|dyndata|traded)\.js$/i;
const DOC = /\.(xlsx|xls|docx|doc|pdf|csv|txt)$/i;

export const safeName = (n) => String(n).split(/[\\/]/).pop().replace(/[^\w.-]+/g, '_').replace(/^\.+/, '').slice(0, 120);

/** @returns {{dest?: string, kind: string, label: string, needsTitle?: boolean, skip?: boolean, error?: string}} */
export function route(name, league) {
  const n = String(name).split(/[\\/]/).pop();
  const byLegacy = (id) => league?.teams?.find((t) => +t.legacyId === +id);
  let m;
  if (WEB_BUILDER.test(n)) return { dest: `data/webbuilder/${n}`, kind: 'webbuilder', label: 'Web Builder stats' };
  if ((m = n.match(/^(\d{8})DAY\.htm$/i))) return { dest: `data/newspapers/${m[1]}DAY.htm`, kind: 'newspaper', label: `Newspaper ${m[1].slice(4, 6)}/${m[1].slice(6)}/${m[1].slice(0, 4)}` };
  if (/^\d{8}BAT\.htm$/i.test(n)) return { skip: true, kind: 'ignored', label: 'Not used by the site' };
  if (/^(schedule|results)\.htm$/i.test(n)) return { dest: `data/reports/${n.toLowerCase()}`, kind: 'report', label: n.toLowerCase().startsWith('s') ? 'Season schedule' : 'Game results' };
  if (/^real(batters|pitchers)\.csv$/i.test(n)) return { dest: `data/realstats/${n.toLowerCase()}`, kind: 'realstats', label: 'Real MLB stats' };
  if ((m = n.match(/^cap(\d+)\.xlsx$/i))) { const t = byLegacy(m[1]); return t ? { dest: `data/rosters/${t.abbr}.xlsx`, kind: 'roster', label: `Roster: ${t.city} ${t.nickname}` } : { error: `No team has id ${m[1]}` }; }
  if ((m = n.match(/^([A-Z]{2,4})\.xlsx$/)) && league?.teams?.some((t) => t.abbr === m[1])) return { dest: `data/rosters/${m[1]}.xlsx`, kind: 'roster', label: `Roster: ${m[1]}` };
  if ((m = /\.xlsx$/i.test(n) && rosterByName(n, league))) return m.error ? m : { dest: `data/rosters/${m.abbr}.xlsx`, kind: 'roster', label: `Roster: ${m.city} ${m.nickname}` };
  if ((m = /\.pdf$/i.test(n) && scheduleByName(n, league))) return m.error ? m : { dest: `data/schedules/${m.abbr}.pdf`, kind: 'schedule', label: `Printable schedule: ${m.city} ${m.nickname}` };
  if (WEB_BUILDER_EXTRAS.test(n) && !DOC.test(n)) return { skip: true, kind: 'ignored', label: 'Web Builder extra (not needed)' };
  if (DOC.test(n) && !/\.(csv|txt)$/i.test(n)) return { dest: `data/files/${safeName(n)}`, kind: 'download', label: 'Downloadable file', needsTitle: true };
  return { error: 'This file type is not accepted' };
}

// Files saved under a descriptive name ("Vancouver_Roster_Cap_2027.xlsx", "Atlanta_Chiefs_Printable_2027.pdf").
const words = (s) => ` ${String(s).toLowerCase().replace(/\.[a-z]+$/, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
// The one team a file name names by city, nickname or abbreviation; {error} if it names several; null if none.
function teamInName(w, league, what, ext) {
  const teams = league?.teams || [];
  const has = (x) => x && w.includes(words(x));
  // City and nickname first: "San Diego" must not also match the SAN abbreviation.
  let hits = teams.filter((t) => has(t.city) || has(t.nickname));
  if (!hits.length) hits = teams.filter((t) => has(t.abbr));
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) return { error: `This looks like a ${what}, but the name matches more than one team (${hits.map((t) => t.abbr).join(', ')}). Rename it to the team's abbreviation, for example ${hits[0].abbr}.${ext}` };
  return null;
}
// A roster: the name says "cap" or "roster" and names exactly one team.
export function rosterByName(name, league) {
  const w = words(name);
  return / (cap|caps|roster|rosters) /.test(w) ? teamInName(w, league, 'roster', 'xlsx') : null;
}
// A printable schedule: a PDF that names exactly one team and either says "schedule"/"printable"
// or says nothing else ("Atlanta_Chiefs_2027.pdf", "Kansas_City_-_New_2027.pdf").
export function scheduleByName(name, league) {
  const w = words(name);
  const t = teamInName(w, league, 'printable schedule', 'pdf'); if (!t || t.error) return t;
  if (/ (schedule|schedules|sched|printable) /.test(w)) return t;
  const rest = [t.city, t.nickname, t.abbr].reduce((r, x) => r.replace(words(x), ' '), w).replace(/ (\d+|new|final|updated|revised|the|of) /g, ' ').replace(/ (\d+|new|final|updated|revised|the|of) /g, ' ');
  return rest.trim() ? null : t;
}
