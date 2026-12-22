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

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..", "..");
const DEFAULT_SEED = 20261222;
const SCRIPT_TAG = /<script\b[^>]*\bsrc="([^"?]+)(?:\?[^"]*)?"/g;

function listAppScripts() {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  return Array.from(html.matchAll(SCRIPT_TAG), (match) => match[1]);
}

// Mulberry32: small deterministic replacement for Math.random inside the sandbox.
function seedRandom(context, seed) {
  vm.runInContext(
    `Math.random = (() => {
      let value = ${seed >>> 0};
      return () => {
        value = (value + 0x6d2b79f5) >>> 0;
        let mixed = Math.imul(value ^ (value >>> 15), value | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
      };
    })();`,
    context
  );
}

// Searches limited in real time would stop after a number of simulated deals that depends on the
// machine: with a stopped clock they all run in full, and a seed gives the same deals everywhere.
function stopClock(context) {
  vm.runInContext("Date.now = () => 0;", context);
}

function loadApp({ localStorage, seed = DEFAULT_SEED } = {}) {
  const appNode = {};
  const sandbox = {
    console,
    window: {
      setTimeout: () => 0,
      clearTimeout: () => {},
    },
    document: {
      querySelector: () => appNode,
    },
  };
  if (localStorage) {
    sandbox.localStorage = localStorage;
  }

  vm.createContext(sandbox);
  seedRandom(sandbox, seed);
  stopClock(sandbox);
  for (const script of listAppScripts()) {
    const filename = path.join(ROOT, script);
    vm.runInContext(fs.readFileSync(filename, "utf8"), sandbox, { filename });
  }
  return sandbox;
}

module.exports = { loadApp, listAppScripts, ROOT };
