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
  return game?.players?.[playerIndex]?.name || playerNamesForCount(game?.playerCount || 4)[playerIndex] || PLAYER_NAMES[playerIndex] || `J${playerIndex + 1}`;
}

function seatPosition(game, playerIndex) {
  return playerPreset(game?.playerCount || game?.players?.length || 4).positions[playerIndex] || "north";
}

function roleLabel(game, playerIndex) {
  const player = game.players[playerIndex];
  if (!player || player.team === "undecided") {
    return "Enchères";
  }
  if (playerIndex === game.taker) {
    return "Preneur";
  }
  if (player.team === "taker") {
    return "Partenaire";
  }
  return "Défense";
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

function giveCardsToPlayer(game, playerIndex, cards, source = "cartes") {
  for (const card of cards) {
    addCardToPile(game.players[playerIndex], card);
  }
  game.log?.unshift(`${playerName(game, playerIndex)} ajoute ${cards.length} ${source} a son score.`);
}

function dogInsertionSlots(packetCount, dogSize) {
  const availableSlots = Array.from({ length: Math.max(0, packetCount - 1) }, (_, index) => index + 1);
  return shuffle(availableSlots).slice(0, dogSize).sort((a, b) => a - b);
}

function dealCardsWithDog(players, deck, playerCount, dogSize) {
  const handSize = (CARD_LIBRARY.length - dogSize) / playerCount;
  const packetsPerPlayer = handSize / 3;
  const packetCount = packetsPerPlayer * playerCount;
  const dogSlots = dogInsertionSlots(packetCount, dogSize);
  const dog = [];
  let packetIndex = 0;
  let dogSlotIndex = 0;

  for (let round = 0; round < packetsPerPlayer; round += 1) {
    for (let player = 0; player < playerCount; player += 1) {
      for (let offset = 0; offset < 3; offset += 1) {
        players[player].hand.push(deck.pop());
      }
      packetIndex += 1;

      if (dogSlotIndex < dogSlots.length && dogSlots[dogSlotIndex] === packetIndex) {
        dog.push(deck.pop());
        dogSlotIndex += 1;
      }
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

function createNewGame(kind, playerCount = state.settings.playerCount) {
  const deck = shuffle(CARD_LIBRARY.map(cloneCard));
  const taker = null;
  const contract = null;
  const names = playerNamesForCount(playerCount);
  const dogSize = dogSizeForCount(playerCount);
  const players = names.map((name, index) => createPlayer(name, index, taker));
  const deal = dealCardsWithDog(players, deck, playerCount, dogSize);

  for (const player of players) {
    player.hand = sortHand(player.hand);
  }

  const leader = Math.floor(Math.random() * playerCount);
  const potentialHandfuls = detectHandfuls(players, playerCount);
  const game = {
    id: state.gameSequence += 1,
    kind,
    playerCount,
    dogSize,
    totalTricks: deal.handSize,
    players,
    dog: deal.dog,
    dogConstitution: deal.dogConstitution,
    discard: [],
    selectedDiscard: [],
    taker,
    contract,
    bidding: {
      currentPlayer: 0,
      passed: Array(playerCount).fill(false),
      highestBidder: null,
      highestContractId: null,
      history: [],
      turnsSinceBid: 0,
    },
    pendingExcuseCompensations: [],
    handfuls: [],
    potentialHandfuls,
    petitAuBout: null,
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
    log: [
      `Chien constitué pendant la donne: ${dogSize} carte${dogSize > 1 ? "s" : ""}.`,
      `Nouvelle donne à ${playerCount} joueurs. ${playerName({ players }, leader)} entamera le premier pli après les enchères.`,
    ],
    hint: null,
    hintSelectedId: null,
    hintTitle: null,
    feedback: "",
    lastUserFeedback: null,
    inspectedIllegalCard: null,
    beginnerDeal: false,
    finalScore: null,
  };

  return game;
}

function createDogTestGame(kind, playerCount = state.settings.playerCount) {
  const taker = null;
  const names = playerNamesForCount(playerCount);
  const dogSize = dogSizeForCount(playerCount);
  const handSize = (CARD_LIBRARY.length - dogSize) / playerCount;
  const players = names.map((name, index) => createPlayer(name, index, taker));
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
    "trump-1",
    "excuse",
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

  const packetCount = (handSize / 3) * playerCount;
  const dogSlots = Array.from({ length: dogSize }, (_, index) => Math.min(packetCount - 1, 1 + index * 2));
  const leader = 0;
  const game = {
    id: state.gameSequence += 1,
    kind,
    testDeal: "dog-easter-egg",
    playerCount,
    dogSize,
    totalTricks: handSize,
    players,
    dog,
    dogConstitution: {
      dogSize,
      packetCount,
      slots: dogSlots,
    },
    discard: [],
    selectedDiscard: [],
    taker,
    contract: null,
    bidding: {
      currentPlayer: 0,
      passed: Array(playerCount).fill(false),
      highestBidder: null,
      highestContractId: null,
      history: [],
      turnsSinceBid: 0,
    },
    pendingExcuseCompensations: [],
    handfuls: [],
    potentialHandfuls: detectHandfuls(players, playerCount),
    petitAuBout: null,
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
    log: [
      "Easter egg chien: main de test et adversaires verrouillés sur passe.",
      `Chien constitué pendant la donne: ${dogSize} carte${dogSize > 1 ? "s" : ""}.`,
    ],
    hint: null,
    hintSelectedId: null,
    hintTitle: null,
    feedback: "Donne de test chien activée: annonce Petite ou Garde, les adversaires passeront.",
    lastUserFeedback: null,
    inspectedIllegalCard: null,
    beginnerDeal: false,
    finalScore: null,
  };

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

function playCard(game, playerIndex, cardId) {
  if (game.trickComplete) {
    return false;
  }

  const player = game.players[playerIndex];
  const pendingCard = player.hand.find((item) => item.id === cardId);
  if (!pendingCard || !isLegalCard(pendingCard, player.hand, game.trick)) {
    return false;
  }

  const card = removeCardFromHand(player.hand, cardId);
  if (!card) {
    return false;
  }

  game.trick.push({ player: playerIndex, card });
  game.playedCards.push({ player: playerIndex, card: cloneCard(card), trickNumber: game.trickNumber });
  game.log.unshift(`${player.name} joue ${cardName(card)}.`);
  game.lastPlay = { player: playerIndex, card: cloneCard(card), trickNumber: game.trickNumber };
  game.feedback = `${player.name} joue ${cardName(card)}.`;

  if (game.trick.length === 1 && card.type !== "excuse") {
    game.leader = playerIndex;
  }

  if (game.trick.length === game.players.length) {
    game.trickComplete = true;
    game.currentPlayer = getWinningEntry(game.trick)?.player ?? game.leader;
  } else {
    game.currentPlayer = nextPlayer(playerIndex, game.players.length);
  }

  return true;
}

function assignTrickCards(game, winner) {
  for (const entry of game.trick) {
    if (entry.card.type === "excuse" && entry.player !== winner) {
      addCardToPile(game.players[entry.player], entry.card);
      game.pendingExcuseCompensations.push({ from: entry.player, to: winner });
      game.log.unshift(`L'Excuse reste a ${playerName(game, entry.player)}.`);
      continue;
    }

    addCardToPile(game.players[winner], entry.card);
  }

  settlePendingExcuseCompensations(game);
}

function announceHandful(playerIndex) {
  const game = getCurrentGame();
  if (!game || game.phase !== "playing" || game.trickNumber !== 1 || game.trick.length > 0) {
    return;
  }

  const handful = detectHandfuls([game.players[playerIndex]], game.playerCount)[0];
  if (!handful || game.players[playerIndex].announcedHandful) {
    return;
  }

  const announced = { ...handful, player: playerIndex };
  game.players[playerIndex].announcedHandful = true;
  game.handfuls.push(announced);
  game.log.unshift(`${playerName(game, playerIndex)} annonce une ${announced.level} (${announced.bonus} points).`);
  saveProgress();
  render();
}

function autoAnnounceOpponentHandfuls(game) {
  if (game.trickNumber !== 1 || game.trick.length > 0) {
    return;
  }

  for (let playerIndex = 1; playerIndex < game.players.length; playerIndex += 1) {
    const handful = detectHandfuls([game.players[playerIndex]], game.playerCount)[0];
    if (!handful || game.players[playerIndex].announcedHandful) {
      continue;
    }

    const announced = { ...handful, player: playerIndex };
    game.players[playerIndex].announcedHandful = true;
    game.handfuls.push(announced);
    game.log.unshift(`${playerName(game, playerIndex)} annonce une ${announced.level} (${announced.bonus} points).`);
  }
}

function resolveTrick(game) {
  const winner = getWinningEntry(game.trick)?.player ?? game.leader;
  const cards = game.trick.map((entry) => entry.card);
  const player = game.players[winner];
  const beforePoints = player.points;

  assignTrickCards(game, winner);
  player.tricks += 1;

  if (game.trickNumber === (game.totalTricks || 18) && cards.some((card) => card.id === "trump-1")) {
    game.petitAuBout = {
      player: winner,
      team: player.team,
    };
  }

  game.log.unshift(
    `${playerName(game, winner)} remporte le pli ${game.trickNumber} (${formatPoints(
      Math.max(0, player.points - beforePoints)
    )} points marques).`
  );
  if (!game.trickReviews) {
    game.trickReviews = [];
  }
  const reviewCards = game.trick.map((entry) => ({ player: entry.player, card: cloneCard(entry.card) }));
  const review = {
    trickNumber: game.trickNumber,
    winner,
    cards: reviewCards,
    trickPoints: pointsOf(cards),
    explanation: explainTrickWinner(reviewCards, winner, game),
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
          }
        : null,
  };
  game.trickReviews.unshift(review);
  game.replayReviewIndex = 0;
  game.replayStep = review.cards.length;
  game.pendingUserReview = null;
  game.feedback = `${playerName(game, winner)} prend la main.`;
  game.trick = [];
  game.trickComplete = false;
  game.leader = winner;
  game.currentPlayer = winner;
  game.trickNumber += 1;
  game.hint = null;
  game.hintSelectedId = null;
  game.hintTitle = null;

  if (game.players.every((seat) => seat.hand.length === 0)) {
    game.phase = "ended";
    game.finalScore = calculateFinalScore(game);
    recordGameFinished(game);
    game.log.unshift(
      `Partie terminée. ${playerName(game, game.taker)} ${game.finalScore.success ? "réussit" : "chute"} ${
        game.contract.name
      } de ${formatPoints(Math.abs(game.finalScore.delta))} point(s).`
    );
  }
}

function nextBidder(game, fromPlayer) {
  for (let offset = 1; offset <= game.players.length; offset += 1) {
    const candidate = (fromPlayer + offset) % game.players.length;
    if (!game.bidding.passed[candidate]) {
      return candidate;
    }
  }
  return fromPlayer;
}

function shouldFinishBidding(game) {
  const activePlayers = game.bidding.passed.filter((passed) => !passed).length;
  if (!game.bidding.highestContractId) {
    return activePlayers === 0;
  }
  return game.bidding.turnsSinceBid >= game.players.length - 1 || activePlayers <= 1;
}

function finishBidding(game) {
  if (!game.bidding.highestContractId) {
    game.phase = "passedOut";
    game.feedback = "Tout le monde passe. Recommencez pour une nouvelle donne.";
    game.log.unshift("La donne est passée par tous les joueurs.");
    return;
  }

  const taker = game.bidding.highestBidder;
  const contract = CONTRACTS[game.bidding.highestContractId];
  game.taker = taker;
  game.contract = contract;
  for (let index = 0; index < game.players.length; index += 1) {
    game.players[index].team = index === taker ? "taker" : "defense";
  }
  if (game.playerCount === 5) {
    assignCalledPartner(game, taker);
  }

  game.log.unshift(`${playerName(game, taker)} devient preneur sur ${contract.name}.`);
  prepareGameAfterBidding(game);
}

function assignCalledPartner(game, taker) {
  const ranks = ["R", "D", "C", "V"];
  let calledCard = null;
  let calledPlayer = taker;

  for (const rank of ranks) {
    const candidates = SUITS.map((suit) => `${suit.id}-${rank}`).map(cardById);
    const heldByAnother = candidates.find((candidate) =>
      game.players.some((player, index) => index !== taker && player.hand.some((card) => card.id === candidate.id))
    );
    const fallbackHeld = candidates.find((candidate) =>
      game.players.some((player) => player.hand.some((card) => card.id === candidate.id))
    );
    calledCard = heldByAnother || fallbackHeld || null;
    if (calledCard) {
      calledPlayer = game.players.findIndex((player) => player.hand.some((card) => card.id === calledCard.id));
      break;
    }
  }

  if (!calledCard || calledPlayer === -1) {
    return;
  }

  game.calledCard = calledCard;
  game.calledPlayer = calledPlayer;
  if (calledPlayer !== taker) {
    game.players[calledPlayer].team = "taker";
    game.log.unshift(
      `${playerName(game, taker)} appelle ${cardName(calledCard)}: ${playerName(game, calledPlayer)} est partenaire.`
    );
  } else {
    game.log.unshift(`${playerName(game, taker)} appelle ${cardName(calledCard)} et joue seul.`);
  }
}

function prepareGameAfterBidding(game) {
  if (game.contract.dogMode === "take") {
    if (game.taker === 0) {
      game.phase = "dog";
      game.feedback = "Prenez le chien, puis faites votre écart.";
      return;
    }

    game.players[game.taker].hand = sortHand([...game.players[game.taker].hand, ...game.dog]);
    game.log.unshift(`${playerName(game, game.taker)} prend le chien.`);
    game.dog = [];
    autoDiscardForTaker(game);
    game.phase = "playing";
    autoAnnounceOpponentHandfuls(game);
    game.feedback = `${playerName(game, game.taker)} a fait son écart. Vous jouez en défense.`;
    return;
  }

  if (game.contract.dogMode === "taker") {
    giveCardsToPlayer(game, game.taker, game.dog, "cartes du chien");
    game.dog = [];
  } else if (game.contract.dogMode === "defense") {
    const defenseIndex = game.players.findIndex((player) => player.team === "defense");
    for (const card of game.dog) {
      addCardToPile(game.players[defenseIndex], card);
    }
    game.dog = [];
    game.log.unshift("Le chien est réservé à la défense pour le score.");
  }

  game.phase = "playing";
  autoAnnounceOpponentHandfuls(game);
}

function autoDiscardForTaker(game) {
  const player = game.players[game.taker];
  const discard = chooseDiscardCards(player.hand, game.dogSize || 6);
  for (const card of discard) {
    removeCardFromHand(player.hand, card.id);
    addCardToPile(player, card);
  }
  player.hand = sortHand(player.hand);
  game.discard = discard;
  game.log.unshift(`${playerName(game, game.taker)} écarte ${game.dogSize || 6} cartes.`);
}
