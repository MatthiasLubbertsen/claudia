# Your own plugins

Claudia loads plugins you write (or get from someone you trust) from its plugins folder:

- Windows: `%APPDATA%\Claudia\plugins`
- macOS: `~/Library/Application Support/Claudia/plugins`
- Linux: `~/.config/Claudia/plugins`

Claudia Settings → **Your plugins** lists them, turns them on and off, shows their settings and
says why a folder didn't load. **Open folder** opens the plugins folder; **Reload plugins** reads it
again and reloads Claude (needed after you add, remove or change a plugin).

Like Slick's user plugins, they run **in the page only**: there's no `main.js`, and nothing of
theirs runs in Claude's main process. They still run inside claude.ai with the same access to
the page as Claudia's own plugins, so only add plugins you trust. A new plugin starts turned off.
Safe mode (Restart without plugins) turns them off too.

## Layout

One folder per plugin, the same split as a built-in (`meta.ts` → `plugin.json`, `index.ts` → `index.js`):

```
plugins/
  HelloClaudia/
    plugin.json
    index.js
```

The folder name is the plugin's id (letters, digits, `.`, `-`, `_`). Inside Claudia it becomes
`user:HelloClaudia`, so it never collides with a built-in plugin. Its settings and
`this.api.storage` are kept under that id.

### plugin.json

```json
{
  "name": "Hello Claudia",
  "description": "Says hello when Claude opens.",
  "version": "1.0.0",
  "author": "you",
  "settings": {
    "greeting": { "type": "text", "label": "Greeting", "default": "Hello from your plugin" },
    "seconds": { "type": "number", "label": "Show for (seconds)", "default": 4, "min": 1, "max": 30 }
  },
  "liveSettings": ["greeting"]
}
```

`name` is required. Optional: `description`, `version`, `author`, `note`, `mainWindowOnly`,
`settings`, `liveSettings`. Setting types are the built-ins' (`boolean`, `number`, `text`,
`textarea`, `color`, `select`), except `file`: only built-in plugins can make Claudia serve a
local file. A default has to be one the setting allows. `defaultEnabled` is ignored: user
plugins always start off.

### index.js

Plain JavaScript, CommonJS style. `require('claudia')` is the only import; it gives you
`ClaudiaPlugin`. Export the class with `module.exports` (or `exports.default`).

```js
const { ClaudiaPlugin } = require('claudia');

module.exports = class HelloClaudia extends ClaudiaPlugin {
  start() {
    this.api.toast(this.config.greeting, { timeoutMs: this.config.seconds * 1000 });
    this.api.setStyle('/* your CSS */');
  }
  onSettingsChange(changed) {
    this.log('changed', changed);
  }
};
```

`this.api` is the same `ClaudiaAPI` the built-ins get (`src/shared/Plugin.ts`): `setStyle`,
`onNavigate`, `observe`, `waitFor`, `storage`, `toast`, `signal`, `log`... Everything you register
through it is undone when the plugin stops. `this.api.main.call` has nothing to call, since
there's no main half.

Keep the top level of `index.js` free of side effects: it runs once per page, the first time
the plugin starts, and turning the plugin off only stops the class.

Written in TypeScript, or with packages? Bundle it to one CommonJS file:

```sh
npx esbuild src/index.ts --bundle --format=cjs --platform=browser --external:claudia --outfile=HelloClaudia/index.js
```

If the plugin throws while starting, Claudia shows a short notice and writes the error to its
log (Claudia menu → Open Claudia Logs). The others keep running.
