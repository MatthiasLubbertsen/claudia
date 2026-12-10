// A stand-in for an Anthropic-compatible LLM gateway, for screenshots only.
// Claude Desktop's third-party mode talks to it instead of Anthropic, so the
// bundled claude.ai web app renders without any account. Never used by Claudia itself.
import http from 'node:http';

const port = Number(process.env.PORT || 8787);
const log = (...a) => console.log('[mock-gateway]', ...a);

const models = [
  { type: 'model', id: 'claude-sonnet-4-5', display_name: 'Claude Sonnet 4.5', created_at: '2025-09-29T00:00:00Z' },
  { type: 'model', id: 'claude-opus-4-1', display_name: 'Claude Opus 4.1', created_at: '2025-08-05T00:00:00Z' },
];

const reply =
  'Here is a short answer from the **mock gateway** so the chat has something in it.\n\n' +
  '- Themes recolor the page\n- Tabs keep chats open\n\n```js\nconsole.log("hello from Claudia");\n```\n';

function sse(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

http
  .createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', async () => {
      const url = new URL(req.url, 'http://x');
      log(req.method, url.pathname);
      if (req.method === 'GET' && url.pathname.endsWith('/v1/models')) {
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ data: models, has_more: false, first_id: models[0].id, last_id: models.at(-1).id }));
      }
      if (req.method === 'POST' && url.pathname.endsWith('/v1/messages/count_tokens')) {
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ input_tokens: 42 }));
      }
      if (req.method === 'POST' && url.pathname.endsWith('/v1/messages')) {
        let parsed = {};
        try {
          parsed = JSON.parse(body);
        } catch {}
        const model = parsed.model || 'claude-sonnet-4-5';
        // Which tools the app offered the model (local MCP tools show up here).
        const tools = (parsed.tools || []).map((t) => t.name).filter(Boolean);
        console.log(`[mock-gateway] /v1/messages model=${model} tools=${tools.length}: ${tools.join(', ').slice(0, 2000)}`);
        const hit = body.indexOf('claudia_echo');
        if (hit >= 0) console.log(`[mock-gateway] request mentions claudia_echo: …${body.slice(Math.max(0, hit - 160), hit + 120).replace(/\s+/g, ' ')}…`);
        const id = 'msg_mock_' + Date.now();
        if (!parsed.stream) {
          res.writeHead(200, { 'content-type': 'application/json' });
          return res.end(
            JSON.stringify({ id, type: 'message', role: 'assistant', model, content: [{ type: 'text', text: reply }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 40 } }),
          );
        }
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        sse(res, 'message_start', { type: 'message_start', message: { id, type: 'message', role: 'assistant', model, content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 1 } } });
        sse(res, 'content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
        for (const chunk of reply.match(/[\s\S]{1,24}/g)) {
          sse(res, 'content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: chunk } });
          await new Promise((r) => setTimeout(r, 15));
        }
        sse(res, 'content_block_stop', { type: 'content_block_stop', index: 0 });
        sse(res, 'message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 40 } });
        sse(res, 'message_stop', { type: 'message_stop' });
        return res.end();
      }
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ type: 'error', error: { type: 'not_found_error', message: 'mock' } }));
    });
  })
  .listen(port, '127.0.0.1', () => log('listening on', port));
