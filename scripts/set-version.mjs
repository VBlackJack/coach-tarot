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

// Usage: node scripts/set-version.mjs <n> | --check

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const PAGE = "index.html";
const WORKER = "service-worker.js";

// Each pattern captures the text before the version number, then the number itself.
const QUERY = /(\?v=)(\d+)/g;
const CACHE_NAME = /(CACHE_NAME = "coach-tarot-v)(\d+)/g;
const TARGETS = [
  { file: PAGE, patterns: [QUERY] },
  { file: WORKER, patterns: [CACHE_NAME, QUERY] },
];
// Scripts and stylesheets referenced without a version query.
const UNVERSIONED = {
  [PAGE]: /<(?:script\b[^>]*?\ssrc|link\b[^>]*?\shref)="([^"?]+\.(?:js|css))"/g,
  [WORKER]: /"(\.\/[^"?]+\.(?:js|css))"/g,
};

const read = (file) => readFileSync(new URL(file, ROOT), "utf8");

function fail(message) {
  console.error(`set-version: ${message}`);
  process.exit(1);
}

function findVersions() {
  return TARGETS.flatMap(({ file, patterns }) => {
    const source = read(file);
    return patterns.flatMap((pattern) => {
      const matches = [...source.matchAll(pattern)];
      if (matches.length === 0) {
        fail(`no version found in ${file} for ${pattern.source}`);
      }
      return matches.map((match) => ({
        file,
        line: source.slice(0, match.index).split("\n").length,
        version: match[2],
      }));
    });
  });
}

function check() {
  const found = findVersions();
  const expected = found.find(({ file }) => file === WORKER).version;
  const problems = found
    .filter(({ version }) => version !== expected)
    .map(({ file, line, version }) => `${file}:${line} has version ${version}, expected ${expected}`);
  for (const [file, pattern] of Object.entries(UNVERSIONED)) {
    for (const [, asset] of read(file).matchAll(pattern)) {
      problems.push(`${file} references ${asset} without a version`);
    }
  }
  if (problems.length > 0) {
    fail(`versions differ\n${problems.join("\n")}`);
  }
  console.log(`set-version: version ${expected} in ${found.length} places`);
}

function setVersion(version) {
  // Fails before any write when a file has no version to replace.
  findVersions();
  for (const { file, patterns } of TARGETS) {
    const updated = patterns.reduce(
      (source, pattern) => source.replace(pattern, (match, prefix) => `${prefix}${version}`),
      read(file)
    );
    writeFileSync(fileURLToPath(new URL(file, ROOT)), updated);
  }
  check();
}

const [argument, ...rest] = process.argv.slice(2);
if (rest.length === 0 && argument === "--check") {
  check();
} else if (rest.length === 0 && /^[1-9]\d*$/.test(argument ?? "")) {
  setVersion(argument);
} else {
  fail("usage: node scripts/set-version.mjs <positive integer> | --check");
}
