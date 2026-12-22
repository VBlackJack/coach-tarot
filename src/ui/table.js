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

function handRuleHint(game) {
  if (!game || game.phase !== "playing") {
    return "";
  }
  if (game.trickComplete) {
    return "Le pli est complet: attendez le ramassage.";
  }
  if (game.currentPlayer !== 0) {
    return "Les cartes seront jouables à votre tour.";
  }

  const hand = game.players[0].hand;
  const legalCards = legalCardsFor(game, 0);
  const lead = findLeadCard(game.trick);
  const blocked = hand.find((card) => !legalCards.some((legal) => legal.id === card.id));
  if (blocked) {
    return illegalReasonFor(game, 0, blocked);
  }
  if (!lead) {
    return "Vous entamez: choisissez la couleur ou l'atout qui prépare le mieux la suite.";
  }
  return `Vous respectez la demande: ${lead.type === "trump" ? "Atout" : lead.suitName}.`;
}

function turnContext(game) {
  const lead = findLeadCard(game.trick);
  const leadText = lead
    ? `Couleur demandée: ${lead.type === "trump" ? "Atout" : lead.suitName}.`
    : "Le joueur qui entame choisit la couleur du pli.";

  if (game.phase === "bidding") {
    const isUser = game.bidding.currentPlayer === 0;
    return {
      tone: isUser ? "your-turn" : "waiting",
      title: isUser ? "À vous d'enchérir" : `${playerName(game, game.bidding.currentPlayer)} prépare son annonce`,
      detail: isUser ? "Choisissez un contrat ou passez selon la force de votre main." : "Les enchères avancent automatiquement.",
    };
  }
  if (game.phase === "dog") {
    return {
      tone: "your-turn",
      title: "Contrat à confirmer",
      detail: "Prenez le chien pour préparer votre écart.",
    };
  }
  if (game.phase === "discard") {
    return {
      tone: "your-turn",
      title: "Écart à préparer",
      detail: `Sélectionnez exactement ${game.dogSize || 6} cartes autorisées.`,
    };
  }
  if (game.phase === "passedOut") {
    return {
      tone: "neutral",
      title: t("game.ui.passedOutTitle"),
      detail: t("game.ui.passedOutDetail"),
    };
  }
  if (game.phase === "cancelled") {
    return {
      tone: "neutral",
      title: t("game.ui.cancelledTitle"),
      detail: t("game.ui.cancelledDetail", { player: playerName(game, game.cancelled.player) }),
    };
  }
  if (game.phase === "call") {
    return {
      tone: game.taker === 0 ? "your-turn" : "waiting",
      title: t("game.ui.callTitle"),
      detail: game.taker === 0 ? t("game.call.prompt") : t("game.ui.callWaiting"),
    };
  }
  if (game.phase === "reveal") {
    return {
      tone: "your-turn",
      title: t("game.ui.revealTitle"),
      detail: t("game.ui.revealDetail", { player: playerName(game, game.taker) }),
    };
  }
  if (game.phase === "ended") {
    const userScore = game.finalScore ? playerFinalScore(game, 0) : 0;
    return {
      tone: "neutral",
      title: "Partie terminée",
      detail: game.finalScore
        ? `${game.finalScore.success ? "Contrat gagné" : "Contrat chuté"}: votre marque ${formatSignedPoints(
            userScore
          )}.`
        : "La donne est terminée.",
    };
  }
  if (game.trickComplete && game.trick.length === game.players.length) {
    const winner = getWinningEntry(game.trick)?.player ?? game.leader;
    return {
      tone: "neutral",
      title: "Pli complet",
      detail: `${playerName(game, winner)} va ramasser le pli.`,
    };
  }
  if (game.currentPlayer === 0) {
    return {
      tone: "your-turn",
      title: "À vous de jouer",
      detail: leadText,
    };
  }
  return {
    tone: "waiting",
    title: `${playerName(game, game.currentPlayer)} réfléchit`,
    detail: "Votre main se réactive automatiquement à votre tour.",
  };
}

