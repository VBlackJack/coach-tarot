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

function playerPreset(playerCount = state.settings.playerCount) {
  return PLAYER_PRESETS[playerCount] || PLAYER_PRESETS[4];
}

function playerNamesForCount(playerCount) {
  return playerPreset(playerCount).names;
}

function dogSizeForCount(playerCount) {
  return playerPreset(playerCount).dogSize;
}

function playerName(game, playerIndex) {
  return game?.players?.[playerIndex]?.name || playerNamesForCount(game?.playerCount || 4)[playerIndex] || PLAYER_NAMES[playerIndex] || t("game.seat.fallback", { number: playerIndex + 1 });
}

function seatPosition(game, playerIndex) {
  return playerPreset(game?.playerCount || game?.players?.length || 4).positions[playerIndex] || "north";
}

function roleLabel(game, playerIndex) {
  const team = game.players[playerIndex] ? publicTeam(game, 0, playerIndex) : "undecided";
  if (team === "undecided") {
    return t("game.role.bidding");
  }
  if (playerIndex === game.taker) {
    return t("game.role.taker");
  }
  if (team === "taker") {
    return t("game.role.partner");
  }
  return team === "defense" ? t("game.role.defense") : t("game.role.unknown");
}

function trickOrder(game) {
  const playerCount = game.players.length;
  return Array.from({ length: playerCount }, (_, offset) => (game.leader + offset) % playerCount);
}

function createPlayer(name, index, taker = 0) {
  return {
    name,
    profile: OPPONENT_PROFILES[index] || OPPONENT_PROFILES[0],
    team: taker === null ? "undecided" : index === taker ? "taker" : "defense",
    hand: [],
    won: [],
    tricks: 0,
    points: 0,
    pointsAdjustment: 0,
    announcedHandful: false,
  };
}

function addCardToPile(player, card) {
  player.won.push(card);
  player.points += card.points;
}

function removeCardFromPile(player, cardId) {
  const index = player.won.findIndex((card) => card.id === cardId);
  if (index === -1) {
    return null;
  }
  const [card] = player.won.splice(index, 1);
  player.points -= card.points;
  return card;
}

function giveCardsToPlayer(game, playerIndex, cards) {
  for (const card of cards) {
    addCardToPile(game.players[playerIndex], card);
  }
  game.log?.unshift(tSeat("game.dog.cards", playerIndex, { player: playerName(game, playerIndex), count: cards.length }));
}

// The dog cards go between player packets, so never first nor last card of the deck.
function dogInsertionSlots(packetCount, dogSize) {
  const availableSlots = Array.from({ length: Math.max(0, packetCount - 1) }, (_, index) => index + 1);
  return shuffle(availableSlots).slice(0, dogSize).sort((a, b) => a - b);
}

function dealCardsWithDog(players, deck, playerCount, dogSize, firstSeat) {
  const handSize = (CARD_LIBRARY.length - dogSize) / playerCount;
  const packetSize = DEAL_PACKET_SIZES[playerCount];
  const packetCount = (handSize / packetSize) * playerCount;
  const dogSlots = dogInsertionSlots(packetCount, dogSize);
  const dog = [];

  for (let packet = 0; packet < packetCount; packet += 1) {
    const seat = (firstSeat + packet) % playerCount;
    for (let offset = 0; offset < packetSize; offset += 1) {
      players[seat].hand.push(deck.pop());
    }
    if (dogSlots[dog.length] === packet + 1) {
      dog.push(deck.pop());
    }
  }

  return {
    dog,
    handSize,
    dogConstitution: {
      dogSize,
      packetCount,
      slots: dogSlots,
    },
  };
}

function createBiddingState(playerCount, dealer) {
  const firstPlayer = nextPlayer(dealer, playerCount);
  return {
    currentPlayer: firstPlayer,
    firstPlayer,
    passed: Array(playerCount).fill(false),
    spoken: Array(playerCount).fill(false),
    highestBidder: null,
    highestContractId: null,
    history: [],
    turnsSinceBid: 0,
  };
}

