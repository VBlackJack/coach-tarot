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

const CARD_ART_DIR = "assets/cards/";
const CARD_ART_EXTENSION = ".webp";
// Images available in CARD_ART_DIR. A card without image keeps its drawn face.
const CARD_ART = Object.freeze([
  "back",
  "clubs-c",
  "clubs-d",
  "clubs-r",
  "clubs-v",
  "diamonds-c",
  "diamonds-d",
  "diamonds-r",
  "diamonds-v",
  "excuse",
  "hearts-c",
  "hearts-d",
  "hearts-r",
  "hearts-v",
  "spades-c",
  "spades-d",
  "spades-r",
  "spades-v",
  "trump",
  "trump-1",
  "trump-21",
]);
// Shared ornament of the trumps without an image of their own: the number goes in its central disc.
const TRUMP_ORNAMENT = "trump";
const CARD_BACK = "back";

const PIP_CELLS = {
  1: ["3/2"],
  2: ["1/2", "5/2"],
  3: ["1/2", "3/2", "5/2"],
  4: ["1/1", "1/3", "5/1", "5/3"],
  5: ["1/1", "1/3", "3/2", "5/1", "5/3"],
  6: ["1/1", "1/3", "3/1", "3/3", "5/1", "5/3"],
  7: ["1/1", "1/3", "2/2", "3/1", "3/3", "5/1", "5/3"],
  8: ["1/1", "1/3", "2/2", "3/1", "3/3", "4/2", "5/1", "5/3"],
  9: ["1/1", "1/3", "2/1", "2/3", "3/2", "4/1", "4/3", "5/1", "5/3"],
  10: ["1/1", "1/3", "2/1", "2/3", "3/1", "3/3", "4/1", "4/3", "5/1", "5/3"],
};
const FIRST_INVERTED_PIP_ROW = 4;

function artPath(name) {
  return CARD_ART.includes(name) ? `${CARD_ART_DIR}${name}${CARD_ART_EXTENSION}` : null;
}

// The image of a card, or null when it keeps its drawn face.
function cardArtUrl(card) {
  return artPath(card.id.toLowerCase()) || (card.type === "trump" ? artPath(TRUMP_ORNAMENT) : null);
}

function cardBackUrl() {
  return artPath(CARD_BACK);
}

function cardToneClasses(card) {
  const classes = [];
  if (card.color === "red") {
    classes.push("red");
  }
  if (card.type === "suit") {
    classes.push(`suit-${card.suit}`);
  } else {
    classes.push(card.type);
  }
  return classes;
}

function cardCornerLabel(card) {
  return card.type === "excuse" ? t("game.card.excuseShort") : card.label;
}

function cardCornerSuit(card) {
  if (card.type === "trump") {
    return t("table.card.trumpMark");
  }
  return card.type === "excuse" ? "" : card.symbol;
}

function courtName(card) {
  return CARD_RANK_NAME_KEYS[card.rank] ? t(CARD_RANK_NAME_KEYS[card.rank]) : card.suitName;
}

function renderDrawnArt(card) {
  if (card.type === "trump") {
    return `<span class="card-art big-art"><b>${escapeHtml(card.label)}</b><small>${escapeHtml(card.suitName)}</small></span>`;
  }
  if (card.type === "excuse") {
    return `<span class="card-art big-art"><b>☾</b><small>${escapeHtml(t("game.card.excuse"))}</small></span>`;
  }

  const cells = PIP_CELLS[Number(card.rank)];
  if (!cells) {
    return `<span class="card-art big-art"><b>${escapeHtml(card.label)}</b><small>${escapeHtml(courtName(card))}</small></span>`;
  }
  const pips = cells
    .map((cell) => {
      const [row, column] = cell.split("/").map(Number);
      const inverted = row >= FIRST_INVERTED_PIP_ROW ? " inverted" : "";
      return `<span class="pip${inverted}" style="grid-area: ${row} / ${column}">${escapeHtml(card.symbol)}</span>`;
    })
    .join("");
  return `<span class="card-art pip-grid${cells.length === 1 ? " pip-single" : ""}">${pips}</span>`;
}

function renderCardArt(card) {
  const url = cardArtUrl(card);
  if (!url) {
    return renderDrawnArt(card);
  }
  const ornament = card.type === "trump" && !CARD_ART.includes(card.id);
  return `<img class="card-image" data-art="${escapeHtml(card.id)}" src="${escapeHtml(url)}" alt="" draggable="false" />${
    ornament ? `<span class="trump-disc">${escapeHtml(card.label)}</span>` : ""
  }`;
}

function renderCardIndex(card, place) {
  const suit = cardCornerSuit(card);
  return `<span class="card-index card-index-${place}" aria-hidden="true"><span>${escapeHtml(cardCornerLabel(card))}</span>${
    suit ? `<span>${escapeHtml(suit)}</span>` : ""
  }</span>`;
}

function renderCardInner(card) {
  return `<span class="card-faceplate" aria-hidden="true">${renderCardArt(card)}</span>${renderCardIndex(card, "top")}${renderCardIndex(
    card,
    "bottom"
  )}${card.bout ? `<span class="bout-mark" aria-hidden="true">${escapeHtml(t("table.card.boutMark"))}</span>` : ""}`;
}

// options: disabled, selected, legal, best, inspected, action, title, describedBy, pressed.
function renderCardButton(card, options = {}) {
  const {
    disabled = false,
    selected = false,
    legal = true,
    best = false,
    inspected = false,
    action = "",
    title = cardName(card),
    describedBy = "",
    pressed = null,
  } = options;
  const classes = [
    "card-button",
    ...cardToneClasses(card),
    selected ? "selected" : "",
    legal ? "" : "illegal",
    best ? "best" : "",
    inspected ? "inspected" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const attributes = [
    'type="button"',
    `class="${escapeHtml(classes)}"`,
    disabled ? "disabled" : "",
    action ? `data-action="${escapeHtml(action)}"` : "",
    `data-card-id="${escapeHtml(card.id)}"`,
    `data-legal="${legal ? "true" : "false"}"`,
    `title="${escapeHtml(title)}"`,
    `aria-label="${escapeHtml(best ? t("table.card.advised", { card: cardName(card) }) : cardName(card))}"`,
    disabled || !legal ? 'aria-disabled="true"' : "",
    describedBy && !legal ? `aria-describedby="${escapeHtml(describedBy)}"` : "",
    pressed === null ? "" : `aria-pressed="${pressed ? "true" : "false"}"`,
  ]
    .filter(Boolean)
    .join(" ");
  return `<button ${attributes}>${renderCardInner(card)}</button>`;
}

// A card that cannot be clicked: on the felt, in the dog, in a replay.
function renderMiniCard(card, extraClass = "") {
  const classes = ["card-face", ...cardToneClasses(card), extraClass].filter(Boolean).join(" ");
  return `<span class="${escapeHtml(classes)}" role="img" aria-label="${escapeHtml(cardName(card))}" title="${escapeHtml(
    cardName(card)
  )}">${renderCardInner(card)}</span>`;
}

function renderCardBack() {
  const url = cardBackUrl();
  return `<span class="card-face card-back" aria-hidden="true">${
    url ? `<img class="card-image" src="${escapeHtml(url)}" alt="" draggable="false" />` : ""
  }</span>`;
}
