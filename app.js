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

// Relay for a previously cached index.html that still loads this file.
"use strict";

(function relayToCurrentPage() {
  const RELOAD_GUARD_KEY = "coach-tarot-relay-reload";

  if (window.CoachTarot !== undefined) {
    return;
  }

  try {
    if (window.sessionStorage.getItem(RELOAD_GUARD_KEY)) {
      return;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, "1");
  } catch (error) {
    // Without a guard a reload could loop, so stay on the current page.
    return;
  }

  window.location.reload();
})();
