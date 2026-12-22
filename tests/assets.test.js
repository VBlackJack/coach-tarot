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
const { listAppScripts, ROOT } = require("./helpers/load-app");

const SOURCE_DIR = "src";
// Served only to a previously cached index.html, so it is precached but not referenced by the current page.
const RELAY_SCRIPT = "app.js";
const LICENSE_MARKERS = [
  "Copyright 2026 Julien Bombled",
  'Licensed under the Apache License, Version 2.0 (the "License");',
  "limitations under the License.",
];

const read = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");

function listFiles(relative) {
  return fs.readdirSync(path.join(ROOT, relative), { withFileTypes: true }).flatMap((entry) => {
    const child = `${relative}/${entry.name}`;
    return entry.isDirectory() ? listFiles(child) : [child];
  });
}

const sorted = (items) => [...items].sort();

const scripts = listAppScripts();
const sourceFiles = listFiles(SOURCE_DIR).filter((file) => file.endsWith(".js"));
const serviceWorker = read("service-worker.js");
const html = read("index.html");

const version = /CACHE_NAME = "coach-tarot-v(\d+)"/.exec(serviceWorker)?.[1];
assert(version, "service worker cache name should carry a version");

const precache = Array.from(
  /APP_ASSETS = \[([\s\S]*?)\]/.exec(serviceWorker)[1].matchAll(/"([^"]+)"/g),
  (match) => match[1]
);
const precachedScripts = precache
  .map((asset) => asset.replace(/^\.\//, "").replace(/\?.*$/, ""))
  .filter((asset) => asset.endsWith(".js"));

assert(sourceFiles.some((file) => file.split("/").length > 2), "source scan should reach subdirectories");
assert.strictEqual(new Set(scripts).size, scripts.length, "index.html should not load a script twice");
assert.deepStrictEqual(sorted(scripts), sorted(sourceFiles), "index.html scripts should match the files under src/");
assert.deepStrictEqual(
  sorted(precachedScripts),
  sorted([...scripts, RELAY_SCRIPT]),
  "precache list should match the scripts of index.html plus the relay"
);
for (const asset of precache) {
  const relative = asset.replace(/^\.\//, "").replace(/\?.*$/, "") || "index.html";
  assert(fs.existsSync(path.join(ROOT, relative)), `precached asset should exist: ${asset}`);
}

const referencedVersions = [...html.matchAll(/\?v=(\d+)/g), ...serviceWorker.matchAll(/\?v=(\d+)/g)];
assert(referencedVersions.length > 0, "assets should be versioned");
for (const [, found] of referencedVersions) {
  assert.strictEqual(found, version, "every ?v= should match the service worker cache version");
}

for (const file of [...sourceFiles, RELAY_SCRIPT]) {
  const source = read(file);
  for (const marker of LICENSE_MARKERS) {
    assert(source.includes(marker), `${file} should carry the license header`);
  }
}

console.log("assets.test.js: OK");
