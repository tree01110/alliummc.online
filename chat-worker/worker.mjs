const MAX_MESSAGES = 40;
const RETENTION_MS = 60 * 60 * 1000;
const POST_INTERVAL_MS = 8000;

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const bridge = path === '/api/chat/bridge';
    if (path !== '/api/chat' && !bridge) return new Response(null, { status: 404 });
    if (bridge && (!env.CHAT_BRIDGE_TOKEN || request.headers.get('Authorization') !== 'Bearer ' + env.CHAT_BRIDGE_TOKEN)) {
      return Response.json({ error: 'Bridge access denied.' }, { status: 401 });
    }
    if (!bridge && request.method === 'POST' && request.headers.get('Origin') !== new URL(request.url).origin) {
      return Response.json({ error: 'Post from the Allium website.' }, { status: 403 });
    }
    return env.CHAT.getByName('homepage').fetch(request);
  },
};

export class AlliumChat {
  constructor(ctx) {
    this.storage = ctx.storage;
    this.lastPosted = new Map();
  }

  async fetch(request) {
    const bridge = new URL(request.url).pathname === '/api/chat/bridge';
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (request.method === 'GET') {
      const recent = (await this.storage.get('messages') ?? []).filter(entry => entry.time > Date.now() - RETENTION_MS);
      return Response.json({ messages: bridge ? recent.filter(entry => entry.source !== 'minecraft') : recent }, { headers });
    }
    if (request.method !== 'POST') return Response.json({ error: 'Method not allowed.' }, { status: 405, headers });

    const now = Date.now();
    for (const [address, time] of this.lastPosted) {
      if (now - time >= POST_INTERVAL_MS) this.lastPosted.delete(address);
    }
    const address = request.headers.get('CF-Connecting-IP');
    if (!bridge && !address) return Response.json({ error: 'Could not identify the connection.' }, { status: 400, headers });
    if (!bridge && this.lastPosted.has(address)) {
      return Response.json({ error: 'Wait a few seconds before posting again.' }, { status: 429, headers });
    }

    if (!request.headers.get('Content-Type')?.startsWith('application/json')) {
      return Response.json({ error: 'Expected JSON.' }, { status: 415, headers });
    }
    let body;
    try {
      const reader = request.body.getReader();
      const decoder = new TextDecoder();
      let size = 0;
      let raw = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 2048) {
          await reader.cancel();
          return Response.json({ error: 'Message is too long.' }, { status: 413, headers });
        }
        raw += decoder.decode(value, { stream: true });
      }
      body = JSON.parse(raw + decoder.decode());
    } catch {
      return Response.json({ error: 'Invalid message.' }, { status: 400, headers });
    }
    const suppliedName = typeof body?.name === 'string' ? body.name.trim() : '';
    const name = suppliedName || (bridge ? '' : 'Guest');
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!/^[A-Za-z0-9 _-]{1,20}$/.test(name) || !text || text.length > 240 || /[\u0000-\u001f\u007f]/.test(text)) {
      return Response.json({ error: 'Use a name of up to 20 characters and a message of up to 240.' }, { status: 400, headers });
    }
    if (!bridge && this.lastPosted.has(address)) {
      return Response.json({ error: 'Wait a few seconds before posting again.' }, { status: 429, headers });
    }
    if (!bridge) this.lastPosted.set(address, now);
    const entry = { id: crypto.randomUUID(), name, text, time: now, source: bridge ? 'minecraft' : 'web' };
    const messages = await this.storage.transaction(async storage => {
      const existing = (await storage.get('messages') ?? []).filter(item => item.time > now - RETENTION_MS);
      const next = [...existing, entry].slice(-MAX_MESSAGES);
      await storage.put('messages', next);
      return next;
    });
    return Response.json({ messages: bridge ? [] : messages }, { status: 201, headers });
  }
}
