// Cells that start with = + - @ (or tab/CR) are executed as formulas by Excel/Sheets.
// Prefixing an apostrophe neutralises CSV injection from customer-supplied text.
function cell(v) {
  let s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function toCsv(headers, rows) {
  return `\uFEFF${[headers, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
module.exports = { toCsv };
