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

const REGIONS = ["nav", "status", "felt", "actions", "hand", "panel", "page", "dialog"];
const GAME_REGIONS = ["status", "felt", "actions", "hand", "panel"];
// Attributes that tell two controls apart, to give the focus back after a region is replaced.
const FOCUS_ATTRIBUTES = ["focusKey", "action", "cardId", "mode", "index", "contract", "panel", "direction"];

// A second Enter on one of these would commit a choice: the focus never falls back to them.
const COMMITTING_ACTIONS = ["place-bid", "call-card", "drill-bid", "ask-advice"];
const ANNOUNCE_DELAY = 50;

const renderCache = new Map();
let pageAnnouncement = "";

function pageContent(mode) {
  const content =
    mode === "home" ? renderHomeMode() : mode === "learn" ? renderLearningMode() : renderStrategyMode();
  if (content.includes("<h1")) {
    return content;
  }
  const label = MODES.find((item) => item.id === mode)?.label || "";
  return `<h1 class="sr-only">${escapeHtml(label)}</h1>${content}`;
}

function composeView() {
  const inGame = isGameMode();
  const regions = Object.fromEntries(REGIONS.map((name) => [name, ""]));
  regions.nav = renderAppSidebar();
  regions.dialog = renderPendingConfirmation();
  if (inGame) {
    Object.assign(regions, renderGameRegions(state.mode));
  } else {
    regions.page = pageContent(state.mode);
  }
  const phase = inGame ? ` phase-${state.games[state.mode]?.phase || "setup"}` : "";
  const shellClass = [
    "app-shell",
    state.settings.navCollapsed ? "sidebar-collapsed" : "",
    `card-size-${state.settings.cardSize}`,
    inGame ? "in-game" : "",
    inGame && state.settings.sidePanelCollapsed ? "panel-collapsed" : "",
    inGame && tableState.sheetOpen ? "sheet-open" : "",
    inGame && tableState.navOpen ? "nav-open" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return { inGame, shellClass, mainClass: `main mode-${state.mode}${phase}`, regions };
}

function composeShell(view) {
  const region = (name, className, tag = "div", attributes = "") =>
    `<${tag} class="${className}" data-region="${name}"${attributes}>${view.regions[name]}</${tag}>`;
  return `
    <a class="skip-link" href="#main-content">${escapeHtml(t("table.app.skip"))}</a>
    <div class="${escapeHtml(view.shellClass)}" data-shell>
      ${region("nav", "nav-region")}
      <main id="main-content" class="${escapeHtml(view.mainClass)}" tabindex="-1">
        ${region("page", "page-region", "div", view.inGame ? " hidden" : "")}
        <div class="game" data-game${view.inGame ? "" : " hidden"}>
          <div class="table-column">
            ${region("status", "status-bar", "header")}
            ${region("felt", "felt-region")}
            ${region("actions", "action-bar")}
            ${region("hand", "hand-region")}
          </div>
          ${region("panel", "game-panel", "aside", ` aria-label="${escapeHtml(t("table.panel.label"))}"`)}
        </div>
      </main>
    </div>
    ${region("dialog", "dialog-region")}
    <div class="sr-only" role="status" data-live></div>
  `;
}

function focusKeyOf(element) {
  if (!element?.dataset) {
    return "";
  }
  return FOCUS_ATTRIBUTES.map((name) => element.dataset[name] || "").join("|");
}

// A card stays reachable when it cannot be played: the arrows keep working during the turns of the others.
function canTakeFocus(element) {
  if (element.classList?.contains("card-button")) {
    return !element.disabled;
  }
  return (
    !element.disabled &&
    element.getAttribute("aria-disabled") !== "true" &&
    !COMMITTING_ACTIONS.includes(element.dataset.action)
  );
}

function handCards(node) {
  return Array.from(node.querySelectorAll(".hand-fan .card-button"));
}

// The card that took the place of the one just played; it also takes the tab stop of the hand.
function neighbourCard(cards, index) {
  const card = index < 0 ? undefined : cards[Math.min(index, cards.length - 1)];
  if (card) {
    tableState.focusCardId = card.dataset.cardId;
  }
  return card;
}

function focusMain() {
  document.querySelector("#main-content")?.focus({ preventScroll: true });
}

// A screen change can remove or hide the focused control without replacing its region.
function keepFocusInPage(app, hadFocus) {
  if (!hadFocus || app.querySelector("dialog[open]")) {
    return;
  }
  const active = document.activeElement;
  if (!active || active === document.body || !active.isConnected || active.getClientRects().length === 0) {
    focusMain();
  }
}

// Replaces one region and keeps the focus, the scroll positions and the open sections.
function replaceRegion(node, html) {
  const active = document.activeElement;
  const hadFocus = Boolean(active && node.contains(active) && active !== node);
  const focusKey = hadFocus ? focusKeyOf(active) : "";
  const handIndex = hadFocus ? handCards(node).indexOf(active) : -1;
  const scrolls = new Map(
    Array.from(node.querySelectorAll("[data-scroll-key]"), (item) => [item.dataset.scrollKey, [item.scrollTop, item.scrollLeft]])
  );
  const opened = new Map(
    Array.from(node.querySelectorAll("details[data-details-key]"), (item) => [item.dataset.detailsKey, item.open])
  );

  node.innerHTML = html;

  for (const item of node.querySelectorAll("details[data-details-key]")) {
    if (opened.has(item.dataset.detailsKey)) {
      item.open = opened.get(item.dataset.detailsKey);
    }
  }
  for (const item of node.querySelectorAll("[data-scroll-key]")) {
    const saved = scrolls.get(item.dataset.scrollKey);
    if (saved) {
      [item.scrollTop, item.scrollLeft] = saved;
    }
  }
  if (hadFocus) {
    const controls = Array.from(node.querySelectorAll("button, select, summary, [tabindex]"));
    const same = controls.find((item) => focusKeyOf(item) === focusKey);
    const target = same || neighbourCard(handCards(node), handIndex) || controls.find(canTakeFocus);
    if (target) {
      target.focus({ preventScroll: true });
    } else {
      focusMain();
    }
  }
}

// Forgets what a region holds, so that the next render restores its controls.
function invalidateRegion(element) {
  const name = element.closest?.("[data-region]")?.dataset.region;
  if (name) {
    renderCache.delete(name);
  }
}

function announcement(game) {
  const parts = [];
  if (blockedReason(game)) {
    parts.push(blockedReason(game));
  }
  if (game.lastPlay && game.phase === "playing" && game.lastPlay.trickNumber === game.trickNumber) {
    parts.push(playedSentence(game, game.lastPlay));
  }
  parts.push(statusHeadline(game));
  return parts.join(" ");
}

// Outside a game the region says the verdicts of the page, and is left alone when there is none.
function announcePage(app, live) {
  const text = Array.from(app.querySelectorAll('[data-region="page"] [data-announce]'), (item) =>
    item.textContent.replace(/\s+/g, " ").trim()
  ).join(" ");
  if (text === pageAnnouncement) {
    return;
  }
  pageAnnouncement = text;
  if (!text) {
    return;
  }
  // The same words twice in a row are only spoken again if the region was emptied in between.
  if (live.textContent === text) {
    live.textContent = "";
    window.setTimeout(() => (live.textContent = text), ANNOUNCE_DELAY);
  } else {
    live.textContent = text;
  }
}

function updateLiveRegion(app) {
  const live = app.querySelector("[data-live]");
  if (!live) {
    return;
  }
  if (!isGameMode()) {
    announcePage(app, live);
    return;
  }
  const game = getCurrentGame();
  const text = game ? announcement(game) : "";
  if (live.textContent !== text) {
    live.textContent = text;
  }
}

// One card of the hand takes the tab stop; the arrows move inside the hand.
function applyRovingFocus(app) {
  const cards = Array.from(app.querySelectorAll(".hand-fan .card-button"));
  if (cards.length === 0) {
    return;
  }
  const current =
    cards.find((card) => card.dataset.cardId === tableState.focusCardId) ||
    cards.find((card) => card.dataset.legal === "true") ||
    cards[0];
  for (const card of cards) {
    card.tabIndex = card === current ? 0 : -1;
  }
}

// Where the focus was before the confirmation opened.
let dialogOpener = null;

function restoreDialogFocus(app) {
  if (!dialogOpener || app.querySelector("dialog.confirm-dialog")) {
    return;
  }
  const { element, key } = dialogOpener;
  dialogOpener = null;
  const target = element.isConnected
    ? element
    : Array.from(app.querySelectorAll("button, select")).find((item) => focusKeyOf(item) === key);
  target?.focus({ preventScroll: true });
}

function openDialog(app) {
  const dialog = app.querySelector("dialog.confirm-dialog");
  if (!dialog || dialog.open || typeof dialog.showModal !== "function") {
    return;
  }
  const active = document.activeElement;
  dialogOpener = active && active !== document.body ? { element: active, key: focusKeyOf(active) } : null;
  dialog.showModal();
  dialog.querySelector('[data-action="cancel-pending"]')?.focus();
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    cancelPendingAction();
  });
}

