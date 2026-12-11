// Claudia Settings is built out of Claude's own Settings parts (rows, switches,
// buttons, inputs), so it looks like Claude and follows its theme. The parts are
// copied from whatever Claude's Settings dialog is showing the moment Claudia's
// page opens, so they stay in sync when Claude changes. kit.snapshot.json is what
// they looked like in Claude 19.9903.0, used for any part the dialog isn't showing
// (the Desktop app page has most of them; the Appearance page has the text input).

import snapshot from './kit.snapshot.json';

export type Kit = {
  /** Classes of the scrolling pane, the list of groups, and one titled group. */
  scroll: string;
  outer: string;
  titled: string;
  groupHeader: string; // outerHTML, with the title as {{title}}
  groupBody: string;
  /** A row: text on the left, control on the right. */
  row: string;
  text: string;
  titleWrap: string;
  titleSpan: string;
  desc: string;
  control: string;
  switchHtml: string;
  buttonHtml: string; // the label is {{label}}
  inputHtml: string;
  /** Claude's popup menu (the model selector's): the panel, its scrolling inside, and one item. */
  menu: string;
  menuScroll: string;
  menuItem: string;
};

const clean = (el: Element) => {
  const c = el.cloneNode(true) as Element;
  for (const n of [c, ...c.querySelectorAll('*')]) {
    for (const a of [...n.attributes]) {
      if (/^(id|for|aria-labelledby|aria-describedby|data-base-ui-.*|data-drill-in-opener|data-initial-focus|data-highlighted|data-pressed|data-popup-open)$/.test(a.name)) n.removeAttribute(a.name);
    }
  }
  return c;
};
const cls = (el: Element | null | undefined) => el?.getAttribute('class') ?? '';

/** Reads whatever parts `root` (Claude's Settings dialog) is showing right now. */
export function readKit(root: ParentNode): Partial<Kit> {
  const out: Partial<Kit> = {};
  try {
    const titled = root.querySelector('section[data-settings-section-titled]');
    if (titled) {
      out.titled = cls(titled);
      out.outer = cls(titled.parentElement);
      out.scroll = cls(titled.parentElement?.parentElement);
      const header = titled.querySelector('[data-settings-group-header]');
      if (header) {
        const h = clean(header);
        const title = h.querySelector('[data-settings-group-title]');
        if (title) title.textContent = '{{title}}';
        out.groupHeader = h.outerHTML;
        out.groupBody = cls(header.nextElementSibling);
      }
    }
    const row = [...root.querySelectorAll('[data-settings-row]')].find(
      (r) => r.querySelector(':scope > [data-settings-text]') && r.querySelector(':scope > [data-settings-control]'),
    );
    if (row) {
      const text = row.querySelector(':scope > [data-settings-text]')!;
      out.row = cls(row);
      out.text = cls(text);
      out.titleWrap = cls(text.firstElementChild);
      out.titleSpan = cls(text.firstElementChild?.querySelector('span'));
      out.control = cls(row.querySelector(':scope > [data-settings-control]'));
      const desc = root.querySelector('[data-settings-desc]');
      if (desc) out.desc = cls(desc);
    }
    const sw = root.querySelector('[data-cds="Switch"]');
    if (sw) out.switchHtml = clean(sw).outerHTML;
    const btn = [...root.querySelectorAll('button[data-cds="Button"]')].find(
      (b) => !b.hasAttribute('data-cds-icon-only') && !b.hasAttribute('aria-haspopup') && !b.querySelector('[data-cds="Icon"]') && (b.textContent ?? '').trim() && b.querySelector('[data-cds-part="paint"]'),
    );
    if (btn) {
      const b = clean(btn);
      const label = [...b.querySelectorAll('span')].reverse().find((s) => !s.children.length && s.textContent?.trim());
      if (label) label.textContent = '{{label}}';
      out.buttonHtml = b.outerHTML;
    }
    const input = root.querySelector('input[data-cds="TextInput"]');
    if (input) {
      const i = clean(input);
      i.removeAttribute('value');
      i.removeAttribute('placeholder');
      i.removeAttribute('aria-label');
      out.inputHtml = i.outerHTML;
    }
  } catch {
    // Claude changed its markup: whatever wasn't read falls back to the snapshot.
  }
  return out;
}

const fresh: Partial<Kit> = {};

/** The kit: snapshot first, then everything seen live (kept for later, in case the dialog shows other parts). */
export function currentKit(root?: ParentNode | null): Kit {
  if (root) {
    const live = readKit(root);
    // Another Settings page (Account, the Code view's...) can be nested differently: never let it replace the layout classes.
    if (live.scroll && !/overflow-y-auto/.test(live.scroll)) delete live.scroll;
    if (live.outer && !/\bflex\b/.test(live.outer)) delete live.outer;
    for (const [k, v] of Object.entries(live)) if (v) (fresh as Record<string, string>)[k] = v;
  }
  return { ...(snapshot as Kit), ...fresh };
}

const tpl = document.createElement('template');
export function fromHtml<T extends Element = HTMLElement>(html: string, vars: Record<string, string> = {}): T {
  tpl.innerHTML = html.trim();
  const el = tpl.content.firstElementChild!.cloneNode(true) as T;
  for (const [k, v] of Object.entries(vars)) {
    const mark = `{{${k}}}`;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeValue?.includes(mark)) n.nodeValue = n.nodeValue.replace(mark, v);
  }
  return el;
}
