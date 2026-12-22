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
const DOCS_DIR = "docs";
const FRENCH_DIR = "docs/fr";
const README = "README.md";
const FRENCH_README = "README.fr.md";
// English only by rule: release history is not translated.
const ENGLISH_ONLY = "CHANGELOG.md";
const LINK = /!?\[[^\]]*\]\(([^)\s]+)\)/g;
// Images sized with HTML.
const IMAGE_TAG = /<img\b[^>]*\ssrc="([^"]+)"/g;
const EXTERNAL_LINK = /^[a-z][a-z0-9+.-]*:/i;

function listMarkdown(relative) {
  return fs.readdirSync(path.join(ROOT, relative), { withFileTypes: true }).flatMap((entry) => {
    const child = `${relative}/${entry.name}`;
    if (entry.isDirectory()) {
      return listMarkdown(child);
    }
    return entry.name.endsWith(".md") ? [child] : [];
  });
}

const docs = listMarkdown(DOCS_DIR);
const french = [FRENCH_README, ...docs.filter((file) => file.startsWith(`${FRENCH_DIR}/`))];
const english = [README, ...docs.filter((file) => !file.startsWith(`${FRENCH_DIR}/`))];
const frenchMirror = (file) => (file === README ? FRENCH_README : file.replace(`${DOCS_DIR}/`, `${FRENCH_DIR}/`));

function relativeLinks(file) {
  // Code is not rendered as links.
  const text = fs
    .readFileSync(path.join(ROOT, file), "utf8")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`\n]*`/g, "");
  return [...text.matchAll(LINK), ...text.matchAll(IMAGE_TAG)]
    .map((match) => match[1])
    .filter((target) => !EXTERNAL_LINK.test(target) && !target.startsWith("#"))
    .map((target) => path.posix.join(path.posix.dirname(file), target.replace(/#.*$/, "")));
}

assert(french.some((file) => file.startsWith(`${FRENCH_DIR}/`)), `the scan should reach ${FRENCH_DIR}`);
assert.deepStrictEqual(english.map(frenchMirror).sort(), [...french].sort(), "English docs and French mirrors should match");

for (const file of english) {
  const mirror = frenchMirror(file);
  assert(relativeLinks(file).includes(mirror), `${file} should link to ${mirror}`);
  assert(relativeLinks(mirror).includes(file), `${mirror} should link to ${file}`);
}

for (const file of [...english, ...french, ENGLISH_ONLY]) {
  for (const target of relativeLinks(file)) {
    assert(fs.existsSync(path.join(ROOT, target)), `${file} has a broken link to ${target}`);
  }
}

console.log("docs.test.js: OK");
