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

// ---- advice on request ----

// The decision a request for advice was made about; the next one needs a new request.
const adviceRequest = { key: "" };

function decisionKey(game) {
  return `${game.id}|${game.phase}|${game.phase === "bidding" ? game.bidding.history.length : 0}`;
}

// Without the panel beside the table, the advice is said in the action bar and "why" opens it.
function adviceInBar() {
  return matches(NARROW_QUERY) || state.settings.sidePanelCollapsed;
}

// A guided game shows the advice; a free game only once it has been asked for.
function adviceWanted(game) {
  return game.kind !== "versus" || adviceRequest.key === decisionKey(game);
}

function askAdvice() {
  const game = getCurrentGame();
  if (!game || !coachAllowsHint()) {
    return;
  }
  adviceRequest.key = decisionKey(game);
  if (isDiscarding(game)) {
    applyDiscardSuggestion();
    return;
  }
  // Opening a collapsed panel would move the buttons of the decision.
  if (!adviceInBar()) {
    openSidePanel("coach");
    return;
  }
  // The sheet stays closed, so the panel does not compute the bidding advice by itself.
  state.settings.sidePanel = "coach";
  if (game.phase === "bidding") {
    const key = `${game.id}|${game.bidding.history.length}`;
    tableState.requested.advice = key;
    deferCompute(() => {
      tableState.computed.advice = { key, value: biddingAdvice(game, 0) };
      delete tableState.requested.advice;
      render();
    });
  }
  render();
}

// A pass is explained by the chance of the lowest contract that could be announced.
function biddingLine(advice, estimate) {
  if (estimate) {
    return t("table.action.coachBid", { bid: CONTRACTS[advice.recommended].name, rate: displayRate(estimate.success) });
  }
  const lowest = advice.options.find((contractId) => contractId !== PASS_BID);
  return lowest
    ? t("table.action.coachPass", { contract: CONTRACTS[lowest].name, rate: displayRate(advice.estimates[lowest].success) })
    : t("table.action.coachPassOnly");
}

