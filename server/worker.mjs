// Sites authenticates requests before forwarding them to this Worker.
const response = (data, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store' },
});

function validState(state) {
  const text = value => typeof value === 'string';
  const date = value => value === '' || (text(value) && /^\d{4}-\d{2}-\d{2}$/.test(value));
  const timestamp = value => value === null || (text(value) && Number.isFinite(Date.parse(value)));
  return state && Array.isArray(state.tasks) && Array.isArray(state.courses) &&
    ['light', 'dark', 'system'].includes(state.theme) &&
    state.tasks.every(task => task && [task.id, task.name, task.courseId, task.notes].every(text) &&
      ['Very High', 'High', 'Medium', 'Low', 'Very Low'].includes(task.priority) &&
      typeof task.done === 'boolean' && date(task.deadline) && timestamp(task.createdAt) && timestamp(task.completedAt)) &&
    state.courses.every(course => course && text(course.id) && text(course.name) &&
      text(course.color) && /^#[a-f0-9]{6}$/i.test(course.color));
}

export function createWorker(assets) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.pathname !== '/api/planner') {
        const asset = Object.hasOwn(assets, url.pathname) ? assets[url.pathname] : null;
        if (!asset || !['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 404 });
        return new Response(request.method === 'HEAD' ? null : asset.body, {
          headers: { 'Content-Type': asset.type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' },
        });
      }

      const account = request.headers.get('oai-authenticated-user-id');
      if (!account) return response({ error: 'Sign in required' }, 401);
      const bucket = env.BUCKET;
      if (!bucket) return response({ error: 'Cloud storage unavailable' }, 503);
      const key = 'planner/' + encodeURIComponent(account) + '.json';

      if (request.method === 'GET') {
        const entry = await bucket.get(key);
        return response({ account, revision: entry?.etag ?? null, state: entry ? await entry.json() : null });
      }
      if (request.method !== 'PUT') return response({ error: 'Method not allowed' }, 405);
      if (request.headers.get('Origin') !== url.origin) return response({ error: 'Invalid origin' }, 403);

      let update;
      try {
        const reader = request.body.getReader();
        const decoder = new TextDecoder();
        let json = '';
        let size = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 2_000_000) {
            await reader.cancel();
            return response({ error: 'Planner exceeds the storage limit' }, 413);
          }
          json += decoder.decode(value, { stream: true });
        }
        update = JSON.parse(json + decoder.decode());
      } catch {
        return response({ error: 'Invalid planner update' }, 400);
      }
      if (update?.account !== account) return response({ error: 'Account changed' }, 403);
      if (!validState(update.state) || !(update.revision === null || (typeof update.revision === 'string' && /^[0-9a-f-]{1,80}$/i.test(update.revision)))) {
        return response({ error: 'Invalid planner update' }, 400);
      }
      const onlyIf = new Headers(update.revision === null
        ? { 'If-None-Match': '*' } : { 'If-Match': '"' + update.revision + '"' });
      const saved = await bucket.put(key, JSON.stringify(update.state), { onlyIf });
      return saved ? response({ revision: saved.etag }) : response({ error: 'Planner changed on another device' }, 409);
    },
  };
}
