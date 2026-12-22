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

// Cards per row when the hand is too wide for a single line.
const HAND_ROW_SIZE = 10;
// Above this count the hand wraps into rows earlier on wide screens.
const LARGE_HAND_SIZE = 20;
const ACTION_MESSAGE_ID = "action-message";

function bidLabel(contractId) {
  return contractId === PASS_BID ? t("table.bid.pass") : t(`table.bid.short.${contractId}`);
}

function bidFullLabel(contractId) {
  return contractId === PASS_BID ? t("table.bid.pass") : CONTRACTS[contractId].name;
}

function isDiscarding(game) {
  return game.phase === "discard" && game.taker === 0;
}

function isUserPlaying(game) {
  return game.phase === "playing" && game.currentPlayer === 0 && !game.trickComplete;
}

// The reason why the last clicked card was refused, or an empty string.
function blockedReason(game) {
  return game.inspectedIllegalCard?.reason || "";
}

// ---- status bar ----

function statusHeadline(game) {
  const name = (seat) => playerName(game, seat);
  if (game.phase === "bidding") {
    const seat = game.bidding.currentPlayer;
    return seat === 0 ? t("table.status.yourBid") : t("table.status.bidding", { player: name(seat) });
  }
  if (game.phase === "call") {
    return game.taker === 0 ? t("table.status.yourCall") : t("table.status.calling", { player: name(game.taker) });
  }
  if (game.phase === "dog") {
    return t("table.status.yourDog");
  }
  if (game.phase === "reveal") {
    return t("table.status.dogOf", { player: name(game.taker) });
  }
  if (game.phase === "discard") {
    return t("table.status.discard", { selected: game.selectedDiscard.length, required: game.dogSize || 6 });
  }
  if (game.phase === "passedOut") {
    return t("game.ui.passedOutTitle");
  }
  if (game.phase === "cancelled") {
    return t("game.ui.cancelledTitle");
  }
  if (game.phase === "ended") {
    return t("table.status.ended");
  }
  if (game.trickComplete) {
    const winner = trickWinner(game)?.player ?? game.leader;
    return winner === 0 ? t("table.status.youTake") : t("table.status.takes", { player: name(winner) });
  }
  if (game.currentPlayer !== 0) {
    return t("table.status.playing", { player: name(game.currentPlayer) });
  }
  const lead = findLeadCard(game.trick);
  return lead ? t("table.status.yourTurnSuit", { suit: lead.suitName }) : t("table.status.yourLead");
}

function renderStatusBar(game) {
  const chips = [];
  if (game.taker !== null && game.contract) {
    chips.push(t("table.status.contract", { contract: bidLabel(game.contract.id), player: playerName(game, game.taker) }));
  }
  if (game.calledCard) {
    chips.push(t("table.status.called", { card: cardShort(game.calledCard) }));
  }
  chips.push(t("table.status.deal", { number: game.dealNumber || 1 }));
  if (game.phase === "playing") {
    chips.push(t("table.status.trick", { number: Math.min(game.trickNumber, game.totalTricks), total: game.totalTricks }));
  }
  const yourTurn =
    isUserPlaying(game) || (game.phase === "bidding" && game.bidding.currentPlayer === 0) || isDiscarding(game);
  return `
    <button type="button" class="icon-button menu-button" data-action="toggle-menu" aria-expanded="${tableState.navOpen}" aria-label="${escapeHtml(t("table.nav.menu"))}">≡</button>
    <h1 class="sr-only">${escapeHtml(t(game.kind === "guided" ? "game.mode.guided" : "game.mode.versus"))}</h1>
    <p class="status-headline${yourTurn ? " your-turn" : ""}">${escapeHtml(statusHeadline(game))}</p>
    <ul class="status-chips">${chips.map((chip) => `<li>${escapeHtml(chip)}</li>`).join("")}</ul>
  `;
}

// ---- felt ----

