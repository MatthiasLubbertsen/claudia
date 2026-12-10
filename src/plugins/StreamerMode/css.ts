// What to blur. Claude Desktop's layout ("dframe") first, plain claude.ai links as a fallback.

export const ROOT_CLASS = 'claudia-streamer';

export const TITLE_SELECTORS = [
  // Sidebar chat and project rows (the nav rows at the top are left alone).
  '[data-testid="sidebar"] div.hit-row:not([data-testid="nav-pin-rows"] *) [data-cds="OverflowTooltip"]',
  // Title above the conversation.
  '[data-testid="session-title-split"] h2',
  '#cowork-title-slot h2',
  // Search (Ctrl+K) results and the "View all" chats table.
  '#command-palette-results [role="option"]',
  'table[data-cds="Table"] tbody td',
  // Claudia's own tab bar.
  '[data-claudia-tabs] .ct-label',
  // claude.ai's web layout: chat and project links.
  'a[href*="/chat/"]',
  'a[href*="/project/"]',
];

export const ACCOUNT_SELECTORS = ['[data-testid="user-menu-button"]'];

export const MESSAGE_SELECTORS = ['[role="feed"] [data-testid="transcript-row"]', '[data-testid="user-message"]'];

export function streamerCss(o: { titles: boolean; account: boolean; messages: boolean; blur: number }): string {
  const sel = [
    ...(o.titles ? TITLE_SELECTORS : []),
    ...(o.account ? ACCOUNT_SELECTORS : []),
    ...(o.messages ? MESSAGE_SELECTORS : []),
  ];
  if (!sel.length) return '';
  const px = Math.min(20, Math.max(2, Number(o.blur) || 6));
  const root = `html.${ROOT_CLASS}`;
  return `${sel.map((s) => `${root} ${s}`).join(',\n')} {\n  filter: blur(${px}px) !important;\n}\n`;
}
