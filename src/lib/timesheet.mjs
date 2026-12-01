const washingtonCalendar = new Intl.DateTimeFormat('en-CA', {
 timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
});

export const activityLabels = {
 paid_work: 'Paid work',
 volunteer: 'Volunteer / community service',
 other: 'Uncategorized',
};

export function washingtonDate(date = new Date()) {
 if (Number.isNaN(date.getTime())) return '';
 const parts = washingtonCalendar.formatToParts(date);
 return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}

/** @param {import('./types').Graph} graph @param {string} month */
export function timesheetRows(graph, month) {
 const titles = new Map(graph.nodes.map(node => [node.id, node.title]));
 const parents = new Map(graph.edges.filter(edge => edge.relation === 'part_of').map(edge => [edge.from, edge.to]));
 return graph.work.flatMap(event => {
  if (event.quantity_unit !== 'hours' || !Number.isFinite(event.quantity_value) || event.quantity_value <= 0) return [];
  // The ledger returns UTC timestamps without an offset from SQLite.
  const timestamp = /(?:Z|[+-]\d{2}:\d{2})$/i.test(event.timestamp) ? event.timestamp : event.timestamp + 'Z';
  const date = washingtonDate(new Date(timestamp));
  if (!date || !date.startsWith(month + '-')) return [];
  const activity = event.details?.activity;
  /** @type {keyof typeof activityLabels} */
  const category = activity === 'paid_work' || activity === 'volunteer' ? activity : 'other';
  const details = event.details?.details;
  const minutes = details?.duration_minutes;
  return [{
   id: event.id, date, category,
   project: titles.get(parents.get(event.to_entity)) ?? titles.get(event.to_entity) ?? '',
   description: event.notes ?? '',
   organization: details?.organization ?? '',
   contact: details?.contact ?? '',
   hours: typeof minutes === 'number' && Number.isSafeInteger(minutes) && minutes > 0 ? minutes / 60 : event.quantity_value,
  }];
 }).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

/** @param {string} name @param {ReturnType<typeof timesheetRows>} rows */
export function timesheetCsv(name, rows) {
 const headers = ['Name', 'Work date (Pacific)', 'Activity', 'Experiment', 'Work performed', 'Organization', 'Contact', 'Hours', 'Verification'];
 const cells = rows.map(row => [
  name, row.date, activityLabels[row.category], row.project, row.description,
  row.organization, row.contact, Number(row.hours.toFixed(8)), 'Self-reported',
 ]);
 return [headers, ...cells].map(row => row.map(value => {
  const text = String(value);
  // Spreadsheet applications may evaluate formulas even in quoted cells.
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
 }).join(',')).join('\r\n') + '\r\n';
}