// The coach buttons of a bidding or calling decision, and its advice in one line. The buttons never come or go
// during the decision: a button that cannot act is only marked as such.
function adviceContent(game, content, say) {
  if (!coachAllowsHint()) {
    return;
  }
  const wanted = adviceWanted(game);
  if (game.kind === "versus") {
    content.coach += actionButton("ask-advice", t("table.action.askCoach"), { disabled: wanted });
  }
  if (!adviceInBar()) {
    return;
  }
  const known = tableState.computed.advice;
  const ready = wanted && (game.phase === "call" || known?.key === `${game.id}|${game.bidding.history.length}`);
  if (ready && game.phase === "call") {
    say(t("table.action.coachCall", { card: cardName(cardById(suggestedCall(game).cardId)) }));
  } else if (ready) {
    const estimate = known.value.estimates[known.value.recommended];
    say(biddingLine(known.value, estimate));
  } else if (wanted && game.kind === "versus") {
    say(t("table.coach.thinking"));
  }
  content.coach += whyButton(!ready && game.kind === "versus");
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

// One slot per card to put aside; a filled one gives its card back.
function renderDiscardSlots(game) {
  const required = game.dogSize || 6;
  const cards = game.selectedDiscard.map((id) => game.players[0].hand.find((card) => card.id === id)).filter(Boolean);
  const slots = Array.from({ length: required }, (_, index) => {
    const card = cards[index];
    if (!card) {
      return `<li class="discard-slot empty"><span class="sr-only">${escapeHtml(t("table.felt.emptySlot"))}</span></li>`;
    }
    return `<li class="discard-slot"><button type="button" class="discard-take" data-action="toggle-discard" data-card-id="${escapeHtml(
      card.id
    )}" data-focus-key="slot" aria-label="${escapeHtml(t("table.felt.takeBack", { card: cardName(card) }))}">${renderMiniCard(card)}</button></li>`;
  });
  return `<ol class="discard-slots" aria-label="${escapeHtml(t("table.felt.discard"))}">${slots.join("")}</ol>
    <p class="felt-caption">${escapeHtml(t("table.felt.safe", { points: pointsText(pointsOf(cards)) }))}</p>`;
}

function renderFeltCenter(game) {
  if (isDiscarding(game)) {
    return renderDiscardSlots(game);
  }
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
      <div class="felt-center${isDiscarding(game) ? " is-discard" : ""}">${renderFeltCenter(game)}</div>
      <div class="trick">${renderTrick(game, winner)}</div>
      ${collect}
    </section>
  `;
}

// ---- action bar ----

function leadPrompt(game) {
  const hand = game.players[0].hand;
  const legal = new Set(legalCardsFor(game, 0).map((card) => card.id));
  if (!game.calledCard || legal.size === hand.length) {
    return t("table.action.lead");
  }
  const holdsCalled = hand.some((card) => card.id === game.calledCard.id);
  return t(holdsCalled ? "table.action.leadExceptCalled" : "table.action.leadExceptSuit", { suit: game.calledCard.suitName });
}

function playedSentence(game, entry) {
  return tSeat("game.play.playedBy", entry.player, { player: playerName(game, entry.player), card: cardName(entry.card) });
}

function actionButton(action, label, { kind = "ghost", data = {}, disabled = false, ariaLabel = "" } = {}) {
  const attributes = Object.entries(data)
    .map(([name, value]) => ` data-${name}="${escapeHtml(value)}"`)
    .join("");
  return `<button type="button" class="${kind}-button" data-action="${escapeHtml(action)}"${attributes}${
    ariaLabel ? ` aria-label="${escapeHtml(ariaLabel)}"` : ""
  }${disabled ? ' aria-disabled="true"' : ""}>${escapeHtml(label)}</button>`;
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
  // The comparison sits with the pending review, then with the trick once it is collected.
  const reviewed =
    game.pendingUserReview?.trickNumber === feedback.trickNumber
      ? game.pendingUserReview
      : game.trickReviews.find((review) => review.trickNumber === feedback.trickNumber)?.userReview;
  const detail = reviewReason(reviewed, feedback.detail);
  return { tone: feedback.tone, text: t("table.action.review", { title: feedback.title, detail }) };
}

// The suggested discard while it is the one selected in the hand.
function appliedDiscard(game) {
  const known = tableState.computed.discard;
  if (!coachAllowsHint() || known?.key !== discardKey(game)) {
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
  } else if (applied && adviceInBar()) {
    say(t("table.action.coachDiscard", { points: pointsText(pointsOf(applied)) }));
  } else {
    // The feedback of the game says why a discard was refused.
    say(game.feedback || t("table.action.discard", { count: required }));
  }
  if (coachAllowsHint()) {
    const asked = game.kind === "versus";
    content.coach = actionButton(asked ? "ask-advice" : "apply-discard-suggestion", t(asked ? "table.action.askCoach" : "table.action.suggestion"), {
      disabled: Boolean(applied) || tableState.thinking === "discard",
    });
    if (adviceInBar()) {
      content.coach += whyButton(!applied && game.kind === "versus");
    }
  }
  content.buttons = actionButton("confirm-discard", t("table.action.confirmDiscard", { selected: game.selectedDiscard.length, required }), {
    kind: "primary",
    disabled: game.selectedDiscard.length !== required,
  });
}

// The one message and the buttons of the current step.
function actionContent(game) {
  const content = { message: "", tone: "info", buttons: "", coach: "", coachFirst: false };
  const say = (text, tone = "info") => Object.assign(content, { message: text, tone });

  if (game.phase === "bidding") {
    if (game.bidding.currentPlayer === 0) {
      const guidance = [t("game.first.feedback"), t("game.bidding.tooLow")].includes(game.feedback);
      say(guidance ? game.feedback : lastBidText(game));
      content.buttons = bidButtons(game);
      adviceContent(game, content, say);
    } else {
      say(lastBidText(game));
    }
  } else if (game.phase === "call") {
    if (game.taker === 0) {
      say(t("game.call.prompt"));
      content.buttons = callableCards(game, 0)
        .map((cardId) => actionButton("call-card", cardName(cardById(cardId)), { data: { "card-id": cardId } }))
        .join("");
      adviceContent(game, content, say);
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
    content.coachFirst = true;
    discardContent(game, content, say);
  } else if (game.phase === "playing") {
    content.coachFirst = true;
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
    ? t("table.action.coachLine", { card, rate: displayRate(analysis.contractRate) })
    : t("table.action.coachCard", { card });
}

function whyButton(disabled = false) {
  return actionButton("open-why", t("table.action.why"), { disabled });
}

// A finger raises a card before playing it: the button that plays it has its place from the start of the turn.
function playSlot(game) {
  const selected = game.players[0].hand.find((card) => card.id === tableState.selectedCardId);
  if (!selected && !matches(COARSE_POINTER_QUERY)) {
    return "";
  }
  return actionButton("play-selected", selected ? t("table.action.playCard", { card: cardName(selected) }) : t("table.action.playSelected"), {
    kind: "primary",
    data: selected ? { "card-id": selected.id } : {},
    disabled: !selected,
  });
}

function playingContent(game, content, say) {
  const inBar = adviceInBar();
  const review = reviewMessage(game);
  const reason = blockedReason(game);
  const handful = availableHandful(game, 0);
  const userTurn = isUserPlaying(game);
  const hint = userTurn && coachAllowsHint() ? game.hint?.[0] : null;
  let advised = false;

  if (reason) {
    say(t("table.action.blocked", { title: game.inspectedIllegalCard.title, reason }), "danger");
  } else if (tableState.thinking === "hint") {
    say(t("table.coach.thinking"));
  } else if (inBar && hint) {
    say(hintLine(hint));
    advised = true;
  } else if (handful) {
    say(t("table.action.handful", { level: handful.level }));
  } else if (review) {
    say(review.text, review.tone);
    advised = inBar;
  } else if (userTurn) {
    say(findLeadCard(game.trick) ? t("table.action.play") : leadPrompt(game));
  } else if (game.trickComplete) {
    say(t("table.action.collectHint"));
  } else {
    say(game.lastPlay ? playedSentence(game, game.lastPlay) : t("table.action.wait"));
  }

  if (game.trickComplete) {
    content.buttons += actionButton("collect-trick", t("table.felt.collect"), { kind: "primary", data: { "focus-key": "collect" } });
  }
  // Once announced, the button stays in place until the card of that turn is played.
  const announced = userTurn && game.trickNumber === 1 && (game.handfuls || []).some((item) => item.player === 0);
  if (handful || announced) {
    content.buttons += actionButton("announce-handful", t("table.action.announce"), { disabled: !handful });
  }
  if (userTurn && coachAllowsHint()) {
    content.coach += actionButton("hint", t("table.action.askCoach"), {
      disabled: Boolean(hint) || tableState.thinking === "hint",
    });
  }
  if (inBar && ((userTurn && coachAllowsHint()) || advised)) {
    content.coach += whyButton(!advised);
  }
  if (userTurn) {
    content.buttons += playSlot(game);
  }
}

// Two groups, so that the coach and the decision keep their places; narrow phones stack them.
function actionGroups(content) {
  const groups = [
    ["action-choices", content.buttons],
    ["action-coach", content.coach],
  ];
  return (content.coachFirst ? groups.reverse() : groups)
    .filter(([, buttons]) => buttons)
    .map(([name, buttons]) => `<div class="action-group ${name}">${buttons}</div>`)
    .join("");
}

function renderActionBar(game) {
  const content = actionContent(game);
  return `
    <p class="action-message tone-${escapeHtml(content.tone)}" id="${ACTION_MESSAGE_ID}">${escapeHtml(content.message)}</p>
    <div class="action-buttons">${actionGroups(content)}</div>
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
  if (!coachAllowsHint()) {
    return new Set();
  }
  if (isDiscarding(game)) {
    return new Set((adviceWanted(game) && computedDiscard(game)) || []);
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
    idle: !discarding && !isUserPlaying(game),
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
  "ask-advice": () => askAdvice(),
  "open-why": () => openSidePanel("coach"),
  "toggle-discard": (element) => toggleDiscard(element.dataset.cardId),
  "apply-discard-suggestion": () => applyDiscardSuggestion(),
  "confirm-discard": () => confirmDiscard(),
  "take-dog": () => takeDog(),
  "place-bid": (element, event) => placeBid(element.dataset.contract, event),
  "announce-handful": () => announceHandful(0),
  "call-card": (element, event) => callCard(element.dataset.cardId, event),
  "continue-reveal": () => continueAfterReveal(),
  "next-deal": () => startNextDeal(),
  "replay-deal": () => replayDeal(),
  "toggle-menu": () => toggleMenu(),
});
