const maxBody = 900_000;
const pngPattern = /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function submitEntry(request, db) {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method unavailable' }, { status: 405, headers: { Allow: 'POST' } });
  }
  if (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'Invalid origin' }, { status: 403 });
  }
  let entry;
  try {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let content = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBody) {
        await reader.cancel();
        return Response.json({ error: 'Artwork is too large' }, { status: 413 });
      }
      content += decoder.decode(value, { stream: true });
    }
    entry = JSON.parse(content + decoder.decode());
  } catch {
    return Response.json({ error: 'Unreadable submission' }, { status: 400 });
  }
  const name = typeof entry?.name === 'string' ? entry.name.trim() : '';
  const email = typeof entry?.email === 'string' ? entry.email.trim() : '';
  const artwork = entry?.image;
  if (!name || name.length > 80 || email.length > 150 || !emailPattern.test(email) ||
      entry.consent !== true || entry.rights !== true || typeof artwork !== 'string' || !pngPattern.test(artwork)) {
    return Response.json({ error: 'Invalid entry details' }, { status: 422 });
  }
  const id = 'CBM-' + crypto.randomUUID().split('-')[0].toUpperCase();
  try {
    await db.prepare('INSERT INTO entries (id, name, email, artwork, rights_confirmed) VALUES (?, ?, ?, ?, 1)')
      .bind(id, name, email, artwork).run();
  } catch {
    return Response.json({ error: 'Entry storage unavailable' }, { status: 503 });
  }
  return Response.json({ id }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
