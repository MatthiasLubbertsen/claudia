// Page half: adds "Open in New Window" to Claude's own right-click menu on
// sidebar chats (those are buttons, so the native link menu never shows there).

import { ClaudiaPlugin } from '../../shared/Plugin.ts';
import { addRowMenuItems } from '../../renderer/sidebarRows.ts';

/** Only claude.ai chats and projects can live in a plain extra window. */
export function windowPath(origin: string, path: string): string | null {
  return origin === 'https://claude.ai' && /^\/(?:chat|project)\/[A-Za-z0-9-]{8,}$/.test(path) ? path : null;
}

export default class OpenInNewWindow extends ClaudiaPlugin {
  start() {
    addRowMenuItems(this.api, 'OpenInNewWindow', (row) => {
      const path = windowPath(location.origin, row.path);
      if (!path) return [];
      return [
        {
          label: 'Open in New Window',
          run: () => {
            void this.api.main.call<boolean>('open', path).then((ok) => {
              if (!ok) this.api.toast('Claudia couldn’t open that chat in a new window.');
            });
          },
        },
      ];
    });
  }
}
