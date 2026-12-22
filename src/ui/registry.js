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

const APP_ACTIONS = new Map();

// Each UI file registers the handlers of the data-action values it renders: handler(element, event).
function registerActions(actions) {
  for (const [name, handler] of Object.entries(actions)) {
    if (APP_ACTIONS.has(name)) {
      throw new Error(`Duplicate action: ${name}`);
    }
    APP_ACTIONS.set(name, handler);
  }
}
