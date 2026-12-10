// Tabs' privileged half:
// - switches chats with Claude's own in-page navigation (the message Claude's
//   main process sends for claude:// links), so nothing reloads and local MCP
//   servers stay attached;
// - adds "Open in Claudia Tab" to the right-click menu of chat links;
// - turns Ctrl/Cmd+W into "close tab" while more than one tab is open.

import fs from 'node:fs';
import path from 'node:path';
import type { MainCtx, MainPlugin } from '../../shared/Plugin.ts';
import { tabPath } from './tabs.ts';

let channel: string | null | undefined;

/**
 * The IPC channel Claude's page listens on for "go to this path". Claude
 * generates it per build, so read it from Claude's main-window preload:
 *   Y="$eipc_message$_<uuid>_$_claude.web_$_" ... Y+"Navigation_$_navigate"
 */
export function findNavigateChannel(src: string): string | null {
  const use = /([A-Za-z_$][\w$]*)\+"Navigation_\$_navigate"/.exec(src);
  const prefixes = [...src.matchAll(/([A-Za-z_$][\w$]*)="(\$eipc_message\$_[0-9a-f-]{36}_\$_claude\.web_\$_)"/g)];
  const named = use ? prefixes.find((m) => m[1] === use[1]) : undefined;
  const prefix = (named ?? prefixes[0])?.[2];
  return prefix && use ? `${prefix}Navigation_$_navigate` : null;
}

function navigateChannel(ctx: MainCtx): string | null {
  if (channel !== undefined) return channel;
  try {
    const file = path.join(process.resourcesPath, 'app.asar', '.vite', 'build', 'mainView.js');
    channel = findNavigateChannel(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    ctx.log('could not read Claude’s preload:', e);
    channel = null;
  }
  ctx.log(channel ? 'in-page navigation found' : 'in-page navigation not found; tabs will reload the page');
  return channel;
}

/** Same-origin chat link → its tab path. */
function linkTab(link: string, contents: Electron.WebContents): string | null {
  try {
    const url = new URL(link);
    if (url.origin !== new URL(contents.getURL()).origin) return null;
    return tabPath(url.pathname);
  } catch {
    return null;
  }
}

const closeKeys = new Map<Electron.WebContents, () => void>();

function stopCloseKey(contents: Electron.WebContents) {
  closeKeys.get(contents)?.();
  closeKeys.delete(contents);
}

export default {
  id: 'Tabs',
  ready() {
    return () => {
      for (const c of [...closeKeys.keys()]) stopCloseKey(c);
    };
  },
  contextMenu(ctx, params, contents) {
    if (!ctx.isClaudePage(contents) || !params.linkURL) return [];
    const p = linkTab(params.linkURL, contents);
    if (!p) return [];
    const title = (params.linkText || '').trim().slice(0, 200);
    return [
      { label: 'Open in Claudia Tab', click: () => ctx.emitTo(contents, 'open-tab', { path: p, title, focus: false }) },
    ];
  },
  rpc: {
    /** Go to `path` in the sending page without reloading. False if that isn't possible. */
    navigate(ctx, [target], sender) {
      if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//') || target.length > 600) return false;
      const ch = navigateChannel(ctx);
      if (!ch) return false;
      sender.send(ch, target);
      return true;
    },
    /** Ctrl/Cmd+W closes the selected tab instead of the window while `on`. */
    closeShortcut(ctx, [on], sender) {
      if (on !== true) return stopCloseKey(sender);
      if (closeKeys.has(sender)) return;
      const onInput = (event: Electron.Event, input: Electron.Input) => {
        if (input.type !== 'keyDown' || input.key.toLowerCase() !== 'w') return;
        const mod = process.platform === 'darwin' ? input.meta && !input.control : input.control && !input.meta;
        if (!mod || input.alt || input.shift) return;
        event.preventDefault();
        if (!input.isAutoRepeat) ctx.emitTo(sender, 'close-tab');
      };
      const gone = () => stopCloseKey(sender);
      sender.on('before-input-event', onInput);
      sender.once('destroyed', gone);
      closeKeys.set(sender, () => {
        sender.removeListener('before-input-event', onInput);
        sender.removeListener('destroyed', gone);
      });
    },
  },
} satisfies MainPlugin;