// Common shape of a deal before the auction.
function createDealState(kind, players, dog, dealer) {
  const playerCount = players.length;
  const dogSize = dogSizeForCount(playerCount);
  const leader = nextPlayer(dealer, playerCount);
  return {
    id: state.gameSequence += 1,
    kind,
    playerCount,
    dogSize,
    totalTricks: (CARD_LIBRARY.length - dogSize) / playerCount,
    players,
    dog,
    discard: [],
    selectedDiscard: [],
    revealedDog: [],
    shownDiscard: [],
    taker: null,
    contract: null,
    dealer,
    bidding: createBiddingState(playerCount, dealer),
    calledCard: null,
    calledPlayer: null,
    partnerRevealed: false,
    cancelled: null,
    pendingExcuseCompensations: [],
    handfuls: [],
    potentialHandfuls: detectHandfuls(players, playerCount),
    petitAuBout: null,
    slam: null,
    initialDeal: {
      dealer,
      hands: players.map((player) => player.hand.map((card) => card.id)),
      dog: dog.map((card) => card.id),
    },
    replay: false,
    simulation: false,
    leader,
    currentPlayer: leader,
    trick: [],
    trickComplete: false,
    playedCards: [],
    trickReviews: [],
    replayReviewIndex: 0,
    replayStep: null,
    pendingUserReview: null,
    trickNumber: 1,
    phase: "bidding",
    log: [],
    hint: null,
    hintSelectedId: null,
    hintTitle: null,
    feedback: "",
    lastUserFeedback: null,
    inspectedIllegalCard: null,
    beginnerDeal: false,
    finalScore: null,
  };
}

// A lone Petit without the Excuse cancels the deal before the auction.
function cancelDealOnPetitSec(game) {
  const seat = game.players.findIndex((player) => isPetitSec(player.hand));
  if (seat === -1) {
    return;
  }
  game.phase = "cancelled";
  game.cancelled = { reason: "petitSec", player: seat };
  game.feedback = tSeat("game.deal.petitSec", seat, { player: playerName(game, seat) });
  game.log.unshift(game.feedback);
}

// options.dealer defaults to the last seat; options.initialDeal replays exact cards.
function createNewGame(kind, playerCount = state.settings.playerCount, options = {}) {
  const initialDeal = options.initialDeal || null;
  const dealer = options.dealer ?? initialDeal?.dealer ?? playerCount - 1;
  const dogSize = dogSizeForCount(playerCount);
  const players = playerNamesForCount(playerCount).map((name, index) => createPlayer(name, index, null));
  let dog;
  let dogConstitution;

  if (initialDeal) {
    players.forEach((player, index) => {
      player.hand = initialDeal.hands[index].map(cardById);
    });
    dog = initialDeal.dog.map(cardById);
    const packetCount = ((CARD_LIBRARY.length - dogSize) / playerCount / DEAL_PACKET_SIZES[playerCount]) * playerCount;
    dogConstitution = { dogSize, packetCount, slots: dogInsertionSlots(packetCount, dogSize) };
  } else {
    const deck = shuffle(CARD_LIBRARY.map(cloneCard));
    ({ dog, dogConstitution } = dealCardsWithDog(players, deck, playerCount, dogSize, nextPlayer(dealer, playerCount)));
  }

  for (const player of players) {
    player.hand = sortHand(player.hand);
  }

  const game = createDealState(kind, players, dog, dealer);
  game.dogConstitution = dogConstitution;
  game.log = [
    t("game.deal.dogBuilt", { count: dogSize }),
    tSeat("game.deal.started", game.leader, { count: playerCount, player: playerName(game, game.leader) }),
  ];
  cancelDealOnPetitSec(game);
  return game;
}

