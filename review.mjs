import { writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const [command, id, path] = process.argv.slice(2);
const usage = 'Usage: node review.mjs list | export ENTRY_ID FILE.png | approve ENTRY_ID | reject ENTRY_ID';
if (!['list', 'export', 'approve', 'reject'].includes(command) ||
    (command !== 'list' && !id) || (command === 'export' && !path)) {
  console.error(usage);
  process.exit(1);
}

const db = new DatabaseSync(new URL('entries.sqlite', import.meta.url), { readOnly: ['list', 'export'].includes(command) });
if (command === 'list') {
  console.table(db.prepare('SELECT id, created_at, review_status, rights_confirmed FROM entries ORDER BY created_at DESC').all());
} else if (command === 'export') {
  const entry = db.prepare('SELECT artwork FROM entries WHERE id = ?').get(id);
  if (!entry) throw new Error('Entry not found');
  const [, base64] = entry.artwork.split(',');
  writeFileSync(path, Buffer.from(base64, 'base64'), { flag: 'wx' });
} else {
  const status = command === 'approve' ? 'approved' : 'rejected';
  const result = db.prepare("UPDATE entries SET review_status = ? WHERE id = ? AND review_status = 'pending' AND (? = 'rejected' OR rights_confirmed = 1)")
    .run(status, id, status);
  if (!result.changes) throw new Error('No eligible pending entry found');
  console.log(id + ' ' + status);
}
