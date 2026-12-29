// An optional, local-only snapshot. Date-only values keep the chosen day in
// every time zone. Short months clamp to their end without drifting later dates.
function fold(line) {
  const encoder = new TextEncoder();
  let size = 0, result = '';
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) { result += '\r\n '; size = 1; }
    result += char;
    size += bytes;
  }
  return result;
}
const text = value => value.replace(/[\\;,]/g,'\\$&').replace(/\r\n?|\n/g,'\\n');
const day = date => date.toISOString().slice(0,10).replaceAll('-','');
export function calendar(book, first, url, now=new Date()) {
  const start = new Date(first + 'T00:00:00Z');
  if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(first) || !Number.isFinite(+start) || day(start)!==first.replaceAll('-','') || first>'9998-12-31')
    throw RangeError('Choose a valid date for your first project.');
  const stamp = now.toISOString().replace(/[-:]/g,'').slice(0,15) + 'Z';
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FYNX//Learn Career Library//EN','CALSCALE:GREGORIAN'];
  for (const [i,[title,,task,,artifact]] of book.months.entries()) {
    const y = start.getUTCFullYear(), m = start.getUTCMonth()+i;
    const end = new Date(Date.UTC(y,m+1,0)).getUTCDate();
    const date = new Date(Date.UTC(y,m,Math.min(end,start.getUTCDate())));
    lines.push('BEGIN:VEVENT',`UID:learn-${book.slug}-${first}-${i+1}@fynxnews.com`,
      'DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+day(date),
      'DTEND;VALUE=DATE:'+day(new Date(+date+86400000)), 'TRANSP:TRANSPARENT',
      'SUMMARY:'+text(`${book.title} · ${i+1}/12 · ${title}`),
      'DESCRIPTION:'+text(`${task}\nDeliverable: ${artifact}`),
      'URL:'+url+'/'+(i+1),'END:VEVENT');
  }
  return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n');
}