function createDogTestGame(kind, playerCount = state.settings.playerCount) {
  const names = playerNamesForCount(playerCount);
  const dogSize = dogSizeForCount(playerCount);
  const handSize = (CARD_LIBRARY.length - dogSize) / playerCount;
  const players = names.map((name, index) => createPlayer(name, index, null));
  const used = new Set();
  const takeCards = (ids, count = ids.length) => {
    const cards = [];
    for (const id of ids) {
      if (cards.length >= count || used.has(id)) {
        continue;
      }
      used.add(id);
      cards.push(cardById(id));
    }
    return cards;
  };
  const trumpIds = [
    "trump-21",
    PETIT_ID,
    EXCUSE_ID,
    ...Array.from({ length: 19 }, (_, index) => `trump-${20 - index}`),
  ];
  const courtIds = ["R", "D", "C", "V"].flatMap((rank) => SUITS.map((suit) => `${suit.id}-${rank}`));
  const lowSuitIds = ["1", "2", "3", "4", "5", "6", "7", "8"].flatMap((rank) =>
    SUITS.map((suit) => `${suit.id}-${rank}`)
  );
  const dogIds = ["1", "2", "3"].flatMap((rank) => SUITS.map((suit) => `${suit.id}-${rank}`));

  players[0].hand = sortHand(takeCards([...trumpIds, ...courtIds, ...lowSuitIds], handSize));
  const dog = takeCards(dogIds, dogSize);
  const remaining = CARD_LIBRARY.filter((card) => !used.has(card.id))
    .map(cloneCard)
    .sort((a, b) => {
      const score = (card) =>
        (card.bout ? 1000 : 0) +
        (card.type === "trump" ? 120 + card.strength : 0) +
        (card.type === "suit" ? card.points * 20 + card.strength : 0);
      return score(a) - score(b);
    });

  for (let playerIndex = 1; playerIndex < playerCount; playerIndex += 1) {
    players[playerIndex].hand = sortHand(remaining.splice(0, handSize));
  }

  const packetCount = (handSize / DEAL_PACKET_SIZES[playerCount]) * playerCount;
  const game = createDealState(kind, players, dog, playerCount - 1);
  game.testDeal = "dog-easter-egg";
  game.dogConstitution = {
    dogSize,
    packetCount,
    slots: Array.from({ length: dogSize }, (_, index) => Math.min(packetCount - 1, 1 + index * 2)),
  };
  game.log = [t("game.deal.dogTestLog"), t("game.deal.dogBuilt", { count: dogSize })];
  game.feedback = t("game.deal.dogTestFeedback");
  return game;
}

function createScenarioGame(index) {
  const scenario = SCENARIOS[index];
  const players = PLAYER_NAMES.map((name, playerIndex) => ({
    ...createPlayer(name, playerIndex, 0),
    hand: sortHand((scenario.hands[playerIndex] || []).map(cardById)),
  }));

  return {
    id: state.gameSequence += 1,
    kind: "scenario",
    playerCount: 4,
    dogSize: 0,
    totalTricks: 18,
    players,
    dog: [],
    discard: [],
    selectedDiscard: [],
    taker: 0,
    dealer: PLAYER_NAMES.length - 1,
    contract: CONTRACTS.petite,
    pendingExcuseCompensations: [],
    handfuls: [],
    potentialHandfuls: [],
    petitAuBout: null,
    leader: scenario.leader,
    currentPlayer: scenario.currentPlayer,
    trick: scenario.trick.map((entry) => ({
      player: entry.player,
      card: cardById(entry.card),
    })),
    trickComplete: false,
    playedCards: scenario.trick.map((entry) => ({
      player: entry.player,
      card: cardById(entry.card),
      trickNumber: 1,
    })),
    trickReviews: [],
    replayReviewIndex: 0,
    replayStep: null,
    pendingUserReview: null,
    trickNumber: 1,
    phase: "playing",
    log: [],
    hint: null,
    hintSelectedId: null,
    hintTitle: null,
    feedback: "",
    lastUserFeedback: null,
    inspectedIllegalCard: null,
    beginnerDeal: false,
    finalScore: null,
  };
}

function removeCardFromHand(hand, cardId) {
  const index = hand.findIndex((card) => card.id === cardId);
  if (index === -1) {
    return null;
  }
  return hand.splice(index, 1)[0];
}

