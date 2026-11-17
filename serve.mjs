import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import site from './dist/server/index.js';

const port = Number(process.env.CUP_PORT ?? 8147);
const db = new DatabaseSync(new URL('entries.sqlite', import.meta.url));
const existing = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='entries'").get();
if (!existing) db.exec(readFileSync(new URL('drizzle/0000_entries.sql', import.meta.url), 'utf8'));
const hasReview = db.prepare("SELECT 1 FROM pragma_table_info('entries') WHERE name = 'review_status'").get();
if (!hasReview) {
  db.exec('BEGIN');
  try {
    db.exec(readFileSync(new URL('drizzle/0001_review.sql', import.meta.url), 'utf8'));
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
const DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    return { bind: (...params) => ({ run: () => statement.run(...params) }) };
  }
};

createServer(async (incoming, outgoing) => {
  try {
    const method = incoming.method;
    const body = ['GET', 'HEAD'].includes(method) ? undefined : Readable.toWeb(incoming);
    const request = new Request(new URL(incoming.url, 'http://' + incoming.headers.host), {
      method, body, duplex: 'half', headers: incoming.headers
    });
    const result = await site.fetch(request, { DB });
    outgoing.writeHead(result.status, Object.fromEntries(result.headers));
    outgoing.end(Buffer.from(await result.arrayBuffer()));
  } catch {
    outgoing.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));
