/*
 * Copyright 2026 Julien Bombled
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { loadApp, ROOT } = require("./helpers/load-app");

const SOURCE_DIR = "src";
const LOCALE_DIR = "src/locales/";
const NAMESPACES = ["common", "game", "coach", "content", "pages", "table"];
// Literals that look like French text but are not shown to anybody, keyed by file.
const ALLOWED_TEXTS = {
  // Errors thrown at load time for developers, never rendered.
  "src/core/i18n.js": ["Duplicate message key: \u0001"],
  "src/ui/registry.js": ["Duplicate action: \u0001"],
};
// Sentences starting with {player} whose callers never pass the seat of the user.
const ALLOWED_PLAYER_STARTS = new Set([
  "game.dog.revealed",
  "game.discard.opponentDone.partner",
  "game.discard.opponentDone.defense",
  "pages.resumeText.otherTurn",
  "pages.drill.bidding.previous",
  "table.status.bidding",
  "table.status.calling",
  "table.status.takes",
  "table.status.playing",
]);
// Followed by a word, the player is the subject of a sentence; a label such as "{player} : ..." is fine.
const PLAYER_SUBJECT = /^\{player\} \p{L}/u;
// ":" without a space before it: URLs and times.
const ALLOWED_COLONS = /:\/\/|\d:\d/g;

const ACCENTED = /[À-ÖØ-öø-ÿ]/;
const TWO_WORDS = /(?:^|[\s"(])\p{L}{2,}'?\p{L}* \p{L}{2,}(?=$|[\s".,:;!?)])/u;
const TEXT_NODE = />[^<>]*?\p{L}{3,}[^<>]*</u;
const TEXT_ATTRIBUTE = /\b(?:aria-label|aria-description|title|placeholder|alt)="[^"\u0001]*\p{L}{3,}/u;
// Lists of class names, CSS values and selectors are written in lower case with hyphens.
const CODE_LIKE = /^[\s\u0001]*(?:[a-z0-9_-]*[-_][a-z0-9_-]*|[\u0001.#[\]=:>~*+(),%0-9-]+)(?:\s|$)/;

const HOLE = "\u0001";
const REGEX_PREFIX = /(?:^|[=(,:;!&|?{}[+\-*%<>~^]|\b(?:return|typeof|case|in|of))\s*$/;

// Every string and template literal of a script, with `\u0001` in place of the interpolations.
function extractLiterals(source) {
  const literals = [];
  let index = 0;
  let code = "";

  const skipTo = (end) => {
    const found = source.indexOf(end, index + 2);
    index = found === -1 ? source.length : found + end.length;
  };

  function readQuoted(quote) {
    const start = index;
    let value = "";
    index += 1;
    while (index < source.length && source[index] !== quote) {
      if (source[index] === "\\") {
        value += source[index + 1];
        index += 2;
      } else if (quote === "`" && source.startsWith("${", index)) {
        index += 2;
        readCode("}");
        value += HOLE;
      } else {
        value += source[index];
        index += 1;
      }
    }
    index += 1;
    literals.push({ value, line: source.slice(0, start).split("\n").length });
  }

  function readRegex() {
    let inClass = false;
    for (index += 1; index < source.length; index += 1) {
      const character = source[index];
      if (character === "\\") {
        index += 1;
      } else if (character === "[") {
        inClass = true;
      } else if (character === "]") {
        inClass = false;
      } else if (character === "/" && !inClass) {
        index += 1;
        return;
      }
    }
  }

  function readCode(closing) {
    let depth = 0;
    while (index < source.length) {
      const character = source[index];
      if (source.startsWith("//", index)) {
        skipTo("\n");
      } else if (source.startsWith("/*", index)) {
        skipTo("*/");
      } else if (character === '"' || character === "'" || character === "`") {
        readQuoted(character);
        code += '"" ';
      } else if (character === "/" && REGEX_PREFIX.test(code.slice(-20))) {
        readRegex();
        code += "0 ";
      } else if (character === closing && depth === 0) {
        index += 1;
        return;
      } else {
        depth += character === "{" ? 1 : character === "}" ? -1 : 0;
        code += character;
        index += 1;
      }
    }
  }

  readCode(null);
  return literals;
}

function looksLikeText(value) {
  if (ACCENTED.test(value) || TEXT_NODE.test(value) || TEXT_ATTRIBUTE.test(value)) {
    return true;
  }
  const outsideMarkup = value.replace(/<[^<>]*>/g, "\n").replace(/\b[\w-]+="[^"]*"?/g, "\n");
  return outsideMarkup.split("\n").some((part) => !CODE_LIKE.test(part) && TWO_WORDS.test(part));
}