function seatBadges(game, seat) {
  const badges = [];
  if (game.dealer === seat) {
    badges.push(
      `<span class="badge badge-dealer" title="${escapeHtml(t("table.seat.dealer"))}"><span aria-hidden="true">${escapeHtml(
        t("table.seat.dealerMark")
      )}</span><span class="sr-only">${escapeHtml(t("table.seat.dealer"))}</span></span>`
    );
  }
  if (game.taker === seat) {
    badges.push(`<span class="badge badge-taker">${escapeHtml(t("game.role.taker"))}</span>`);
  } else if (game.taker !== null && publicTeam(game, 0, seat) === "taker") {
    badges.push(`<span class="badge badge-taker">${escapeHtml(t("game.role.partner"))}</span>`);
  }
  const handful = (game.handfuls || []).find((item) => item.player === seat);
  if (handful) {
    badges.push(`<span class="badge">${escapeHtml(handful.level)}</span>`);
  }
  return badges.join("");
}

function seatBubble(game, seat) {
  if (game.phase !== "bidding" && game.phase !== "call") {
    return "";
  }
  const entry = [...(game.bidding?.history || [])].reverse().find((item) => item.player === seat);
  return entry ? `<span class="bubble">${escapeHtml(bidLabel(entry.bid))}</span>` : "";
}

function renderSeat(game, seat, winner) {
  const leads = winner?.player === seat;
  const turn =
    !game.trickComplete &&
    ((game.phase === "playing" && game.currentPlayer === seat) ||
      (game.phase === "bidding" && game.bidding.currentPlayer === seat));
  const tricks = game.players[seat].tricks || 0;
  const classes = ["seat", `seat-${seatPosition(game, seat)}`, turn ? "is-turn" : "", leads ? "is-winner" : ""]
    .filter(Boolean)
    .join(" ");
  return `
    <div class="${classes}">
      <div class="seat-plate">
        <span class="seat-name">${escapeHtml(playerName(game, seat))}</span>${seatBadges(game, seat)}${
          tricks ? `<span class="seat-tricks">${escapeHtml(t("table.seat.tricks", { count: tricks }))}</span>` : ""
        }
      </div>
      ${seatBubble(game, seat)}
    </div>
  `;
}

// The cards of the trick, each on the side of its seat so that they can be compared at a glance.
function renderTrick(game, winner) {
  return game.trick
    .map((entry) => {
      const leads = winner?.player === entry.player;
      return `
        <div class="trick-card at-${seatPosition(game, entry.player)}${leads ? " is-winner" : ""}">
          <span class="sr-only">${escapeHtml(playerName(game, entry.player))}</span>
          ${renderMiniCard(entry.card, "felt-card")}${
            leads
              ? `<span class="leads-mark">${escapeHtml(t(game.trickComplete ? "table.seat.takes" : "table.seat.leads"))}</span>`
              : ""
          }
        </div>`;
    })
    .join("");
}

function renderCardRow(cards, label) {
  return `<div class="felt-cards" role="group" aria-label="${escapeHtml(label)}">${cards
    .map((card) => renderMiniCard(card))
    .join("")}</div><p class="felt-caption">${escapeHtml(label)}</p>`;
}

function renderFeltCenter(game) {
  if (game.phase === "dog" || game.phase === "reveal") {
    return renderCardRow(game.revealedDog?.length ? game.revealedDog : game.dog, t("table.felt.dog"));
  }
  if (game.phase === "cancelled") {
    const seat = game.cancelled.player;
    return renderCardRow(game.players[seat].hand, t("game.ui.cancelledDetail", { player: playerName(game, seat) }));
  }
  if ((game.phase === "bidding" || game.phase === "call") && game.dog.length > 0) {
    return `<div class="felt-backs" role="img" aria-label="${escapeHtml(
      t("table.felt.hiddenDog", { count: game.dog.length })
    )}">${game.dog.map(renderCardBack).join("")}</div><p class="felt-caption">${escapeHtml(t("table.felt.dog"))}</p>`;
  }
  return "";
}