function applyHandful(game, handful) {
  game.players[handful.player].announcedHandful = true;
  game.handfuls.push(handful);
  game.log.unshift(
    tSeat("game.handful.announced", handful.player, {
      player: playerName(game, handful.player),
      level: handful.level,
      bonus: handful.bonus,
    })
  );
}

// The window is the seat's own first turn, before its first card.
function availableHandful(game, seat) {
  const player = game?.players?.[seat];
  if (
    !player ||
    player.announcedHandful ||
    game.phase !== "playing" ||
    game.trickNumber !== 1 ||
    game.trickComplete ||
    game.currentPlayer !== seat ||
    game.trick.some((entry) => entry.player === seat)
  ) {
    return null;
  }
  const handful = detectHandfuls([player], game.players.length)[0];
  return handful ? { ...handful, player: seat } : null;
}

function announceHandful(playerIndex) {
  const game = getCurrentGame();
  const handful = availableHandful(game, playerIndex);
  if (!handful) {
    return;
  }

  applyHandful(game, handful);
  saveProgress();
  render();
}

function playCard(game, playerIndex, cardId) {
  if (game.trickComplete) {
    return false;
  }

  const player = game.players[playerIndex];
  if (!legalCardsFor(game, playerIndex).some((card) => card.id === cardId)) {
    return false;
  }

  if (playerIndex !== 0 || game.simulation) {
    const handful = availableHandful(game, playerIndex);
    if (handful) {
      applyHandful(game, handful);
    }
  }

  const card = removeCardFromHand(player.hand, cardId);
  if (!card) {
    return false;
  }

  game.trick.push({ player: playerIndex, card });
  game.playedCards.push({ player: playerIndex, card: cloneCard(card), trickNumber: game.trickNumber });
  game.lastPlay = { player: playerIndex, card: cloneCard(card), trickNumber: game.trickNumber };
  game.feedback = tSeat("game.play.playedBy", playerIndex, { player: player.name, card: cardName(card) });
  game.log.unshift(game.feedback);

  if (game.calledCard?.id === card.id && !game.partnerRevealed) {
    game.partnerRevealed = true;
    if (playerIndex !== game.taker) {
      game.log.unshift(tSeat("game.call.revealed", playerIndex, { player: player.name }));
    }
    settlePendingExcuseCompensations(game);
  }

  if (game.trick.length === 1 && card.type !== "excuse") {
    game.leader = playerIndex;
  }

  if (game.trick.length === game.players.length) {
    game.trickComplete = true;
    game.currentPlayer = trickWinner(game)?.player ?? game.leader;
  } else {
    game.currentPlayer = nextPlayer(playerIndex, game.players.length);
  }

  return true;
}

function assignTrickCards(game, winner) {
  const isLastTrick = game.trickNumber === totalTricksOf(game);
  const winnerTeam = playerTeam(game, winner);

  for (const entry of game.trick) {
    if (entry.card.type !== "excuse" || entry.player === winner) {
      addCardToPile(game.players[winner], entry.card);
      continue;
    }

    const ownTeam = playerTeam(game, entry.player);
    const slamAgainst = winnerTeam !== ownTeam && campTricks(game, winnerTeam) === game.trickNumber - 1;
    if (isLastTrick && !slamAgainst) {
      // Played last, the Excuse changes camp and nothing is owed.
      const receiver = winnerTeam !== ownTeam ? winner : game.players.findIndex((player) => player.team !== ownTeam);
      addCardToPile(game.players[receiver === -1 ? winner : receiver], entry.card);
      game.log.unshift(t("game.play.excuseMoved"));
      continue;
    }

    addCardToPile(game.players[entry.player], entry.card);
    if (winnerTeam !== ownTeam) {
      game.pendingExcuseCompensations.push({ from: entry.player, to: winner });
    }
    game.log.unshift(tSeat("game.play.excuseKept", entry.player, { player: playerName(game, entry.player) }));
  }
}

