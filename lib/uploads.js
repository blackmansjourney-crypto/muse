import { supa, studio } from './client';

// Sends one photo to one guest. Safe to call twice for the same file: it never becomes two photos.
export async function sendPhoto(sessionId, key, file) {
  const ext = /png$/i.test(file.type) ? 'png' : 'jpg';
  const u = await studio('/api/studio/upload-url', { kind: 'photo', sessionId, clientKey: key, ext });
  if (u.done) return { duplicate: true };
  if (!u.skipUpload) {
    const up = await supa().storage.from('muse').uploadToSignedUrl(u.path, u.token, file, { contentType: file.type || 'image/jpeg' });
    if (up.error && !/exist/i.test(up.error.message || '')) throw new Error('Upload dropped.');
  }
  const r = await studio('/api/studio/sessions/' + sessionId, { action: 'photo', path: u.path, clientKey: key });
  return { ...r, path: u.path };
}

export const keyFor = (file) => `${file.name}:${file.size}:${file.lastModified}`;

// Photos waiting to upload are kept on the phone itself, so a dead zone, a closed tab or a
// locked screen does not lose them. They resume the next time the session is opened.
function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('muse-uploads', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function tx(mode, fn) {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const t = db.transaction('q', mode);
      const req = fn(t.objectStore('q'));
      t.oncomplete = () => resolve(req?.result);
      t.onerror = () => reject(t.error);
    });
  } catch {
    return undefined;
  }
}
export const queuePut = (sessionId, key, file) => tx('readwrite', (s) => s.put({ id: sessionId + '|' + key, sessionId, key, name: file.name, file }));
export const queueDrop = (sessionId, key) => tx('readwrite', (s) => s.delete(sessionId + '|' + key));
export async function queueFor(sessionId) {
  const all = (await tx('readonly', (s) => s.getAll())) || [];
  return all.filter((x) => x.sessionId === sessionId && x.file);
}
export async function queueCount() {
  return ((await tx('readonly', (s) => s.getAllKeys())) || []).length;
}
