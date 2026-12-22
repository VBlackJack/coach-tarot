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

const ROOT = path.resolve(__dirname, "..");
// Not versioned, or not ours.
const SKIPPED_DIRS = new Set([".git", ".claude", "local", "node_modules"]);
const SKIPPED_FILES = new Set(["CLAUDE.md"]);
const TEXT_FILE = /(\.(md|js|mjs|json|yml|yaml|css|html|svg|webmanifest|txt)|^\.editorconfig|^\.gitignore|^LICENSE)$/;
const REQUIRED_DIRS = [".github/workflows/", "docs/fr/", "src/locales/fr/", "tests/helpers/"];

// Built from code points so that this file passes its own check.
const FORBIDDEN = [
  { name: "dash or minus sign", remedy: "-", codes: [0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x2015, 0x2212] },
  { name: "typographic quote", remedy: '" or \'', codes: [0x00ab, 0x00bb, 0x2018, 0x2019, 0x201a, 0x201b, 0x201c, 0x201d, 0x201e, 0x201f, 0x2039, 0x203a] },
  { name: "ellipsis character", remedy: "...", codes: [0x2026] },
  { name: "special space", remedy: "a plain space", codes: [0x00a0, 0x2007, 0x2009, 0x200a, 0x202f] },
  { name: "invisible character", remedy: "nothing", codes: [0x200b, 0x200c, 0x200d, 0x2060, 0xfeff] },
  { name: "ligature", remedy: "two letters", codes: [0x0152, 0x0153, 0x00c6, 0x00e6] },
];

// French words written without the accent of their capital, checked in French files only.
const FRENCH_FILE = /(\.fr\.md|^docs\/fr\/.*\.md|^src\/locales\/fr\/.*\.js)$/;
const MISSING_ACCENT = /(?<!\p{L})(A l'|A la |A vous|Etat|Ecart|Echap)/gu;

const rules = new Map(FORBIDDEN.flatMap((rule) => rule.codes.map((code) => [String.fromCodePoint(code), rule])));

function listFiles(relative = "") {
  return fs.readdirSync(path.join(ROOT, relative), { withFileTypes: true }).flatMap((entry) => {
    const child = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      return SKIPPED_DIRS.has(entry.name) ? [] : listFiles(child);
    }
    return TEXT_FILE.test(entry.name) && !SKIPPED_FILES.has(entry.name) ? [child] : [];
  });
}

const files = listFiles();
for (const directory of REQUIRED_DIRS) {
  assert(files.some((file) => file.startsWith(directory)), `the scan should reach ${directory}`);
}

const problems = files.flatMap((file) =>
  fs
    .readFileSync(path.join(ROOT, file), "utf8")
    .split("\n")
    .flatMap((line, index) =>
      [...line]
        .filter((character) => rules.has(character))
        .map((character) => {
          const { name, remedy } = rules.get(character);
          const code = character.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
          return `${file}:${index + 1} ${name} U+${code}, write ${remedy}`;
        })
    )
);

assert.deepStrictEqual(problems, [], `forbidden characters:\n${problems.join("\n")}`);

assert("A vous, Etat, Ecartez".match(MISSING_ACCENT).length === 3 && !"DATA la table".match(MISSING_ACCENT), "accent check");
const frenchFiles = files.filter((file) => FRENCH_FILE.test(file));
assert(frenchFiles.includes("README.fr.md") && frenchFiles.some((file) => file.startsWith("docs/fr/")), "French files should be found");
const unaccented = frenchFiles.flatMap((file) =>
  fs
    .readFileSync(path.join(ROOT, file), "utf8")
    .split("\n")
    .flatMap((line, index) => Array.from(line.matchAll(MISSING_ACCENT), ([word]) => `${file}:${index + 1} "${word.trim()}"`))
);
assert.deepStrictEqual(unaccented, [], `missing accent on a capital:\n${unaccented.join("\n")}`);

console.log("typography.test.js: OK");