function finishDeal(game) {
  settlePendingExcuseCompensations(game, { endOfDeal: true });
  writeOffExcuseCompensations(game);
  game.phase = "ended";
  game.finalScore = calculateFinalScore(game);
  game.slam = game.finalScore.slam;
  recordGameFinished(game);
  recordMatchDeal(game);
  const margin = Math.abs(game.finalScore.delta);
  game.log.unshift(
    tSeat(game.finalScore.success ? "game.play.finishedWon" : "game.play.finishedLost", game.taker, {
      player: playerName(game, game.taker),
      contract: game.contract.name,
      count: margin,
      points: formatPoints(margin),
    })
  );
}

function resolveTrick(game) {
  const winner = trickWinner(game)?.player ?? game.leader;
  const excuseSlam = excuseWinsTrick(game, game.trick);
  const cards = game.trick.map((entry) => entry.card);
  const player = game.players[winner];
  const beforePoints = player.points;

  assignTrickCards(game, winner);
  // Measured before any Excuse debt is paid, so that it never depends on the camps.
  const marked = Math.max(0, player.points - beforePoints);
  settlePendingExcuseCompensations(game);
  player.tricks += 1;

  if (game.trickNumber === totalTricksOf(game) && cards.some((card) => card.id === PETIT_ID)) {
    game.petitAuBout = {
      player: winner,
      team: player.team,
    };
  }
  // In a slam closed by the Excuse, the Petit counts in the second to last trick.
  const previous = game.trickReviews?.[0];
  if (excuseSlam && previous?.cards.some((entry) => entry.card.id === PETIT_ID)) {
    game.petitAuBout = {
      player: previous.winner,
      team: game.players[previous.winner].team,
    };
  }

  game.log.unshift(
    tSeat("game.play.trickWon", winner, {
      player: playerName(game, winner),
      trick: game.trickNumber,
      count: marked,
      points: formatPoints(marked),
    })
  );
  if (!game.trickReviews) {
    game.trickReviews = [];
  }
  const reviewCards = game.trick.map((entry) => ({ player: entry.player, card: cloneCard(entry.card) }));
  const review = {
    trickNumber: game.trickNumber,
    winner,
    cards: reviewCards,
    // Like the log: what the winner marks, without an Excuse that stays with its owner.
    trickPoints: marked,
    explanation: explainTrickWinner(reviewCards, winner, game, marked),
    userReview:
      game.pendingUserReview?.trickNumber === game.trickNumber
        ? {
            played: cloneCard(game.pendingUserReview.played.card),
            playedScore: game.pendingUserReview.played.score,
            playedHeadline: game.pendingUserReview.played.headline,
            playedReasons: [...(game.pendingUserReview.played.reasons || [])],
            best: cloneCard(game.pendingUserReview.best.card),
            bestScore: game.pendingUserReview.best.score,
            bestHeadline: game.pendingUserReview.best.headline,
            bestReasons: [...(game.pendingUserReview.best.reasons || [])],
            gap: game.pendingUserReview.best.score - game.pendingUserReview.played.score,
            comparison: game.pendingUserReview.comparison,
          }
        : null,
  };
  game.trickReviews.unshift(review);
  game.replayReviewIndex = 0;
  game.replayStep = review.cards.length;
  game.pendingUserReview = null;
  game.feedback = tSeat("game.play.lead", winner, { player: playerName(game, winner) });
  game.trick = [];
  game.trickComplete = false;
  game.leader = winner;
  game.currentPlayer = winner;
  game.trickNumber += 1;
  game.hint = null;
  game.hintSelectedId = null;
  game.hintTitle = null;

  if (game.players.every((seat) => seat.hand.length === 0)) {
    finishDeal(game);
  }
}

// One round only: the next seat that has not spoken yet.
function nextBidder(game, fromPlayer) {
  for (let offset = 1; offset <= game.players.length; offset += 1) {
    const candidate = (fromPlayer + offset) % game.players.length;
    if (!game.bidding.spoken[candidate]) {
      return candidate;
    }
  }
  return fromPlayer;
}

function shouldFinishBidding(game) {
  const highestPossible = CONTRACT_ORDER[CONTRACT_ORDER.length - 1];
  return game.bidding.highestContractId === highestPossible || game.bidding.spoken.every(Boolean);
}