function renderTurnBanner(game) {
  const context = turnContext(game);
  const detail = game.trickComplete ? context.detail : game.feedback || context.detail;
  const calledText = game.calledCard ? ` · Appel ${cardShort(game.calledCard)}` : "";
  const modeLabel = game.kind === "guided" ? "Guidé" : game.kind === "versus" ? "Libre" : "";
  return `
    <section class="turn-banner ${context.tone}" aria-live="polite">
      <span class="status-dot" aria-hidden="true"></span>
      <div>
        <strong>${escapeHtml(context.title)}</strong>
        <span>${escapeHtml(detail)}</span>
      </div>
      ${modeLabel ? `<div class="mode-marker"><span>Mode</span><strong>${escapeHtml(modeLabel)}</strong></div>` : ""}
      ${
        game.taker !== null && game.contract
          ? `<div class="contract-marker"><span>Preneur</span><strong>${escapeHtml(playerName(game, game.taker))}</strong><small>${escapeHtml(game.contract.name + calledText)}</small></div>`
          : ""
      }
    </section>
  `;
}

function currentActionContext(game) {
  if (!game || FINISHED_PHASES.includes(game.phase)) {
    return null;
  }
  if (game.phase === "bidding" && game.bidding.currentPlayer === 0) {
    return {
      title: "À faire maintenant",
      detail: "Choisissez une enchère ou passez.",
      action: null,
    };
  }
  if (game.phase === "dog" && game.taker === 0) {
    return {
      title: "À faire maintenant",
      detail: `Prenez le chien, puis préparez un écart de ${game.dogSize || 6} cartes.`,
      action: { label: "Prendre le chien", name: "take-dog" },
    };
  }
  if (game.phase === "discard" && game.taker === 0) {
    const requiredDiscard = game.dogSize || 6;
    const detail = game.inspectedIllegalCard
      ? "Carte protégée: l'explication est affichée sous votre main."
      : `Sélectionnez ${requiredDiscard} cartes autorisées pour l'écart.`;
    return {
      title: "À faire maintenant",
      detail,
      action: {
        label: `Valider (${game.selectedDiscard.length}/${requiredDiscard})`,
        name: "confirm-discard",
        disabled: game.selectedDiscard.length !== requiredDiscard,
      },
    };
  }
  const userHandful = availableHandful(game, 0);
  if (userHandful) {
    return {
      title: "À faire maintenant",
      detail: `Votre main permet une ${userHandful.level}. Annoncez-la avant de jouer la première carte.`,
      action: { label: "Annoncer", name: "announce-handful" },
    };
  }
  if (game.phase === "playing" && game.currentPlayer === 0 && !game.trickComplete) {
    const detail = game.inspectedIllegalCard
      ? "Carte bloquée: l'explication est affichée sous votre main."
      : "Jouez une carte autorisée ou demandez l'analyse du coach.";
    return {
      title: "À faire maintenant",
      detail,
      action: coachAllowsHint() ? { label: "Analyser ma main", name: "hint", secondary: true } : null,
    };
  }
  return null;
}

function renderNowPanel(game) {
  const action = currentActionContext(game);
  if (!action || game.phase === "bidding") {
    return "";
  }

  return `
    <section class="now-panel panel" aria-live="polite">
      <div>
        <span>Action</span>
        <h2>${escapeHtml(action.title)}</h2>
        <p>${escapeHtml(action.detail)}</p>
      </div>
      ${
        action.action
          ? `<button class="${action.action.secondary ? "ghost-button" : "primary-button"}" data-action="${escapeHtml(action.action.name)}" ${action.action.disabled ? "disabled" : ""}>${escapeHtml(action.action.label)}</button>`
          : ""
      }
    </section>
  `;
}

