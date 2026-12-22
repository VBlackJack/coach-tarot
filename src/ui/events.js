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

let dogTestSequenceBuffer = "";
let dogTestKeydownBound = false;

const CHANGE_HANDLERS = {
  "set-player-count": (value) => setPlayerCount(Number(value)),
  "set-opponent-speed": (value) => setOpponentSpeed(value),
  "set-opponent-level": (value) => setOpponentLevel(value),
  "set-coach-mode": (value) => setCoachMode(value),
  "set-card-size": (value) => setCardSize(value),
};
const HAND_KEY_MOVES = {
  ArrowLeft: (index) => index - 1,
  ArrowRight: (index) => index + 1,
  ArrowUp: (index, count, rowSize) => index - rowSize,
  ArrowDown: (index, count, rowSize) => index + rowSize,
  Home: () => 0,
  End: (index, count) => count - 1,
};

let viewportBound = false;
let imageFallbackBound = false;

function handleAppClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target || target.tagName === "SELECT") {
    return;
  }
  // A button that cannot act yet keeps the focus; its click is ignored. Cards explain why they are refused.
  if (target.getAttribute?.("aria-disabled") === "true" && !target.classList.contains("card-button")) {
    return;
  }
  APP_ACTIONS.get(target.dataset.action)?.(target, event);
}

function handleAppChange(event) {
  const target = event.target.closest("[data-action]");
  const handler = CHANGE_HANDLERS[target?.dataset.action];
  if (!handler) {
    return;
  }
  // A refused or unconfirmed choice must show the current value again.
  invalidateRegion(target);
  handler(target.value);
}

// Escape closes what is on top: the confirmation, the panel sheet, then the menu.
function handleEscape(event) {
  if (state.pendingConfirmation) {
    cancelPendingAction();
  } else if (tableState.sheetOpen) {
    closeSheet();
  } else if (tableState.navOpen) {
    toggleMenu();
  } else {
    return;
  }
  event.preventDefault();
}

function handleAppKeydown(event) {
  if (event.key === "Escape") {
    handleEscape(event);
    return;
  }
  const move = HAND_KEY_MOVES[event.key];
  const card = move ? event.target.closest?.(".hand-fan .card-button") : null;
  if (!card) {
    return;
  }
  const cards = Array.from(card.closest(".hand-fan").querySelectorAll(".card-button"));
  const index = cards.indexOf(card);
  const rowSize = card.closest(".hand-fan").querySelector(".hand-row").childElementCount;
  const next = cards[Math.max(0, Math.min(cards.length - 1, move(index, cards.length, rowSize)))];
  event.preventDefault();
  if (!next || next === card) {
    return;
  }
  card.tabIndex = -1;
  next.tabIndex = 0;
  tableState.focusCardId = next.dataset.cardId;
  next.focus();
}

// A card whose image cannot be loaded keeps its drawn face.
function handleImageError(event) {
  const image = event.target;
  if (!image?.classList?.contains("card-image")) {
    return;
  }
  const card = image.dataset.art ? cardById(image.dataset.art) : null;
  image.parentElement?.querySelector(".trump-disc")?.remove();
  image.outerHTML = card ? renderDrawnArt(card) : "";
}

// Error events of images do not bubble: they are caught on the way down.
function bindImageFallback(app) {
  if (imageFallbackBound || typeof app.addEventListener !== "function") {
    return;
  }
  app.addEventListener("error", handleImageError, true);
  imageFallbackBound = true;
}

// The panel is computed only when it is shown, so it is rendered again when the layout changes.
function bindViewportChanges() {
  if (viewportBound || typeof window.matchMedia !== "function") {
    return;
  }
  window.matchMedia(NARROW_QUERY).addEventListener?.("change", () => render());
  viewportBound = true;
}

function shouldIgnoreDogTestKey(event) {
  const target = event.target;
  return Boolean(
    event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      target?.closest?.("input, select, textarea, [contenteditable='true']")
  );
}

function handleDogTestSequence(event) {
  if (shouldIgnoreDogTestKey(event) || typeof event.key !== "string" || event.key.length !== 1) {
    return false;
  }

  dogTestSequenceBuffer = (dogTestSequenceBuffer + event.key.toLowerCase()).slice(-DOG_TEST_SEQUENCE.length);
  if (dogTestSequenceBuffer !== DOG_TEST_SEQUENCE) {
    return false;
  }

  dogTestSequenceBuffer = "";
  event.preventDefault?.();
  activateDogTestDeal();
  return true;
}

function bindDogTestSequence() {
  if (
    dogTestKeydownBound ||
    typeof document === "undefined" ||
    typeof document.addEventListener !== "function"
  ) {
    return;
  }

  document.addEventListener("keydown", handleDogTestSequence);
  dogTestKeydownBound = true;
}
