// Tiny corner notices. Styled with claude.ai's own tokens so they follow the theme.

let host: HTMLDivElement | null = null;

function ensureHost(): HTMLDivElement {
  if (host?.isConnected) return host;
  host = document.createElement('div');
  host.setAttribute('data-claudia', 'toasts');
  Object.assign(host.style, {
    position: 'fixed',
    right: '16px',
    bottom: '16px',
    zIndex: '2147483646',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    alignItems: 'flex-end',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  (document.body ?? document.documentElement).appendChild(host);
  return host;
}

export type ToastHandle = (() => void) & { update(text: string): void };

export function showToast(
  text: string,
  opts: { timeoutMs?: number; action?: { label: string; run: () => void } } = {},
): ToastHandle {
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  Object.assign(el.style, {
    pointerEvents: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    maxWidth: '420px',
    padding: '10px 14px',
    borderRadius: '10px',
    font: '13px/1.4 var(--cds-font-sans, system-ui, sans-serif)',
    color: 'var(--cds-text-primary, #222)',
    background: 'var(--cds-surface-popover, var(--cds-surface-2, #fff))',
    border: '1px solid var(--cds-border-strong, rgba(0,0,0,.2))',
    boxShadow: '0 6px 24px rgba(0,0,0,.18)',
  } satisfies Partial<CSSStyleDeclaration>);
  const label = document.createElement('span');
  label.textContent = text;
  el.appendChild(label);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const close = () => {
    if (timer) clearTimeout(timer);
    el.remove();
  };
  if (opts.action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = opts.action.label;
    Object.assign(btn.style, {
      font: 'inherit',
      fontWeight: '600',
      padding: '4px 10px',
      borderRadius: '6px',
      border: '1px solid var(--cds-border-strong, rgba(0,0,0,.2))',
      background: 'transparent',
      color: 'inherit',
      cursor: 'pointer',
    } satisfies Partial<CSSStyleDeclaration>);
    btn.addEventListener('click', () => {
      close();
      opts.action!.run();
    });
    el.appendChild(btn);
  }
  ensureHost().appendChild(el);
  if (opts.timeoutMs !== 0) timer = setTimeout(close, opts.timeoutMs ?? 4000);
  return Object.assign(close, { update: (t: string) => void (label.textContent = t) });
}