function listScripts(relative) {
  return fs.readdirSync(path.join(ROOT, relative), { withFileTypes: true }).flatMap((entry) => {
    const child = `${relative}/${entry.name}`;
    if (entry.isDirectory()) {
      return listScripts(child);
    }
    return entry.name.endsWith(".js") ? [child] : [];
  });
}

const sources = listScripts(SOURCE_DIR)
  .filter((file) => !file.startsWith(LOCALE_DIR))
  .map((file) => ({ file, literals: extractLiterals(fs.readFileSync(path.join(ROOT, file), "utf8")) }));
assert(sources.some(({ file }) => file.startsWith("src/ui/")), "the scan should reach subdirectories");
assert(listScripts(SOURCE_DIR).some((file) => file.startsWith(`${LOCALE_DIR}fr/`)), "locale files should be found");

// Self-check of the extractor and of the detection.
assert.deepStrictEqual(
  extractLiterals('a = /"x/; // "no"\nb = `p ${c ? "q" : `r`} s`;').map((literal) => literal.value),
  ["q", "r", `p ${HOLE} s`]
);
assert(["Annuler la donne", "<b>Annuler</b>", "Privé", 'aria-label="Fermer"'].every(looksLikeText));
assert(!["primary is-blocked", '<div class="card red">', "set-side-panel", "0 0 10px"].some(looksLikeText));

const sandbox = loadApp();
const messages = new Map();
(function collect(branch, prefix) {
  for (const [key, value] of Object.entries(branch)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      messages.set(fullKey, [value]);
    } else if (typeof value.one === "string" && typeof value.other === "string") {
      messages.set(fullKey, [value.one, value.other]);
    } else {
      collect(value, fullKey);
    }
  }
})(vm.runInContext("LOCALES.fr", sandbox), "");
assert(messages.size > 0, "messages should be loaded");

const hardcoded = sources.flatMap(({ file, literals }) =>
  literals
    .filter(({ value }) => value !== "use strict" && looksLikeText(value) && !(ALLOWED_TEXTS[file] || []).includes(value))
    .map(({ value, line }) => `${file}:${line} ${JSON.stringify(value.replaceAll(HOLE, "${}").trim().slice(0, 90))}`)
);

// Keys: written in full, or as a template starting with a namespace.
const namespaced = new RegExp(`^(?:${NAMESPACES.join("|")})\\.[\\w.${HOLE}-]+$`);
const references = sources.flatMap(({ file, literals }) =>
  literals.filter(({ value }) => namespaced.test(value)).map(({ value, line }) => ({ file, line, value }))
);
const patterns = references.map(({ value }) => new RegExp(`^${value.split(HOLE).map((part) => part.replace(/\./g, "\\.")).join("[\\w-]+")}$`));
const isUsed = (key) => patterns.some((pattern) => pattern.test(key));
// A seat message is referenced by its parent key, `tSeat` adds the variant.
const unused = [...messages.keys()].filter((key) => !isUsed(key) && !(/\.(you|other)$/.test(key) && isUsed(key.replace(/\.\w+$/, ""))));

const branches = new Set([...messages.keys()].flatMap((key) => key.split(".").map((part, index, parts) => parts.slice(0, index).join("."))));
const unknown = references
  .filter((reference, index) => ![...messages.keys(), ...branches].some((key) => patterns[index].test(key)))
  .map(({ file, line, value }) => `${file}:${line} ${value.replaceAll(HOLE, "${}")}`);

const localeProblems = [...messages].flatMap(([key, variants]) =>
  variants.flatMap((text) => {
    const found = [];
    if (text.includes("(s)")) {
      found.push(`${key}: "(s)" instead of a plural message`);
    }
    if (/[^ ]:|^:/.test(text.replace(ALLOWED_COLONS, ""))) {
      found.push(`${key}: no space before ":" in ${JSON.stringify(text)}`);
    }
    const seatVariant = key.endsWith(".other") && messages.has(key.replace(/other$/, "you"));
    if (PLAYER_SUBJECT.test(text) && !seatVariant && !ALLOWED_PLAYER_STARTS.has(key)) {
      found.push(`${key}: starts with {player}, which can be "Vous"`);
    }
    return found;
  })
);

const report = [
  ["French text outside the locale files", hardcoded],
  ["keys nothing uses", unused],
  ["keys that do not exist", unknown],
  ["locale wording", localeProblems],
]
  .filter(([, items]) => items.length > 0)
  .map(([title, items]) => `${title} (${items.length}):\n${items.join("\n")}`)
  .join("\n\n");
assert(report === "", `\n${report}`);

console.log("texts.test.js: OK");