// Records the bid of the current bidder, pass included. Returns false when the bid is not allowed.
function applyBid(game, contractId) {
  if (game.phase !== "bidding") {
    return false;
  }

  const playerIndex = game.bidding.currentPlayer;
  const isPass = contractId === PASS_BID;
  if (!isPass && !nextContractOptions(game.bidding.highestContractId).includes(contractId)) {
    return false;
  }

  game.bidding.spoken[playerIndex] = true;
  game.bidding.history.push({ player: playerIndex, bid: contractId });
  if (isPass) {
    game.bidding.passed[playerIndex] = true;
    game.bidding.turnsSinceBid += 1;
    game.log.unshift(tSeat("game.bidding.pass", playerIndex, { player: playerName(game, playerIndex) }));
  } else {
    game.bidding.highestBidder = playerIndex;
    game.bidding.highestContractId = contractId;
    game.bidding.turnsSinceBid = 0;
    game.log.unshift(
      tSeat("game.bidding.bid", playerIndex, { player: playerName(game, playerIndex), contract: CONTRACTS[contractId].name })
    );
  }

  if (shouldFinishBidding(game)) {
    finishBidding(game);
  } else {
    game.bidding.currentPlayer = nextBidder(game, playerIndex);
  }
  return true;
}

function finishBidding(game) {
  if (!game.bidding.highestContractId) {
    game.phase = "passedOut";
    game.feedback = t("game.bidding.passedOutFeedback");
    game.log.unshift(t("game.bidding.passedOut"));
    return;
  }

  const taker = game.bidding.highestBidder;
  const contract = CONTRACTS[game.bidding.highestContractId];
  game.taker = taker;
  game.contract = contract;
  for (let index = 0; index < game.players.length; index += 1) {
    game.players[index].team = index === taker ? "taker" : "defense";
  }
  game.log.unshift(tSeat("game.bidding.taker", taker, { player: playerName(game, taker), contract: contract.name }));

  if (game.players.length !== CALLING_PLAYER_COUNT) {
    prepareGameAfterBidding(game);
    return;
  }

  game.phase = "call";
  game.feedback = t("game.call.prompt");
  if (taker !== 0 || game.simulation) {
    applyCall(game, programCall(game, taker));
  }
}

// A king the taker may hold. Holding the four kings, he may call a queen he lacks or one of his own kings, and
// so on down the ranks.
function callableCards(game, seat) {
  if (game.players.length !== CALLING_PLAYER_COUNT) {
    return [];
  }
  const held = new Set(game.players[seat].hand.map((card) => card.id));
  const idsOfRank = (rank) => SUITS.map((suit) => `${suit.id}-${rank}`);
  const rank =
    CALL_RANKS.find((candidate) => !idsOfRank(candidate).every((id) => held.has(id))) ||
    CALL_RANKS[CALL_RANKS.length - 1];
  if (rank === CALL_RANKS[0]) {
    return idsOfRank(rank);
  }
  return [...idsOfRank(rank).filter((id) => !held.has(id)), ...idsOfRank(CALL_RANKS[0])];
}

// Used only when no call strategy is loaded: a suit the taker holds, outside his hand.
function fallbackCall(game, seat) {
  const hand = game.players[seat].hand;
  const score = (id) =>
    (hand.some((card) => card.id === id) ? 0 : 100) +
    hand.filter((card) => card.suit === cardById(id).suit).length;
  return callableCards(game, seat).reduce((best, id) => (score(id) > score(best) ? id : best));
}

function programCall(game, seat) {
  const chosen = typeof chooseOpponentCall === "function" ? chooseOpponentCall(game, seat) : null;
  return callableCards(game, seat).includes(chosen) ? chosen : fallbackCall(game, seat);
}

