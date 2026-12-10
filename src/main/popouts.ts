// Extra claude.ai windows Claudia opened itself (not Claude's main window).
// Plugins marked mainWindowOnly don't run in them.

const set = new WeakSet<Electron.WebContents>();

export const popouts = {
  add(contents: Electron.WebContents) {
    set.add(contents);
  },
  has(contents: Electron.WebContents) {
    return set.has(contents);
  },
};