// A held key repeats: on a card it would play the next one as soon as the turn comes back.
function isRepeatedCardPress(event) {
  return Boolean(event.repeat && (event.key === "Enter" || event.key === " ") && event.target.closest?.(".card-button"));
}

function handleKeydown(event) {
  if (isRepeatedCardPress(event)) {
    event.preventDefault();
    return;
  }
  handleAppKeydown(event);
}

function render() {
  const app = document.querySelector("#app");
  const view = composeView();
  app.onclick = handleAppClick;
  app.onchange = handleAppChange;
  app.onkeydown = handleKeydown;
  bindDogTestSequence();
  bindViewportChanges();
  bindImageFallback(app);

  // Without a real DOM the whole page is written at once.
  if (typeof app.querySelector !== "function") {
    app.innerHTML = composeShell(view);
    return;
  }

  const focused = document.activeElement;
  const hadFocus = Boolean(focused && focused !== document.body && app.contains(focused));

  if (!app.querySelector("[data-shell]")) {
    app.innerHTML = composeShell(view);
    renderCache.clear();
    for (const name of REGIONS) {
      renderCache.set(name, view.regions[name]);
    }
  } else {
    const shell = app.querySelector("[data-shell]");
    const main = app.querySelector("#main-content");
    if (shell.className !== view.shellClass) {
      shell.className = view.shellClass;
    }
    if (main.className !== view.mainClass) {
      main.className = view.mainClass;
    }
    app.querySelector('[data-region="page"]').hidden = view.inGame;
    app.querySelector("[data-game]").hidden = !view.inGame;
    for (const name of REGIONS) {
      if (renderCache.get(name) !== view.regions[name]) {
        replaceRegion(app.querySelector(`[data-region="${name}"]`), view.regions[name]);
        renderCache.set(name, view.regions[name]);
      }
    }
  }
  applyRovingFocus(app);
  openDialog(app);
  restoreDialogFocus(app);
  keepFocusInPage(app, hadFocus);
  updateLiveRegion(app);
}

function renderPendingConfirmation() {
  if (!state.pendingConfirmation) {
    return "";
  }
  return `
    <dialog class="confirm-dialog" aria-labelledby="confirm-title" aria-describedby="confirm-detail">
      <h2 id="confirm-title">${escapeHtml(t(state.pendingConfirmation.titleKey))}</h2>
      <p id="confirm-detail">${escapeHtml(t(state.pendingConfirmation.detailKey))}</p>
      <div class="dialog-buttons">
        <button type="button" class="ghost-button" data-action="cancel-pending">${escapeHtml(t(state.pendingConfirmation.cancelKey || "table.dialog.keep"))}</button>
        <button type="button" class="danger-button" data-action="confirm-pending">${escapeHtml(t(state.pendingConfirmation.confirmKey || "game.ui.confirm"))}</button>
      </div>
    </dialog>
  `;
}

registerActions({
  "confirm-pending": () => {
    const coachWanted = state.pendingConfirmation?.params?.enableCoach;
    confirmPendingAction();
    if (coachWanted && !state.pendingConfirmation) {
      enableCoach();
    }
  },
  "cancel-pending": () => cancelPendingAction(),
});

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
