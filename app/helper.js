"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/helper/index.ts
var import_node_module = require("node:module");

// src/shared/nativeRedirect.ts
var import_node_child_process = __toESM(require("node:child_process"));
var import_node_fs = __toESM(require("node:fs"));
var import_node_path = __toESM(require("node:path"));
function pathInside(root, file2, p = import_node_path.default) {
  const plain = p.resolve(file2.replace(/^\\\\\?\\(?!UNC\\)/i, ""));
  const base = p.resolve(root) + p.sep;
  return plain.toLowerCase().startsWith(base.toLowerCase()) ? plain.slice(base.length) : null;
}
function redirectNatives({ resources, mirror }) {
  const map = (file2) => {
    if (typeof file2 !== "string") return file2;
    const relative = pathInside(resources, file2);
    if (relative === null) return file2;
    const candidate = import_node_path.default.join(mirror, relative);
    return import_node_fs.default.existsSync(candidate) ? candidate : file2;
  };
  const dlopen = process.dlopen;
  process.dlopen = function claudiaDlopen(module2, filename, flags) {
    const mapped = map(filename);
    return flags === void 0 ? dlopen.call(this, module2, mapped) : dlopen.call(this, module2, mapped, flags);
  };
  const cp = import_node_child_process.default;
  for (const fn of ["spawn", "spawnSync", "execFile", "execFileSync"]) {
    const orig = cp[fn];
    cp[fn] = function(file2, ...rest) {
      return orig.call(this, typeof file2 === "string" ? map(file2) : file2, ...rest);
    };
  }
}

// src/helper/index.ts
var [copy, file, ...args] = process.argv.slice(2);
process.argv.splice(1, process.argv.length - 1, file, ...args);
try {
  redirectNatives(JSON.parse(copy));
} catch (e) {
  console.error("Claudia could not redirect native modules:", e);
}
(0, import_node_module.createRequire)(file)(file);