function renderFelt(game) {
  const winner = game.trick.length > 0 ? trickWinner(game) : null;
  // The whole felt collects too; the button of the action bar is the one that is announced.
  const collect = game.trickComplete
    ? `<button type="button" class="collect-surface" data-action="collect-trick" tabindex="-1" aria-hidden="true"></button>`
    : "";
  return `
    <section class="felt players-${game.players.length}" aria-label="${escapeHtml(t("table.felt.label"))}">
      ${game.players.map((_, seat) => renderSeat(game, seat, winner)).join("")}
      <div class="felt-center">${renderFeltCenter(game)}</div>
      <div class="trick">${renderTrick(game, winner)}</div>
      ${collect}
    </section>
  `;
}

// ---- action bar ----

function playedSentence(game, entry) {
  return tSeat("game.play.playedBy", entry.player, { player: playerName(game, entry.player), card: cardName(entry.card) });
}

function actionButton(action, label, { kind = "ghost", data = {}, disabled = false, ariaLabel = "" } = {}) {
  const attributes = Object.entries(data)
    .map(([name, value]) => ` data-${name}="${escapeHtml(value)}"`)
    .join("");
  return `<button type="button" class="${kind}-button" data-action="${escapeHtml(action)}"${attributes}${
    ariaLabel ? ` aria-label="${escapeHtml(ariaLabel)}"` : ""
  }${disabled ? " disabled" : ""}>${escapeHtml(label)}</button>`;
}

function bidButtons(game) {
  return [...nextContractOptions(game.bidding.highestContractId), PASS_BID]
    .map((contractId) =>
      actionButton("place-bid", bidLabel(contractId), {
        data: { contract: contractId },
        ariaLabel: bidFullLabel(contractId),
      })
    )
    .join("");
}

function lastBidText(game) {
  const bidding = game.bidding;
  return bidding.highestContractId
    ? t("table.action.highestBid", {
        player: playerName(game, bidding.highestBidder),
        contract: CONTRACTS[bidding.highestContractId].name,
      })
    : t("table.action.noBid");
}

function reviewMessage(game) {
  const feedback = game.lastUserFeedback;
  if (!feedback || feedback.trickNumber !== game.trickNumber || !coachAllowsReview()) {
    return null;
  }
  return { tone: feedback.tone, text: t("table.action.review", { title: feedback.title, detail: feedback.detail }) };
}

// The suggested discard once it has been applied to the hand, on narrow screens only.
function appliedDiscard(game) {
  const known = tableState.computed.discard;
  if (!matches(NARROW_QUERY) || !coachAllowsHint() || known?.key !== discardKey(game)) {
    return null;
  }
  const same = known.value.length === game.selectedDiscard.length && known.value.every((id) => game.selectedDiscard.includes(id));
  return same ? game.players[0].hand.filter((card) => known.value.includes(card.id)) : null;
}

function discardContent(game, content, say) {
  const required = game.dogSize || 6;
  const reason = blockedReason(game);
  const applied = appliedDiscard(game);
  if (tableState.thinking === "discard") {
    say(t("table.coach.thinking"));
  } else if (reason) {
    say(reason, "danger");
  } else if (applied) {
    say(t("table.action.coachDiscard", { points: pointsText(pointsOf(applied)) }));
  } else {
    say(t("table.action.discard", { count: required }));
  }
  if (applied) {
    content.buttons = whyButton();
  } else if (coachAllowsHint()) {
    content.buttons = actionButton("apply-discard-suggestion", t("table.action.suggestion"), {
      disabled: tableState.thinking === "discard",
    });
  }
  content.buttons += actionButton("confirm-discard", t("table.action.confirmDiscard", { selected: game.selectedDiscard.length, required }), {
    kind: "primary",
    disabled: game.selectedDiscard.length !== required,
  });
}

