import { realpathSync } from "node:fs";
import { dirname, posix, resolve, win32 } from "node:path";

const ID = /(?<![0-9a-z])(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32})(?![0-9a-z])/gi;
const UPWARD = /(?:\.\.[\\/])+[^\s"'`)<>\]]*/g;
const NOT_THE_END = "(?![\\p{L}\\p{N}_-]|\\.[\\p{L}\\p{N}])";
export const SECRET = /\b(?:ntn_[A-Za-z0-9]{40,}|secret_[A-Za-z0-9]{43})\b/;

export const shown = (text) => String(text).replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, (each) => `\\u${each.codePointAt(0).toString(16).padStart(4, "0")}`);
export const plain = (id) => id.replaceAll("-", "").toLowerCase();

export class Refused extends Error {
  constructor(why, lines = []) {
    super([`REFUSED: ${why}`, ...lines.map((line) => `  - ${line}`)].join("\n"));
    this.name = "Refused";
    this.why = why;
    this.lines = lines;
  }
}

function inTheFormOf(given, id) {
  const shaped = given.includes("-") ? id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5") : id;
  return /[A-F]/.test(given) && !/[a-f]/.test(given) ? shaped.toUpperCase() : shaped;
}

export function withIds(text, replacementOf) {
  return text.replace(ID, (given) => {
    const id = replacementOf(plain(given)) ?? plain(given);
    return id === plain(given) ? given : inTheFormOf(given, id);
  });
}

function unescaped(text) {
  const character = (code) => code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
  let before = text.replaceAll("\0", "");
  for (let round = 0; round < 3; round += 1) {
    const after = before
      .replace(/(?:%[0-9a-f]{2})+/gi, (bytes) => Buffer.from(bytes.replaceAll("%", ""), "hex").toString("utf8"))
      .replace(/\\u([0-9a-f]{4})/gi, (_, code) => character(Number.parseInt(code, 16)))
      .replace(/&#x([0-9a-f]{1,6});/gi, (_, code) => character(Number.parseInt(code, 16)))
      .replace(/&#(\d{1,7});/g, (_, code) => character(Number(code)));
    if (after === before) break;
    before = after;
  }
  return before;
}

export function idAnyhow(text, ids) {
  const joined = unescaped(text).toLowerCase().replace(/[^0-9a-z]/g, "");
  for (const [run] of joined.matchAll(/[0-9a-f]{32,}/g)) {
    for (let at = 0; at + 32 <= run.length; at += 1) if (ids.has(run.slice(at, at + 32))) return run.slice(at, at + 32);
  }
  return null;
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const slashed = (path) => path.replaceAll("\\", "/").replace(/\/{2,}/g, "/");

export function pathsOf(roots, homes) {
  const all = new Set();
  for (const root of roots) {
    all.add(root);
    for (const home of homes) {
      if (!slashed(root).toLowerCase().startsWith(`${slashed(home).toLowerCase()}/`)) continue;
      const rest = root.slice(home.length);
      for (const short of ["~", `~${home.split(/[\\/]/).at(-1)}`, "$HOME", "${HOME}", "%USERPROFILE%", "$env:USERPROFILE"]) all.add(`${short}${rest}`);
    }
  }
  return [...all].sort((a, b) => b.length - a.length);
}

export function withPaths(text, paths, copy) {
  let out = text;
  for (const path of paths) {
    for (const [form, instead] of [[JSON.stringify(path).slice(1, -1), JSON.stringify(copy).slice(1, -1)], [path, copy], [slashed(path), slashed(copy)], [encodeURI(slashed(path)), encodeURI(slashed(copy))]]) {
      out = out.replace(new RegExp(`${escaped(form)}${NOT_THE_END}`, "giu"), () => instead);
    }
  }
  return out;
}

function collapsed(path) {
  let before = path.replace(/\/{2,}/g, "/");
  for (let after; ; before = after) {
    after = before.replace(/\/\.(?=\/)/g, "").replace(/\/(?!\.\.\/)[^/\n]+\/\.\.(?=\/)/g, "");
    if (after === before) return before;
  }
}

const withoutQuotes = (text) => text.replace(/\\(?:\r?\n)?/g, "").replace(/["'`]/g, "");
const spellings = (text) => {
  const plainly = unescaped(text).normalize("NFC");
  return [collapsed(slashed(plainly)), collapsed(withoutQuotes(plainly))];
};

export function pathAnyhow(text, paths) {
  const [flat, bare] = spellings(text);
  return paths.find((path) => spellings(path).some((form) => { const wanted = new RegExp(`${escaped(form)}${NOT_THE_END}`, "iu"); return wanted.test(flat) || wanted.test(bare); })) ?? null;
}

const NAMED_PLACE = /(?:~|\$HOME|\$\{HOME\})?\/[^\s<>()[\]|;&*,"'`]+/g;

export function linkAnyhow(text, { roots, home, met = new Map() }) {
  for (const spelled of spellings(text)) for (const [given] of spelled.matchAll(NAMED_PLACE)) {
    if (!met.has(given)) met.set(given, leadsInto(given.replace(/^(?:~|\$HOME|\$\{HOME\})/, () => home), roots));
    if (met.get(given)) return given;
  }
  return null;
}

function leadsInto(path, roots) {
  for (let at = resolve(path); at !== dirname(at); at = dirname(at)) {
    let real;
    try { real = realpathSync.native(at); } catch { continue; }
    return roots.some((root) => isWithin(root, real));
  }
  return false;
}

const HOST_AND_PATH = [/^[a-z][a-z0-9+.-]*:\/\/(?:[^/@]*@)?([^/:]+)(?::\d+)?\/+(.+)$/i, /^(?:[^/@]*@)?([^/:]+):\/*(.+)$/];

export function addressPattern(address) {
  const found = HOST_AND_PATH.map((shape) => shape.exec(address)).find(Boolean);
  if (!found) throw new Refused("the original's Git has a remote whose address this tool can't read");
  const place = found[2].replace(/\/+$/, "").replace(/\.git$/i, "");
  return new RegExp(`(?:[a-z][a-z0-9+.-]*://)?(?:[^\\s/@"'\`<>()]*@)?${escaped(found[1])}(?::\\d+)?[:/]+${escaped(place)}(?:\\.git)?(?![\\w-]|\\.\\w)/?`, "gi");
}

export const addressAnyhow = (text, addresses) => addresses.find((address) => spellings(text).some((spelled) => addressPattern(address).test(spelled))) ?? null;

export const isWithin = (folder, path) => {
  const [outer, inner] = [folder, path].map((each) => slashed(resolve(each)).toLowerCase().replace(/\/$/, ""));
  return inner === outer || inner.startsWith(`${outer}/`);
};

export function climbsInto(text, folders, roots) {
  for (const [path] of text.matchAll(UPWARD)) {
    if (folders.some((folder) => roots.some((root) => isWithin(root, resolve(folder, path.replaceAll("\\", "/")))))) return path;
  }
  return null;
}

export const leadsOutside = (value) => value.startsWith("~") || value.startsWith("$") || value.startsWith("file:") || posix.isAbsolute(value) || win32.isAbsolute(value);
