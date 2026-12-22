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

function cardClass(card, extra = "") {
  const classes = ["card-button"];
  if (card.color === "red") {
    classes.push("red");
  }
  if (card.type === "suit") {
    classes.push(`suit-${card.suit}`);
  }
  if (card.type === "trump") {
    classes.push("trump");
  }
  if (card.type === "excuse") {
    classes.push("excuse");
  }
  if (extra) {
    classes.push(extra);
  }
  return classes.join(" ");
}

function cardCornerLabel(card) {
  if (card.type === "excuse") {
    return "Exc";
  }
  return card.label;
}

function cardCornerSuit(card) {
  if (card.type === "trump") {
    return "A";
  }
  if (card.type === "excuse") {
    return "E";
  }
  return card.symbol;
}

function suitPipLayout(count) {
  return {
    1: [[3, 2]],
    2: [
      [1, 2],
      [5, 2],
    ],
    3: [
      [1, 2],
      [3, 2],
      [5, 2],
    ],
    4: [
      [1, 1],
      [1, 3],
      [5, 1],
      [5, 3],
    ],
    5: [
      [1, 1],
      [1, 3],
      [3, 2],
      [5, 1],
      [5, 3],
    ],
    6: [
      [1, 1],
      [1, 3],
      [3, 1],
      [3, 3],
      [5, 1],
      [5, 3],
    ],
    7: [
      [1, 1],
      [1, 3],
      [2, 2],
      [3, 1],
      [3, 3],
      [5, 1],
      [5, 3],
    ],
    8: [
      [1, 1],
      [1, 3],
      [2, 2],
      [3, 1],
      [3, 3],
      [4, 2],
      [5, 1],
      [5, 3],
    ],
    9: [
      [1, 1],
      [1, 3],
      [2, 1],
      [2, 3],
      [3, 2],
      [4, 1],
      [4, 3],
      [5, 1],
      [5, 3],
    ],
    10: [
      [1, 1],
      [1, 3],
      [2, 1],
      [2, 3],
      [3, 1],
      [3, 3],
      [4, 1],
      [4, 3],
      [5, 1],
      [5, 3],
    ],
  }[count];
}

function renderCardArt(card) {
  if (card.type === "suit") {
    const pipCount = Number(card.rank);
    const courtNames = {
      V: "Valet",
      C: "Cavalier",
      D: "Dame",
      R: "Roi",
    };

    if (Number.isInteger(pipCount) && pipCount >= 1 && pipCount <= 10) {
      const pips = suitPipLayout(pipCount)
        .map(
          ([row, column], index) =>
            `<span class="pip ${row >= 4 ? "inverted" : ""}" style="grid-row: ${row}; grid-column: ${column}; --pip-delay: ${index};">${escapeHtml(card.symbol)}</span>`
        )
        .join("");
      return `<span class="card-art pip-grid pip-count-${pipCount}">${pips}</span>`;
    }

    return `
      <span class="card-art court-art">
        <span class="court-frame">
          <span class="court-symbol">${escapeHtml(card.symbol)}</span>
          <span class="court-rank">${escapeHtml(card.label)}</span>
          <span class="court-title">${escapeHtml(courtNames[card.rank] || card.suitName)}</span>
        </span>
      </span>
    `;
  }

  if (card.type === "trump") {
    return `
      <span class="card-art trump-art">
        <span class="trump-number">${escapeHtml(card.label)}</span>
        <span class="trump-label">Atout</span>
      </span>
    `;
  }

  return `
    <span class="card-art excuse-art">
      <span class="excuse-motif">☾</span>
      <span class="excuse-title">Excuse</span>
    </span>
  `;
}