function renderTrickSequence(game) {
  const trickByPlayer = new Map(game.trick.map((entry, index) => [entry.player, { ...entry, order: index + 1 }]));
  return `
    <div class="trick-sequence trick-sequence-panel" aria-label="Chronologie du pli">
      ${trickOrder(game)
        .map((playerIndex, index) => {
          const entry = trickByPlayer.get(playerIndex);
          const status = entry
            ? "played"
            : game.currentPlayer === playerIndex && !game.trickComplete
              ? "current"
              : "pending";
          const statusText = entry ? cardShort(entry.card) : status === "current" ? "Tour" : "Attente";
          return `
            <div class="sequence-chip ${status} team-${escapeHtml(game.players[playerIndex].team)} ${playerIndex === game.taker ? "taker-chip" : ""}">
              <span class="sequence-order">${entry?.order || index + 1}</span>
              <span class="sequence-player">${escapeHtml(playerName(game, playerIndex))}</span>
              <span class="sequence-card">${escapeHtml(statusText)}</span>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderBiddingTableOverlay(game) {
  if (game.phase !== "bidding") {
    return "";
  }

  const currentBidder = game.bidding.currentPlayer;
  const isUser = currentBidder === 0;
  const options = nextContractOptions(game.bidding.highestContractId);
  const highestBid = game.bidding.highestContractId
    ? `${playerName(game, game.bidding.highestBidder)} · ${CONTRACTS[game.bidding.highestContractId].name}`
    : "Aucune enchère";

  return `
    <div class="table-action-overlay bidding-overlay">
      <div class="table-action-copy">
        <span>Enchères</span>
        <strong>${escapeHtml(isUser ? "À vous de parler" : `${playerName(game, currentBidder)} réfléchit`)}</strong>
        <small>${escapeHtml(highestBid)}</small>
      </div>
      <div class="contract-grid table-contract-grid">
        ${options
          .map(
            (contractId) => `
              <button class="chip-button" data-action="place-bid" data-contract="${contractId}" ${
                isUser ? "" : "disabled"
              }>
                ${escapeHtml(CONTRACTS[contractId].name)}
              </button>
            `
          )
          .join("")}
        <button class="chip-button" data-action="place-bid" data-contract="${PASS_BID}" ${
          isUser ? "" : "disabled"
        }>Passe</button>
      </div>
      <div class="bid-history table-bid-history">
        ${game.bidding.history.length === 0
          ? `<span>Aucune annonce pour le moment.</span>`
          : game.bidding.history
              .slice(-5)
              .map(
                (entry) =>
                  `<span>${escapeHtml(playerName(game, entry.player))}: ${escapeHtml(
                    entry.bid === PASS_BID ? "Passe" : CONTRACTS[entry.bid].name
                  )}</span>`
              )
              .join("")}
      </div>
    </div>
  `;
}

function renderFelt(game, contextText = "") {
  const trickByPlayer = new Map(game.trick.map((entry, index) => [entry.player, { ...entry, order: index + 1 }]));
  const currentWinner = game.trick.length > 0 ? getWinningEntry(game.trick) : null;
  const context = turnContext(game);
  const details = contextText || context.detail;
  const feltTitle = game.phase === "bidding" ? "Table des enchères" : context.title;
  const showLastPlay = game.lastPlay && game.lastPlay.trickNumber === game.trickNumber;

  return `
    <section class="felt phase-${escapeHtml(game.phase)} players-${game.playerCount || game.players.length}">
      <div class="felt-status">
        <div>
          <strong>${escapeHtml(feltTitle)}</strong>
          <span>${escapeHtml(details)}</span>
        </div>
        <div class="felt-meta">
          <span class="trick-counter">Pli ${Math.min(game.trickNumber, game.totalTricks || 18)} / ${game.totalTricks || 18}</span>
          ${
            showLastPlay
              ? `<div class="last-play-feed"><strong>Dernier coup</strong><span>${escapeHtml(playerName(game, game.lastPlay.player))} joue ${escapeHtml(cardName(game.lastPlay.card))}</span></div>`
              : ""
          }
        </div>
      </div>
      ${
        currentWinner
          ? `<div class="table-callout ${game.trickComplete ? "complete" : ""}">
              <span>${game.trickComplete ? "Pli" : "Tient"}</span>
              <strong>${escapeHtml(playerName(game, currentWinner.player))}</strong>
              <small>${escapeHtml(cardName(currentWinner.card))}</small>
            </div>`
          : ""
      }
      ${renderBiddingTableOverlay(game)}
      <div class="trick-slots">
        ${game.players.map((player, index) => {
          const entry = trickByPlayer.get(index);
          const card = entry?.card;
          const isLast = game.lastPlay?.player === index && game.lastPlay?.card?.id === card?.id && game.lastPlay?.trickNumber === game.trickNumber;
          const isWinner = currentWinner?.player === index;
          return `
            <div class="slot ${seatPosition(game, index)} ${game.currentPlayer === index && !game.trickComplete ? "active" : ""} ${card ? "has-card" : ""} ${isLast ? "last-play" : ""} ${isWinner ? "provisional-winner" : ""} team-${escapeHtml(player.team)} ${index === game.taker ? "taker-slot" : ""}">
              <span>${escapeHtml(player.name)}${player.team !== "undecided" ? ` · ${escapeHtml(roleLabel(game, index))}` : ""}</span>
              ${
                card
                  ? `<div class="played-slot-card"><span class="play-order">${entry.order}</span>${renderTableCard(card)}</div>`
                  : `<div class="empty-slot"></div>`
              }
            </div>
          `;
        }).join("")}
      </div>
    </section>
  `;
}

function renderHandScrollButtons() {
  return `
    <div class="hand-scroll-buttons" aria-label="Défilement de la main">
      <button class="icon-button hand-scroll-button" data-action="scroll-hand" data-direction="-1" aria-label="Cartes précédentes" title="Cartes précédentes">‹</button>
      <button class="icon-button hand-scroll-button" data-action="scroll-hand" data-direction="1" aria-label="Cartes suivantes" title="Cartes suivantes">›</button>
    </div>
  `;
}

function renderHandActionBar(game, isDiscard, requiredDiscard) {
  if (game.phase === "dog" && game.taker === 0) {
    return `
      <div class="hand-action-bar dog-action-bar">
        <div class="hand-action-copy">
          <span>Chien</span>
          <strong>${escapeHtml(game.dog.length)} cartes à prendre</strong>
          <small>Prenez le chien, puis préparez votre écart.</small>
        </div>
        <div class="dog-cards hand-dog-cards" aria-label="Chien">
          ${game.dog.map((card) => renderMiniCard(card)).join("")}
        </div>
        <div class="hand-action-controls">
          <button class="primary-button" data-action="take-dog">Prendre le chien</button>
        </div>
      </div>
    `;
  }

  if (!isDiscard) {
    return "";
  }

  return `
    <div class="hand-action-bar discard-action-bar">
      <div class="hand-action-copy">
        <span>Écart</span>
        <strong>${escapeHtml(game.selectedDiscard.length)} / ${escapeHtml(requiredDiscard)} cartes sélectionnées</strong>
        <small>Les cartes conseillées par le coach sont surlignées.</small>
      </div>
      <div class="hand-action-controls">
        <button class="ghost-button" data-action="apply-discard-suggestion">Suggestion coach</button>
        <button class="primary-button" data-action="confirm-discard" ${
          game.selectedDiscard.length === requiredDiscard ? "" : "disabled"
        }>Valider l'écart</button>
      </div>
    </div>
  `;
}

function handGroupKey(card) {
  if (card.type === "trump" || card.type === "excuse") {
    return "trumps";
  }
  return card.suit;
}

function handGroupLabel(key) {
  if (key === "trumps") {
    return "Atouts";
  }
  return SUITS.find((suit) => suit.id === key)?.name || "Cartes";
}

function groupedHandCards(hand) {
  const order = ["trumps", ...SUITS.map((suit) => suit.id)];
  const groups = new Map(order.map((key) => [key, []]));
  for (const card of hand) {
    const key = handGroupKey(card);
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(card);
  }
  return order
    .map((key) => ({ key, label: handGroupLabel(key), cards: groups.get(key) || [] }))
    .filter((group) => group.cards.length > 0);
}

function userTurnNeedsFocus(game) {
  return Boolean(game?.phase === "playing" && game.currentPlayer === 0 && !game.trickComplete);
}

function feedbackFromAnalysis(playedAnalysis, bestAnalysisResult) {
  if (!playedAnalysis || !bestAnalysisResult) {
    return {
      tone: "info",
      title: "Carte jouée",
      detail: "Votre coup est enregistré. Le coach pourra l'expliquer après le pli.",
      playedId: playedAnalysis?.card?.id || null,
      bestId: bestAnalysisResult?.card?.id || null,
      score: playedAnalysis?.score || 0,
    };
  }

  const gap = bestAnalysisResult.score - playedAnalysis.score;
  if (gap <= 6) {
    return {
      tone: "success",
      title: "Bon choix",
      detail: playedAnalysis.headline,
      playedId: playedAnalysis.card.id,
      bestId: bestAnalysisResult.card.id,
      score: playedAnalysis.score,
    };
  }
  if (gap <= 18) {
    return {
      tone: "warning",
      title: "Jouable, mais améliorable",
      detail: `${cardName(bestAnalysisResult.card)} était mieux évaluée (${bestAnalysisResult.score} contre ${playedAnalysis.score}).`,
      playedId: playedAnalysis.card.id,
      bestId: bestAnalysisResult.card.id,
      score: playedAnalysis.score,
    };
  }
  return {
    tone: "danger",
    title: "Coup coûteux",
    detail: `Meilleur coup: ${cardName(bestAnalysisResult.card)} (${bestAnalysisResult.score} contre ${playedAnalysis.score}).`,
    playedId: playedAnalysis.card.id,
    bestId: bestAnalysisResult.card.id,
    score: playedAnalysis.score,
  };
}

function renderUserFeedback(game) {
  const feedback = game.lastUserFeedback;
  if (!feedback || feedback.trickNumber !== game.trickNumber) {
    return "";
  }

  return `
    <div class="turn-feedback ${escapeHtml(feedback.tone)}">
      <div>
        <span>Retour immédiat</span>
        <strong>${escapeHtml(feedback.title)}</strong>
        <p>${escapeHtml(feedback.detail)}</p>
      </div>
      ${Number.isFinite(feedback.score) ? `<b>${escapeHtml(feedback.score)}</b>` : ""}
    </div>
  `;
}

function renderIllegalInspection(game) {
  const inspection = game.inspectedIllegalCard;
  if (!inspection?.reason) {
    return "";
  }

  return `
    <div class="illegal-inspection">
      <strong>${escapeHtml(inspection.title || "Carte non jouable")}</strong>
      <p>${escapeHtml(inspection.reason)}</p>
    </div>
  `;
}

function renderFocusCoachSummary(game, hint) {
  if (!hint || !userTurnNeedsFocus(game)) {
    return "";
  }
  const selected = game.hint?.find((analysis) => analysis.card.id === game.hintSelectedId) || hint;
  const best = game.hint?.[0] || hint;

  return `
    <section class="focus-coach-panel panel">
      <div>
        <span>Coach</span>
        <strong>${escapeHtml(cardName(best.card))}</strong>
        <p>${escapeHtml(selected.headline)}</p>
      </div>
      <button class="ghost-button" data-action="set-side-panel" data-panel="coach">Détails</button>
    </section>
  `;
}

function renderInlineReplaySummary(game) {
  const review = game.trickReviews?.[0];
  if (!review || game.phase === "ended") {
    return "";
  }

  return `
    <section class="inline-replay-panel panel">
      <div>
        <span>Dernier pli</span>
        <strong>${escapeHtml(playerName(game, review.winner))} gagne le pli ${review.trickNumber}</strong>
        <p>${formatPoints(review.trickPoints || 0)} point(s). ${escapeHtml(review.explanation || "")}</p>
      </div>
      <div class="inline-replay-actions">
        <button class="ghost-button" data-action="set-side-panel" data-panel="coach">Revoir le pli</button>
        <button class="ghost-button" data-action="set-side-panel" data-panel="history">Pourquoi ?</button>
      </div>
    </section>
  `;
}

function renderHand(game, options = {}) {
  const hand = game.players[0].hand;
  const isDiscard = game.phase === "discard" && game.taker === 0;
  const requiredDiscard = game.dogSize || 6;
  const legalCards = new Set(
    (isDiscard ? discardableCards(hand, requiredDiscard) : legalCardsFor(game, 0)).map((card) => card.id)
  );
  const discardSuggestion = isDiscard ? suggestedDiscardCards(game) : [];
  const discardSuggestionIds = new Set(discardSuggestion.map((card) => card.id));
  const bestId = options.bestId || game.hint?.[0]?.card.id || null;
  const disabled = isDiscard ? false : game.phase !== "playing" || game.currentPlayer !== 0 || game.trickComplete || state.animating;
  const canAskHint =
    !options.hideHintButton &&
    !isDiscard &&
    coachAllowsHint() &&
    game.phase === "playing" &&
    game.currentPlayer === 0 &&
    !game.trickComplete;
  const ruleHint = isDiscard
    ? "Le coach surligne les cartes conseillées pour l'écart. Les rois et les bouts restent protégés sauf absence d'autre choix."
    : handRuleHint(game);
  let help = "Les adversaires terminent leur séquence.";
  if (isDiscard) {
    help = `Sélectionnez ${requiredDiscard} cartes pour l'écart.`;
  } else if (game.phase === "bidding") {
    help = "Votre main sert à choisir votre enchère.";
  } else if (game.phase === "passedOut" || game.phase === "cancelled" || game.phase === "call" || game.phase === "reveal") {
    help = turnContext(game).detail;
  } else if (game.phase === "dog") {
    help = "Prenez le chien ou changez de contrat avant de jouer.";
  } else if (game.phase === "ended") {
    help = "La donne est terminée.";
  } else if (game.trickComplete) {
    help = "Le pli complet reste visible avant d'être ramassé.";
  } else if (game.currentPlayer === 0) {
    help = "Choisissez une carte jouable. Une carte bloquée peut être cliquée pour rappeler la règle.";
  }
  const inspectedCardId = game.inspectedIllegalCard?.cardId || null;

  return `
    <section class="hand-panel panel ${isDiscard ? "discard-hand-panel" : ""}">
      <div class="panel-body">
        <div class="hand-header">
          <div>
            <h2>Votre main</h2>
            <p>${escapeHtml(help)}</p>
          </div>
          <div class="top-actions">
            ${renderHandScrollButtons()}
            ${
              canAskHint
                ? `<button class="ghost-button" data-action="hint" ${
                    disabled ? "disabled" : ""
                  }>Indice</button>`
                : ""
            }
          </div>
        </div>
        ${ruleHint ? `<div class="hand-rule-hint">${escapeHtml(ruleHint)}</div>` : ""}
        ${renderIllegalInspection(game)}
        ${renderUserFeedback(game)}
        ${renderHandActionBar(game, isDiscard, requiredDiscard)}
        <div class="hand grouped-hand">
          ${groupedHandCards(hand)
            .map(
              (group) => `
                <div class="hand-group">
                  <span class="hand-group-label">${escapeHtml(group.label)}</span>
                  <div class="hand-group-cards">
                    ${group.cards
                      .map((card) =>
                        renderCardButton(card, {
                          disabled,
                          legal: legalCards.has(card.id),
                          selected: isDiscard && game.selectedDiscard.includes(card.id),
                          best: isDiscard ? discardSuggestionIds.has(card.id) : bestId === card.id,
                          inspected: inspectedCardId === card.id,
                          action: isDiscard ? "toggle-discard" : "play-card",
                          title: legalCards.has(card.id)
                            ? isDiscard && discardSuggestionIds.has(card.id)
                              ? `${cardName(card)} - suggestion coach`
                              : cardName(card)
                            : isDiscard
                              ? "Carte protégée pour l'écart."
                              : illegalReasonFor(game, 0, card),
                        })
                      )
                      .join("")}
                  </div>
                </div>
              `
            )
            .join("")}
        </div>
      </div>
    </section>
  `;
}

function renderGamePhasePanel(game) {
  if (game.phase === "bidding") {
    return "";
  }

  if (game.phase === "passedOut" || game.phase === "cancelled") {
    const context = turnContext(game);
    const cards = game.phase === "cancelled" ? game.players[game.cancelled.player].hand : [];
    return `
      <section class="panel phase-panel phase-panel-ended">
        <div class="panel-header">
          <div>
            <h2>${escapeHtml(context.title)}</h2>
            <p>${escapeHtml(context.detail)}</p>
          </div>
          <button class="primary-button" data-action="next-deal">${escapeHtml(t("game.ui.nextDeal"))}</button>
        </div>
        ${
          cards.length > 0
            ? `<div class="panel-body"><div class="dog-cards">${cards.map((card) => renderMiniCard(card)).join("")}</div></div>`
            : ""
        }
      </section>
    `;
  }

  if (game.phase === "call") {
    const context = turnContext(game);
    const callable = game.taker === 0 ? callableCards(game, 0) : [];
    return `
      <section class="panel phase-panel phase-panel-dog">
        <div class="panel-header">
          <div>
            <h2>${escapeHtml(context.title)}</h2>
            <p>${escapeHtml(context.detail)}</p>
          </div>
        </div>
        <div class="panel-body">
          ${callable
            .map(
              (cardId) =>
                `<button class="chip-button" data-action="call-card" data-card-id="${escapeHtml(cardId)}">${escapeHtml(cardName(cardById(cardId)))}</button>`
            )
            .join(" ")}
        </div>
      </section>
    `;
  }

  if (game.phase === "reveal") {
    const context = turnContext(game);
    return `
      <section class="panel phase-panel phase-panel-dog">
        <div class="panel-header">
          <div>
            <h2>${escapeHtml(context.title)}</h2>
            <p>${escapeHtml(context.detail)}</p>
          </div>
          <button class="primary-button" data-action="continue-reveal">${escapeHtml(t("game.ui.continueDeal"))}</button>
        </div>
        <div class="panel-body">
          <div class="dog-cards">${game.revealedDog.map((card) => renderMiniCard(card)).join("")}</div>
        </div>
      </section>
    `;
  }

  if (game.phase === "ended") {
    return renderFinalSummary(game);
  }

  if (game.phase === "dog") {
    return `
      <section class="panel phase-panel phase-panel-dog">
        <div class="panel-header">
          <div>
            <h2>Contrat et chien</h2>
            <p>Vous êtes preneur sur ${escapeHtml(game.contract.name)}. Prenez le chien puis écartez ${game.dogSize || 6} cartes.</p>
          </div>
          <button class="primary-button" data-action="take-dog">Prendre le chien</button>
        </div>
        <div class="panel-body">
          <div class="dog-cards" aria-label="Chien">
            ${game.dog.map((card) => renderMiniCard(card)).join("")}
          </div>
        </div>
      </section>
    `;
  }

  if (game.phase === "discard") {
    return `
      <section class="panel phase-panel phase-panel-discard">
        <div class="panel-header">
          <div>
            <h2>Écart</h2>
            <p>Sélectionnez ${game.dogSize || 6} cartes. Les bouts et les rois sont protégés, sauf absence d'autre choix.</p>
          </div>
          <span class="pill gold">${game.selectedDiscard.length} / ${game.dogSize || 6}</span>
        </div>
      </section>
    `;
  }

  const userHandful = availableHandful(game, 0);
  if (userHandful) {
    return `
      <section class="panel phase-panel phase-panel-handful">
        <div class="panel-header">
          <div>
            <h2>Annonce possible</h2>
            <p>Votre main permet une ${escapeHtml(userHandful.level)}.</p>
          </div>
          <button class="primary-button" data-action="announce-handful">Annoncer</button>
        </div>
      </section>
    `;
  }

  return "";
}

function renderGameMode(mode) {
  const game = ensureGame(mode);
  const hint = game.hint?.[0] || null;
  const isGuided = mode === "guided";
  const takerCards = teamCards(game, "taker");
  const bouts = countBouts(takerCards);
  const target = targetForBouts(bouts);
  const contractName = game.contract?.name || "Enchères";
  const phasePanel = renderGamePhasePanel(game);
  const showPhasePanelInCenter =
    [...FINISHED_PHASES, "call", "reveal"].includes(game.phase) || gameNeedsActionPanel(game);
  const centerPhasePanel = showPhasePanelInCenter ? phasePanel : "";
  const sidePhasePanel = showPhasePanelInCenter ? "" : phasePanel;
  const nowPanel = renderNowPanel(game);
  const handMarkup = game.phase === "ended" ? "" : renderHand(game, { hideHintButton: Boolean(nowPanel) });
  const showInlineCoachSummary = state.settings.sidePanelCollapsed;
  const focusMode = userTurnNeedsFocus(game) && !hint;
  const hasCurrentUserFeedback = game.lastUserFeedback?.trickNumber === game.trickNumber;
  const prioritizeHand =
    focusMode ||
    (game.phase === "discard" && game.taker === 0) ||
    Boolean(game.phase === "playing" && hasCurrentUserFeedback && game.players[0].hand.length > 0);

  return `
    <div class="workspace game-workspace ${state.settings.sidePanelCollapsed ? "side-panel-collapsed" : ""}">
      <div class="table-zone game-table phase-${escapeHtml(game.phase)} ${prioritizeHand ? "user-action-priority" : ""}">
        ${renderTurnBanner(game)}
        ${nowPanel}
        ${centerPhasePanel}
        ${showInlineCoachSummary ? renderFocusCoachSummary(game, hint) : ""}
        ${renderFelt(game)}
        ${game.phase === "playing" ? renderTrickSequence(game) : ""}
        ${handMarkup}
        ${renderInlineReplaySummary(game)}
      </div>
      ${renderGameSidebar(game, isGuided, hint, target, contractName, bouts, sidePhasePanel)}
    </div>
  `;
}

registerActions({
  "scroll-hand": (element) => scrollHandFromControl(element, Number(element.dataset.direction) || 1),
  "hint": () => requestHint(),
  "play-card": (element) => playUserCard(element.dataset.cardId),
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
});
