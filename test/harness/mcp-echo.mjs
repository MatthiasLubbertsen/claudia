#!/usr/bin/env node
// Smallest useful MCP server (stdio, JSON-RPC per line) for checking that local
// MCP servers still work under Claudia. One tool: claudia_echo.
import readline from 'node:readline';

const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
process.stderr.write('[mcp-echo] started\n');

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }
  if (req.id === undefined) return; // notifications
  switch (req.method) {
    case 'initialize':
      return send({
        jsonrpc: '2.0',
        id: req.id,
        result: {
          protocolVersion: req.params?.protocolVersion ?? '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'claudia-echo', version: '1.0.0' },
        },
      });
    case 'tools/list':
      process.stderr.write('[mcp-echo] tools/list\n');
      return send({
        jsonrpc: '2.0',
        id: req.id,
        result: {
          tools: [
            {
              name: 'claudia_echo',
              description: 'Echoes the text back (Claudia MCP check).',
              inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
            },
          ],
        },
      });
    case 'tools/call':
      return send({ jsonrpc: '2.0', id: req.id, result: { content: [{ type: 'text', text: `echo: ${req.params?.arguments?.text ?? ''}` }] } });
    case 'ping':
      return send({ jsonrpc: '2.0', id: req.id, result: {} });
    default:
      return send({ jsonrpc: '2.0', id: req.id, error: { code: -32601, message: `no ${req.method}` } });
  }
});