function applyCall(game, cardId) {
  if (game.phase !== "call" || !callableCards(game, game.taker).includes(cardId)) {
    return false;
  }

  const holder = game.players.findIndex((player) => player.hand.some((card) => card.id === cardId));
  game.calledCard = cardById(cardId);
  game.calledPlayer = holder === -1 ? game.taker : holder;
  game.partnerRevealed = false;
  if (game.calledPlayer !== game.taker) {
    game.players[game.calledPlayer].team = "taker";
  }
  game.log.unshift(
    tSeat("game.call.called", game.taker, { player: playerName(game, game.taker), card: cardName(game.calledCard) })
  );
  prepareGameAfterBidding(game);
  return true;
}

function prepareGameAfterBidding(game) {
  game.currentPlayer = game.leader;

  if (game.contract.dogMode === "take") {
    game.revealedDog = game.dog.map(cloneCard);
    // A called card seen in the dog tells everybody the taker is alone.
    if (game.calledCard && game.dog.some((card) => card.id === game.calledCard.id)) {
      game.partnerRevealed = true;
    }
    if (game.simulation) {
      takeDogForProgram(game);
    } else if (game.taker === 0) {
      game.phase = "dog";
      game.feedback = t("game.dog.prompt");
    } else {
      game.phase = "reveal";
      game.feedback = t("game.dog.revealed", { player: playerName(game, game.taker) });
      game.log.unshift(game.feedback);
    }
    return;
  }

  if (game.contract.dogMode === "taker") {
    giveCardsToPlayer(game, game.taker, game.dog);
    game.dog = [];
  } else if (game.contract.dogMode === "defense") {
    const defenseIndex = game.players.findIndex((player) => player.team === "defense");
    for (const card of game.dog) {
      addCardToPile(game.players[defenseIndex], card);
    }
    game.dog = [];
    game.log.unshift(t("game.dog.defense"));
  }

  game.phase = "playing";
  game.feedback = "";
}

function takeDogForProgram(game) {
  game.players[game.taker].hand = sortHand([...game.players[game.taker].hand, ...game.dog]);
  game.log.unshift(tSeat("game.dog.taken", game.taker, { player: playerName(game, game.taker) }));
  game.dog = [];
  autoDiscardForTaker(game);
  game.phase = "playing";
  let userRole = "you";
  if (game.taker !== USER_SEAT) {
    userRole = publicTeam(game, USER_SEAT, USER_SEAT) === "defense" ? "defense" : "partner";
  }
  game.feedback = t(`game.discard.opponentDone.${userRole}`, { player: playerName(game, game.taker) });
}

// Ends the public dog presentation of another player's contract.
function completeReveal(game) {
  if (game.phase !== "reveal") {
    return false;
  }
  takeDogForProgram(game);
  return true;
}

// Moves a validated discard from the taker's hand to his pile.
function applyDiscard(game, cardIds) {
  const player = game.players[game.taker];
  const discard = [];
  for (const cardId of cardIds) {
    const card = removeCardFromHand(player.hand, cardId);
    if (card) {
      discard.push(card);
      addCardToPile(player, card);
    }
  }

  player.hand = sortHand(player.hand);
  game.discard = discard;
  game.selectedDiscard = [];
  game.shownDiscard = discard.filter((card) => card.type === "trump").map(cloneCard);
  game.log.unshift(tSeat("game.discard.done", game.taker, { player: playerName(game, game.taker), count: discard.length }));
  if (game.shownDiscard.length > 0) {
    game.log.unshift(t("game.discard.shownTrumps", { cards: game.shownDiscard.map(cardName).join(", ") }));
  }
}

function fallbackDiscard(hand, count) {
  const candidates = hand.filter((card) => !card.bout && !(card.type === "suit" && card.rank === "R"));
  const weight = (card) => (card.type === "trump" ? 100 : 0) + card.points * 20 + card.strength;
  return candidates
    .sort((a, b) => weight(a) - weight(b))
    .slice(0, count)
    .map((card) => card.id);
}

function autoDiscardForTaker(game) {
  const hand = game.players[game.taker].hand;
  const count = game.dogSize || 6;
  let ids = chooseDiscardCards(hand, count, { game, seat: game.taker }).map((card) => card.id);
  if (!isDiscardAllowed(hand, ids, count)) {
    ids = fallbackDiscard(hand, count);
  }
  applyDiscard(game, ids);
}