function renderCardButton(card, options = {}) {
  const {
    disabled = false,
    selected = false,
    legal = true,
    best = false,
    inspected = false,
    action = "",
    title = cardName(card),
  } = options;

  const classes = [
    cardClass(card),
    selected ? "selected" : "",
    !legal ? "illegal" : "",
    best ? "best" : "",
    inspected ? "inspected" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const disabledAttr = disabled ? "disabled" : "";
  const actionAttr = action ? `data-action="${action}" data-card-id="${escapeHtml(card.id)}"` : "";
  const ariaDisabled = disabled || !legal ? "true" : "false";
  const cornerLabel = cardCornerLabel(card);
  const cornerSuit = cardCornerSuit(card);
  const familyLabel = card.type === "suit" ? card.suitName : card.suitName;

  return `
    <button class="${classes}" ${disabledAttr} ${actionAttr} data-legal="${legal ? "true" : "false"}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}" aria-disabled="${ariaDisabled}">
      ${card.bout ? `<span class="bout-badge">B</span>` : ""}
      <span class="card-corner card-top"><span>${escapeHtml(cornerLabel)}</span><span>${escapeHtml(cornerSuit)}</span></span>
      ${renderCardArt(card)}
      <span class="card-corner card-bottom"><span>${escapeHtml(cornerLabel)}</span><span>${escapeHtml(cornerSuit)}</span></span>
      <span class="card-name">${escapeHtml(familyLabel)}</span>
    </button>
  `;
}

function renderMiniCard(card) {
  const classes = ["mini-card"];
  if (card.color === "red") {
    classes.push("red");
  }
  if (card.type === "suit") {
    classes.push(`suit-${card.suit}`);
  }
  if (card.type === "trump") {
    classes.push("trump");
  }
  if (card.type === "excuse") {
    classes.push("excuse");
  }
  const cornerLabel = cardCornerLabel(card);
  const cornerSuit = cardCornerSuit(card);

  return `
    <div class="${classes.join(" ")}" title="${escapeHtml(cardName(card))}">
      <span class="mini-top"><span>${escapeHtml(cornerLabel)}</span><span>${escapeHtml(cornerSuit)}</span></span>
      <span class="mini-face">${escapeHtml(card.type === "suit" ? card.symbol : card.type === "trump" ? card.label : "☾")}</span>
      <span class="mini-label">${escapeHtml(card.type === "suit" ? card.suitName : card.suitName)}</span>
    </div>
  `;
}

function tableCourtName(card) {
  return {
    V: "Valet",
    C: "Cavalier",
    D: "Dame",
    R: "Roi",
  }[card.rank] || "";
}

function tableCourtFigure(card) {
  return {
    V: "V",
    C: "C",
    D: "D",
    R: "R",
  }[card.rank] || card.label;
}

function renderTableCardBody(card) {
  if (card.type === "suit") {
    const pipCount = Number(card.rank);
    if (Number.isInteger(pipCount) && pipCount >= 1 && pipCount <= 10) {
      return `
        <span class="table-card-body table-card-pip">
          <span class="table-card-jumbo">${escapeHtml(card.label)}</span>
          <span class="table-card-symbol">${escapeHtml(card.symbol)}</span>
        </span>
      `;
    }

    return `
      <span class="table-card-body table-card-court">
        <span class="table-court-figure">${escapeHtml(tableCourtFigure(card))}</span>
        <span class="table-court-title">${escapeHtml(tableCourtName(card))}</span>
        <span class="table-card-symbol">${escapeHtml(card.symbol)}</span>
      </span>
    `;
  }

  if (card.type === "trump") {
    return `
      <span class="table-card-body table-card-trump">
        <span class="table-card-jumbo">${escapeHtml(card.label)}</span>
        <span class="table-court-title">Atout</span>
      </span>
    `;
  }

  return `
    <span class="table-card-body table-card-excuse">
      <span class="table-card-jumbo">☾</span>
      <span class="table-court-title">Excuse</span>
    </span>
  `;
}

function renderTableCard(card) {
  const classes = ["mini-card", "table-card"];
  if (card.color === "red") {
    classes.push("red");
  }
  if (card.type === "suit") {
    classes.push(`suit-${card.suit}`);
  }
  if (card.type === "trump") {
    classes.push("trump");
  }
  if (card.type === "excuse") {
    classes.push("excuse");
  }
  const cornerLabel = cardCornerLabel(card);
  const cornerSuit = cardCornerSuit(card);

  return `
    <div class="${classes.join(" ")}" title="${escapeHtml(cardName(card))}" aria-label="${escapeHtml(cardName(card))}">
      <span class="table-card-corner table-card-top"><span>${escapeHtml(cornerLabel)}</span><span>${escapeHtml(cornerSuit)}</span></span>
      ${renderTableCardBody(card)}
      <span class="table-card-corner table-card-bottom"><span>${escapeHtml(cornerLabel)}</span><span>${escapeHtml(cornerSuit)}</span></span>
    </div>
  `;
}
