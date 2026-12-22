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

const LOCALES = {};
const DEFAULT_LOCALE = "fr";
const MISSING_MESSAGES = new Set();

const KEY_SEPARATOR = ".";
const PLURAL_ONE_LIMIT = 2;
// The human player always sits at seat 0.
const USER_SEAT = 0;

function isMessageBranch(value) {
  return Boolean(value) && typeof value === "object" && !isPluralMessage(value);
}

function isPluralMessage(value) {
  return Boolean(value) && typeof value.one === "string" && typeof value.other === "string";
}

function ownValue(target, key) {
  return target && Object.prototype.hasOwnProperty.call(target, key) ? target[key] : undefined;
}

function mergeMessages(target, messages, prefix) {
  for (const [key, value] of Object.entries(messages)) {
    const fullKey = `${prefix}${KEY_SEPARATOR}${key}`;
    const existing = ownValue(target, key);
    if (isMessageBranch(value)) {
      if (existing !== undefined && !isMessageBranch(existing)) {
        throw new Error(`Duplicate message key: ${fullKey}`);
      }
      target[key] = existing || {};
      mergeMessages(target[key], value, fullKey);
    } else if (existing !== undefined) {
      throw new Error(`Duplicate message key: ${fullKey}`);
    } else {
      target[key] = value;
    }
  }
}

function registerMessages(locale, namespace, messages) {
  LOCALES[locale] = LOCALES[locale] || {};
  mergeMessages(LOCALES[locale], { [namespace]: messages }, locale);
}

function t(key, params = {}) {
  let entry = key.split(KEY_SEPARATOR).reduce(ownValue, LOCALES[DEFAULT_LOCALE]);
  if (isPluralMessage(entry)) {
    // French rule: 0 and 1 are singular.
    entry = Math.abs(Number(params.count)) < PLURAL_ONE_LIMIT ? entry.one : entry.other;
  }
  if (typeof entry !== "string") {
    MISSING_MESSAGES.add(key);
    return key;
  }
  return entry.replace(/\{(\w+)\}/g, (match, name) => {
    const value = ownValue(params, name);
    return value === undefined ? match : String(value);
  });
}

// French agrees differently when the subject is "Vous": each such message has a `you` and an `other` variant.
function tSeat(key, seat, params) {
  return t(seat === USER_SEAT ? `${key}.you` : `${key}.other`, params);
}
