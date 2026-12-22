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

// Loaded before the application: a script lost on a poor network gets the page loaded again.
(() => {
  const RETRY_KEY = "coachTarotScriptRetries";
  const MAX_RETRIES = 2;

  if (typeof window.addEventListener !== "function") {
    return;
  }
  let failed = false;

  // The message is written in the page: no script of the application can be counted on.
  const showFailure = () => {
    const message = window.document?.getElementById("load-failure");
    if (message) {
      message.hidden = false;
    }
  };

  window.addEventListener(
    "error",
    (event) => {
      if (failed || event.target?.tagName !== "SCRIPT") {
        return;
      }
      failed = true;
      try {
        const retries = Number(window.sessionStorage.getItem(RETRY_KEY)) || 0;
        if (retries < MAX_RETRIES) {
          window.sessionStorage.setItem(RETRY_KEY, String(retries + 1));
          window.location.reload();
        } else {
          showFailure();
        }
      } catch {
        // Without session storage the retries cannot be counted, so none is attempted.
        showFailure();
      }
    },
    true
  );

  window.addEventListener("load", () => {
    try {
      if (!failed) {
        window.sessionStorage.removeItem(RETRY_KEY);
      }
    } catch {
      // Nothing was stored.
    }
  });
})();