// The one message and the buttons of the current step.
function actionContent(game) {
  const content = { message: "", tone: "info", buttons: "" };
  const say = (text, tone = "info") => Object.assign(content, { message: text, tone });

  if (game.phase === "bidding") {
    if (game.bidding.currentPlayer === 0) {
      say(lastBidText(game));
      content.buttons = bidButtons(game);
    } else {
      say(lastBidText(game));
    }
  } else if (game.phase === "call") {
    if (game.taker === 0) {
      say(t("game.call.prompt"));
      content.buttons = callableCards(game, 0)
        .map((cardId) => actionButton("call-card", cardName(cardById(cardId)), { data: { "card-id": cardId } }))
        .join("");
    } else {
      say(t("game.ui.callWaiting"));
    }
  } else if (game.phase === "dog") {
    say(t("table.action.takeDog", { count: game.dogSize || 6 }));
    content.buttons = actionButton("take-dog", t("table.action.takeDogButton"), { kind: "primary" });
  } else if (game.phase === "reveal") {
    say(t("game.ui.revealDetail", { player: playerName(game, game.taker) }));
    content.buttons = actionButton("continue-reveal", t("game.ui.continueDeal"), { kind: "primary" });
  } else if (isDiscarding(game)) {
    discardContent(game, content, say);
  } else if (game.phase === "playing") {
    playingContent(game, content, say);
  } else if (game.phase === "ended") {
    content.buttons =
      actionButton("next-deal", t("game.ui.nextDeal"), { kind: "primary" }) +
      (game.initialDeal
        ? actionButton("replay-deal", t("game.ui.replayDeal")) +
          actionButton("start-comparison", t("table.compare.button"), { disabled: Boolean(tableState.comparison) })
        : "");
  } else {
    say(
      game.phase === "cancelled"
        ? t("game.ui.cancelledDetail", { player: playerName(game, game.cancelled.player) })
        : t("game.ui.passedOutDetail")
    );
    content.buttons = actionButton("next-deal", t("game.ui.nextDeal"), { kind: "primary" });
  }
  return content;
}

// Under the narrow layout the panel is a sheet: the advice is said next to the hand instead.
function hintLine(analysis) {
  const card = cardName(analysis.card);
  return Number.isFinite(analysis.contractRate)
    ? t("table.action.coachLine", { card, rate: Math.round(analysis.contractRate * PERCENT) })
    : t("table.action.coachCard", { card });
}

function whyButton() {
  return actionButton("open-why", t("table.action.why"));
}

function playingContent(game, content, say) {
  const narrow = matches(NARROW_QUERY);
  const review = reviewMessage(game);
  const reason = blockedReason(game);
  const handful = availableHandful(game, 0);
  const selected = game.players[0].hand.find((card) => card.id === tableState.selectedCardId);
  const userTurn = isUserPlaying(game);
  const hint = userTurn && coachAllowsHint() ? game.hint?.[0] : null;
  let advised = false;

  if (reason) {
    say(t("table.action.blocked", { title: game.inspectedIllegalCard.title, reason }), "danger");
  } else if (tableState.thinking === "hint") {
    say(t("table.coach.thinking"));
  } else if (narrow && hint) {
    say(hintLine(hint));
    advised = true;
  } else if (handful) {
    say(t("table.action.handful", { level: handful.level }));
  } else if (review) {
    say(review.text, review.tone);
    advised = narrow;
  } else if (userTurn) {
    say(t(findLeadCard(game.trick) ? "table.action.play" : "table.action.lead"));
  } else if (game.trickComplete) {
    say(t("table.action.collectHint"));
  } else {
    say(game.lastPlay ? playedSentence(game, game.lastPlay) : t("table.action.wait"));
  }

  if (game.trickComplete) {
    content.buttons += actionButton("collect-trick", t("table.felt.collect"), { kind: "primary", data: { "focus-key": "collect" } });
  }
  if (handful) {
    content.buttons += actionButton("announce-handful", t("table.action.announce"));
  }
  if (advised) {
    content.buttons += whyButton();
  } else if (userTurn && coachAllowsHint()) {
    content.buttons += actionButton("hint", t("table.action.askCoach"), { disabled: tableState.thinking === "hint" });
  }
  if (userTurn && selected) {
    content.buttons += actionButton("play-selected", t("table.action.playCard", { card: cardName(selected) }), {
      kind: "primary",
      data: { "card-id": selected.id },
    });
  }
}

