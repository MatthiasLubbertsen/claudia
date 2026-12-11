// Page side of user plugins (see src/main/userPlugins.ts). Their index.js arrives
// wrapped in a call to window.__claudiaUserDefine(id, factory); this takes it only
// for an id it is loading right now and turns the factory into a plugin class.

import { ClaudiaPlugin, type PluginClass } from '../shared/Plugin.ts';

export type Factory = (module: { exports: any }, exports: any, require: (name: string) => unknown) => void;

const host = Object.freeze({ __esModule: true, ClaudiaPlugin, default: ClaudiaPlugin });

/** Runs one factory with require('claudia') as its only import, and returns its plugin class. */
export function classFrom(factory: Factory): PluginClass {
  const module = { exports: {} as any };
  factory(module, module.exports, (name) => {
    if (name === 'claudia') return host;
    throw new Error(`user plugins can only require('claudia'), not ${JSON.stringify(name)}`);
  });
  const mod = module.exports;
  const C = mod && typeof mod === 'object' && 'default' in mod ? mod.default : mod;
  if (typeof C !== 'function' || typeof C.prototype?.start !== 'function') {
    throw new Error('index.js has to export a plugin class (module.exports = class extends ClaudiaPlugin { start() {…} })');
  }
  return C as PluginClass;
}

type Pending = { resolve(c: PluginClass): void; reject(e: unknown): void };

/** Installs window.__claudiaUserDefine and returns a loader that caches each class per page. */
export function userPluginLoader(target: any, run: (id: string) => Promise<void>) {
  const pending = new Map<string, Pending>();
  const loaded = new Map<string, Promise<PluginClass>>();
  Object.defineProperty(target, '__claudiaUserDefine', {
    value: (id: unknown, factory: unknown) => {
      const p = typeof id === 'string' ? pending.get(id) : undefined;
      if (!p || typeof factory !== 'function') return;
      pending.delete(id as string);
      try {
        p.resolve(classFrom(factory as Factory));
      } catch (e) {
        p.reject(e);
      }
    },
    writable: false,
    configurable: false,
  });
  return function load(id: string): Promise<PluginClass> {
    let promise = loaded.get(id);
    if (promise) return promise;
    promise = new Promise<PluginClass>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      run(id).then(
        () => {
          // The code ran but never registered (an early return, or it isn't a Claudia plugin).
          if (pending.get(id)?.resolve === resolve) {
            pending.delete(id);
            reject(new Error("index.js ran but didn't register a plugin"));
          }
        },
        (e) => {
          pending.delete(id);
          reject(e);
        },
      );
    });
    loaded.set(id, promise);
    // A broken file can be fixed and turned on again without reloading.
    promise.catch(() => loaded.delete(id));
    return promise;
  };
}
