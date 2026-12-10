// A fake GitHub for testing Claudia's updater end to end, serving real commits from a
// local git repository. Only the few endpoints the updater uses.
//   node mock-github.mjs <git-dir> <config.json> [port=8899]
// config.json (re-read on every request, so a test can change it between runs):
//   { "release": "v0.2.0" | null,
//     "refs": { "main": "<sha or ref>", "v0.2.0": "<sha or ref>" },
//     "pulls": { "12": { "ref": "<sha or ref>", "title": "…", "author": "…", "state": "open" } } }
// Point Claudia at it with CLAUDIA_UPDATE_API=http://127.0.0.1:8899 and
// CLAUDIA_UPDATE_RAW=http://127.0.0.1:8899/raw.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';

const [gitDir, configFile, port = '8899'] = process.argv.slice(2);
const git = (...args) => execFileSync('git', ['-C', gitDir, ...args], { maxBuffer: 64 << 20 });
const config = () => JSON.parse(fs.readFileSync(configFile, 'utf8'));
const resolve = (ref) => {
  try {
    return git('rev-parse', '--verify', `${ref}^{commit}`).toString().trim();
  } catch {
    return null;
  }
};

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const send = (status, body, type = 'application/json') => {
      res.writeHead(status, { 'content-type': type });
      res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    console.log(req.method, url.pathname + url.search);
    try {
      const raw = /^\/raw\/[^/]+\/[^/]+\/([0-9a-f]{40})\/(.+)$/.exec(url.pathname);
      if (raw) {
        try {
          return send(200, git('show', `${raw[1]}:${decodeURIComponent(raw[2])}`), 'application/octet-stream');
        } catch {
          return send(404, 'not found', 'text/plain');
        }
      }
      const m = /^\/repos\/[^/]+\/[^/]+(\/.*)$/.exec(url.pathname);
      const p = m?.[1] ?? '';
      const c = config();
      if (p === '/releases/latest') return c.release ? send(200, { tag_name: c.release, html_url: `https://github.com/x/releases/${c.release}` }) : send(404, { message: 'Not Found' });
      let r = /^\/commits\/(.+)$/.exec(p);
      if (r) {
        const name = decodeURIComponent(r[1]);
        const sha = resolve(c.refs?.[name] ?? name);
        if (!sha) return send(404, { message: 'No commit found' });
        return send(200, { sha, commit: { message: git('log', '-1', '--format=%B', sha).toString(), committer: { date: '2026-12-10T00:00:00Z' } } });
      }
      r = /^\/pulls\/(\d+)$/.exec(p);
      if (r) {
        const pr = c.pulls?.[r[1]];
        const sha = pr && resolve(pr.ref);
        if (!sha) return send(404, { message: 'Not Found' });
        return send(200, {
          number: Number(r[1]),
          title: pr.title,
          user: { login: pr.author },
          state: pr.state === 'merged' ? 'closed' : pr.state,
          merged_at: pr.state === 'merged' ? '2026-12-10T00:00:00Z' : null,
          head: { sha },
          html_url: `https://github.com/x/pull/${r[1]}`,
        });
      }
      r = /^\/git\/trees\/([0-9a-f]{40})$/.exec(p);
      if (r) {
        const tree = git('ls-tree', '-r', '-l', '--full-tree', r[1])
          .toString()
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((line) => {
            const [meta, path] = line.split('\t');
            const [mode, type, sha, size] = meta.split(/\s+/);
            return { path, mode, type, sha, size: Number(size) || 0 };
          });
        return send(200, { sha: r[1], tree, truncated: false });
      }
      return send(404, { message: 'Not Found' });
    } catch (e) {
      return send(500, { message: String(e) });
    }
  })
  .listen(Number(port), '127.0.0.1', () => console.log(`fake GitHub on http://127.0.0.1:${port} serving ${gitDir}`));