function renderActionBar(game) {
  const content = actionContent(game);
  return `
    <p class="action-message tone-${escapeHtml(content.tone)}" id="${ACTION_MESSAGE_ID}">${escapeHtml(content.message)}</p>
    <div class="action-buttons">${content.buttons}</div>
  `;
}

// ---- hand ----

function handGroupKey(card) {
  return card.type === "suit" ? card.suit : "trumps";
}

function handLegalIds(game) {
  const hand = game.players[0].hand;
  if (isDiscarding(game)) {
    return new Set(discardableCards(hand, game.dogSize || 6).map((card) => card.id));
  }
  // Legality only matters on the user's turn; elsewhere the hand stays unchanged.
  return new Set((isUserPlaying(game) ? legalCardsFor(game, 0) : hand).map((card) => card.id));
}

function advisedIds(game) {
  if (isDiscarding(game)) {
    return new Set(computedDiscard(game) || []);
  }
  return new Set(isUserPlaying(game) && game.hint?.[0] ? [game.hint[0].card.id] : []);
}

function handCardButton(game, card, legal, advised) {
  const discarding = isDiscarding(game);
  const isLegal = legal.has(card.id);
  let title = cardName(card);
  if (!isLegal) {
    title = discarding ? discardProtectionReason(card) : illegalReasonFor(game, 0, card);
  }
  return renderCardButton(card, {
    legal: isLegal,
    selected: discarding ? game.selectedDiscard.includes(card.id) : tableState.selectedCardId === card.id,
    pressed: discarding ? game.selectedDiscard.includes(card.id) : null,
    best: advised.has(card.id),
    inspected: game.inspectedIllegalCard?.cardId === card.id,
    action: discarding ? "toggle-discard" : "play-card",
    describedBy: ACTION_MESSAGE_ID,
    title,
  });
}

function renderHand(game) {
  const hand = game.players[0].hand;
  if (hand.length === 0) {
    return "";
  }
  const legal = handLegalIds(game);
  const advised = advisedIds(game);
  const rowCount = Math.ceil(hand.length / HAND_ROW_SIZE);
  const rowSize = Math.ceil(hand.length / rowCount);
  const rows = [];
  for (let start = 0; start < hand.length; start += rowSize) {
    const slots = hand.slice(start, start + rowSize).map((card, index) => {
      const previous = hand[start + index - 1];
      const groupStart = previous && handGroupKey(previous) !== handGroupKey(card);
      return `<div class="hand-slot${groupStart ? " group-start" : ""}">${handCardButton(game, card, legal, advised)}</div>`;
    });
    rows.push(`<div class="hand-row">${slots.join("")}</div>`);
  }
  return `<div class="hand-fan${hand.length > LARGE_HAND_SIZE ? " hand-large" : ""}" role="group" aria-label="${escapeHtml(
    t("table.hand.label", { count: hand.length })
  )}">${rows.join("")}</div>`;
}

function renderGameRegions(mode) {
  const game = ensureGame(mode);
  syncTableState(game);
  const ended = game.phase === "ended";
  return {
    status: renderStatusBar(game),
    felt: ended ? renderFinalSummary(game) : renderFelt(game),
    actions: renderActionBar(game),
    hand: renderHand(game),
    panel: renderGamePanel(game),
  };
}

registerActions({
  "play-card": (element, event) => activateCard(element.dataset.cardId, event),
  "play-selected": (element) => playUserCard(element.dataset.cardId),
  "collect-trick": () => collectTrick(),
  "hint": () => requestHint(),
  "open-why": () => openSidePanel("coach"),
  "toggle-discard": (element) => toggleDiscard(element.dataset.cardId),
  "apply-discard-suggestion": () => applyDiscardSuggestion(),
  "confirm-discard": () => confirmDiscard(),
  "take-dog": () => takeDog(),
  "place-bid": (element) => placeBid(element.dataset.contract),
  "announce-handful": () => announceHandful(0),
  "call-card": (element) => callCard(element.dataset.cardId),
  "continue-reveal": () => continueAfterReveal(),
  "next-deal": () => startNextDeal(),
  "replay-deal": () => replayDeal(),
  "toggle-menu": () => toggleMenu(),
});
