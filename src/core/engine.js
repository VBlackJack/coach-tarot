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

// Full-deal simulation on public information.
//
// A card is a small integer: 0..55 = suit * 14 + rank index, 56..76 = trumps 1..21, 77 = Excuse.
// A hand is SLOTS integers: one bit mask per suit (bit = rank index), one mask for trumps (bit 0 = the Petit)
// and a flag for the Excuse. Points are counted in half points so that every value stays an integer.
// Camps are numbers: TAKER_CAMP or DEFENSE_CAMP.
const TarotEngine = (() => {
  const SUIT_COUNT = 4;
  const SUIT_SIZE = 14;
  const SUIT_CARDS = SUIT_COUNT * SUIT_SIZE;
  const TRUMP_COUNT = 21;
  const DECK_SIZE = SUIT_CARDS + TRUMP_COUNT + 1;
  const EXCUSE = DECK_SIZE - 1;
  const PETIT = SUIT_CARDS;
  const WORLD = SUIT_CARDS + TRUMP_COUNT - 1;
  const TRUMP_LINE = SUIT_COUNT;
  const EXCUSE_SLOT = SUIT_COUNT + 1;
  const SLOTS = SUIT_COUNT + 2;
  const FULL_SUIT = (1 << SUIT_SIZE) - 1;
  const FULL_TRUMPS = (1 << TRUMP_COUNT) - 1;
  const KING_RANK = SUIT_SIZE - 1;
  const KING_BIT = 1 << KING_RANK;

  const DEFENSE_CAMP = 0;
  const TAKER_CAMP = 1;

  const BOUT_HALF_POINTS = 9;
  const CONTRACT_BASE = 25;
  const PETIT_BONUS = 10;
  const SLAM_BONUS = 200;
  // Smoothing of the win or lose step, so that a few simulations already tell two cards apart.
  const UTILITY_SPREAD = 6;
  const UTILITY_CENTER = 0.25;

  const DEFAULT_WORLDS = 200;
  const MIN_WORLDS = 16;
  const DEFAULT_MAX_MS = 120;
  const SEED_RANGE = 2000000000;
  const DISCARD_WORLDS = 160;
  const ESTIMATE_WORLDS = 300;

  // Playout policy thresholds.
  const SAFE_TRUMP = 17;
  const SAFE_KING_CARDS_GONE = 5;
  const LONG_TRUMPS = 4;
  const COSTLY_HALF_POINTS = 5;
  const HIGH_CUT_TRUMP = 14;
  const EXCUSE_KEEP_TRICKS = 4;
  // Highest number of cards that are not masters in a hand considered able to take every trick.
  const SLAM_LOSERS = 1;

  const HALF_POINTS = new Int32Array(DECK_SIZE);
  for (let card = 0; card < SUIT_CARDS; card += 1) {
    HALF_POINTS[card] = RANKS[card % SUIT_SIZE].points * 2;
  }
  for (let card = SUIT_CARDS; card < EXCUSE; card += 1) {
    HALF_POINTS[card] = card === PETIT || card === WORLD ? BOUT_HALF_POINTS : 1;
  }
  HALF_POINTS[EXCUSE] = BOUT_HALF_POINTS;

  const TARGET_HALF_POINTS = [0, 1, 2, 3].map((bouts) => targetForBouts(bouts) * 2);

  const CARD_IDS = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      CARD_IDS.push(`${suit.id}-${rank.id}`);
    }
  }
  for (let value = 1; value <= TRUMP_COUNT; value += 1) {
    CARD_IDS.push(`trump-${value}`);
  }
  CARD_IDS.push("excuse");
  const CARD_INDEX = new Map(CARD_IDS.map((id, index) => [id, index]));

  const toIndex = (card) => CARD_INDEX.get(typeof card === "string" ? card : card?.id);
  const toId = (index) => CARD_IDS[index];
  const isBout = (card) => card === PETIT || card === WORLD || card === EXCUSE;
  const suitOf = (card) => (card / SUIT_SIZE) | 0;

  // ---- random generator (xorshift), independent from Math.random once seeded ----
  let randomState = 1;

  function setSeed(seed) {
    randomState = seed | 0 || 1;
  }

  function random() {
    randomState ^= randomState << 13;
    randomState ^= randomState >>> 17;
    randomState ^= randomState << 5;
    return (randomState >>> 0) / 4294967296;
  }

  const randomSeed = () => (random() * SEED_RANGE) | 0;
  const callerSeed = (seed) => (seed === undefined ? Math.floor(Math.random() * SEED_RANGE) : seed);

  // ---- bit helpers ----
  const highestBit = (mask) => 31 - Math.clz32(mask);
  // mask & -mask isolates the lowest set bit.
  const lowestBit = (mask) => 31 - Math.clz32(mask & -mask);

  function bitCount(mask) {
    let count = 0;
    for (let rest = mask; rest; rest &= rest - 1) {
      count += 1;
    }
    return count;
  }

  // Cards of `held` that no card still outside this hand can beat: everything above the highest missing card.
  function masters(held, gone, full) {
    const missing = full & ~gone & ~held;
    return missing ? held & ~((2 << highestBit(missing)) - 1) : held;
  }

  function addCard(hands, offset, card) {
    if (card < SUIT_CARDS) {
      hands[offset + suitOf(card)] |= 1 << card % SUIT_SIZE;
    } else if (card === EXCUSE) {
      hands[offset + EXCUSE_SLOT] = 1;
    } else {
      hands[offset + TRUMP_LINE] |= 1 << (card - SUIT_CARDS);
    }
  }

  function removeCard(hands, offset, card) {
    if (card < SUIT_CARDS) {
      hands[offset + suitOf(card)] &= ~(1 << card % SUIT_SIZE);
    } else if (card === EXCUSE) {
      hands[offset + EXCUSE_SLOT] = 0;
    } else {
      hands[offset + TRUMP_LINE] &= ~(1 << (card - SUIT_CARDS));
    }
  }

  const handIsEmpty = (hands, offset) =>
    !(
      hands[offset] |
      hands[offset + 1] |
      hands[offset + 2] |
      hands[offset + 3] |
      hands[offset + TRUMP_LINE] |
      hands[offset + EXCUSE_SLOT]
    );

  // ---- playing position ----
  function createPosition(playerCount) {
    return {
      n: playerCount,
      hands: new Int32Array(playerCount * SLOTS),
      camps: new Int8Array(playerCount),
      gone: new Int32Array(SUIT_COUNT + 1),
      trickPlayers: new Int8Array(playerCount),
      trickCards: new Int16Array(playerCount),
      wonTricks: new Int16Array(2),
      openingCard: -1,
      openingSuit: -1,
      len: 0,
      cur: 0,
      left: 0,
      total: 0,
      pts: 0,
      bouts: 0,
      lead: -1,
      best: -1,
      bestPlayer: -1,
      bestTrump: 0,
      excuseWinner: -1,
      petit: 0,
      petitPenultimate: 0,
      petitCamp: -1,
      tricksPlayed: 0,
      firstWinner: -1,
      firstPoints: 0,
    };
  }

  const SCALAR_FIELDS = [
    "openingCard", "openingSuit", "len", "cur", "left", "total", "pts", "bouts", "lead", "best", "bestPlayer",
    "bestTrump", "excuseWinner", "petit", "petitPenultimate", "petitCamp", "tricksPlayed", "firstWinner", "firstPoints",
  ];

  function copyPosition(target, source) {
    target.hands.set(source.hands);
    target.camps.set(source.camps);
    target.gone.set(source.gone);
    target.trickPlayers.set(source.trickPlayers);
    target.trickCards.set(source.trickCards);
    target.wonTricks.set(source.wonTricks);
    for (let index = 0; index < SCALAR_FIELDS.length; index += 1) {
      target[SCALAR_FIELDS[index]] = source[SCALAR_FIELDS[index]];
    }
  }

  function resetPosition(x) {
    x.hands.fill(0);
    x.gone.fill(0);
    x.camps.fill(DEFENSE_CAMP);
    x.wonTricks.fill(0);
    x.openingCard = -1;
    x.openingSuit = -1;
    x.len = 0;
    x.cur = 0;
    x.pts = 0;
    x.bouts = 0;
    x.lead = -1;
    x.best = -1;
    x.bestPlayer = -1;
    x.bestTrump = 0;
    x.excuseWinner = -1;
    x.petit = 0;
    x.petitPenultimate = 0;
    x.petitCamp = -1;
    x.tricksPlayed = 0;
    x.firstWinner = -1;
    x.firstPoints = 0;
  }

  // Forbids leading the called suit at the very first trick (five players), the called card excepted.
  function setOpeningRestriction(x, calledCard) {
    x.openingCard = calledCard >= 0 && calledCard < SUIT_CARDS ? calledCard : -1;
    x.openingSuit = x.openingCard < 0 ? -1 : suitOf(x.openingCard);
  }

  // True when the camp of the player won every trick before this last one.
  const hasWonEveryTrick = (x, player) => x.total > 1 && x.wonTricks[x.camps[player]] === x.total - 1;

  function applyCard(x, player, card) {
    removeCard(x.hands, player * SLOTS, card);
    if (card < SUIT_CARDS) {
      x.gone[suitOf(card)] |= 1 << card % SUIT_SIZE;
    } else if (card !== EXCUSE) {
      x.gone[TRUMP_LINE] |= 1 << (card - SUIT_CARDS);
    }
    x.trickPlayers[x.len] = player;
    x.trickCards[x.len] = card;
    x.len += 1;

    if (card === EXCUSE) {
      // In the last trick, the Excuse of a camp heading for the slam takes the trick.
      if (x.left === 1 && hasWonEveryTrick(x, player)) {
        x.excuseWinner = player;
      }
    } else if (x.lead < 0) {
      x.lead = card < SUIT_CARDS ? suitOf(card) : TRUMP_LINE;
      x.best = card;
      x.bestPlayer = player;
      x.bestTrump = card >= SUIT_CARDS ? card - SUIT_CARDS + 1 : 0;
    } else if (card >= SUIT_CARDS) {
      if (card - SUIT_CARDS + 1 > x.bestTrump) {
        x.bestTrump = card - SUIT_CARDS + 1;
        x.best = card;
        x.bestPlayer = player;
      }
    } else if (x.bestTrump === 0 && suitOf(card) === x.lead && card > x.best) {
      x.best = card;
      x.bestPlayer = player;
    }

    if (x.len === x.n) {
      endTrick(x);
    } else {
      x.cur = (player + 1) % x.n;
    }
  }

  function endTrick(x) {
    const winner = x.excuseWinner >= 0 ? x.excuseWinner : x.bestPlayer >= 0 ? x.bestPlayer : x.trickPlayers[0];
    const winnerCamp = x.camps[winner];
    const last = x.left === 1;
    let points = 0;

    for (let index = 0; index < x.n; index += 1) {
      const card = x.trickCards[index];
      const camp = x.camps[x.trickPlayers[index]];
      points += HALF_POINTS[card];
      if (card === EXCUSE && x.excuseWinner < 0) {
        scoreExcuse(x, camp, winnerCamp, last);
        continue;
      }
      if (winnerCamp === TAKER_CAMP) {
        x.pts += HALF_POINTS[card];
        if (isBout(card)) {
          x.bouts += 1;
        }
      }
      if (card === PETIT) {
        x.petitCamp = winnerCamp;
        const sign = winnerCamp === TAKER_CAMP ? 1 : -1;
        if (last) {
          x.petit = sign;
        } else if (x.left === 2) {
          x.petitPenultimate = sign;
        }
      }
    }

    // Slam finished by the Excuse: the Petit counts "au bout" in the trick before.
    if (last && x.excuseWinner >= 0 && x.petitPenultimate !== 0) {
      x.petit = x.petitPenultimate;
    }
    if (x.tricksPlayed === 0) {
      x.firstWinner = winner;
      x.firstPoints = points;
    }
    x.tricksPlayed += 1;
    x.wonTricks[winnerCamp] += 1;
    x.left -= 1;
    x.len = 0;
    x.lead = -1;
    x.best = -1;
    x.bestPlayer = -1;
    x.bestTrump = 0;
    x.excuseWinner = -1;
    x.cur = winner;
  }

  function scoreExcuse(x, camp, winnerCamp, last) {
    let owner = camp;
    // Played last, the Excuse changes camp and nothing is owed, unless the other camp has won every trick before:
    // a camp that is slammed keeps it.
    const slammed = camp !== winnerCamp && x.total > 1 && x.wonTricks[camp] === 0;
    if (last && !slammed) {
      owner = 1 - camp;
    } else if (camp !== winnerCamp) {
      // The camp that keeps the Excuse gives a half point card to the winner of the trick.
      x.pts += winnerCamp === TAKER_CAMP ? 1 : -1;
    }
    if (owner === TAKER_CAMP) {
      x.pts += BOUT_HALF_POINTS;
      x.bouts += 1;
    }
  }

  // ---- legal moves ----
  const MOVES = new Int16Array(32);

  function openingBlocked(x, player) {
    if (x.openingSuit < 0 || x.len !== 0 || x.left !== x.total) {
      return 0;
    }
    const offset = player * SLOTS;
    const held = x.hands[offset + x.openingSuit];
    const blocked = held & ~(1 << x.openingCard % SUIT_SIZE);
    if (!blocked) {
      return 0;
    }
    x.hands[offset + x.openingSuit] = held & ~blocked;
    const nothingElse = handIsEmpty(x.hands, offset);
    x.hands[offset + x.openingSuit] = held;
    return nothingElse ? 0 : blocked;
  }

  // Writes the playable cards of the player in MOVES and returns their number.
  function legalMoves(x, player) {
    const offset = player * SLOTS;
    const blocked = openingBlocked(x, player);
    if (blocked) {
      x.hands[offset + x.openingSuit] &= ~blocked;
    }
    let count = 0;
    const pushSuit = (suit) => {
      for (let mask = x.hands[offset + suit]; mask; mask &= mask - 1) {
        MOVES[count++] = suit * SUIT_SIZE + lowestBit(mask);
      }
    };
    const pushTrumps = (trumps) => {
      for (let mask = trumps; mask; mask &= mask - 1) {
        MOVES[count++] = SUIT_CARDS + lowestBit(mask);
      }
    };
    const trumps = x.hands[offset + TRUMP_LINE];

    if (x.lead < 0) {
      pushTrumps(trumps);
      for (let suit = 0; suit < SUIT_COUNT; suit += 1) {
        pushSuit(suit);
      }
    } else if (x.lead < SUIT_COUNT && x.hands[offset + x.lead]) {
      pushSuit(x.lead);
    } else if (trumps) {
      const over = trumps & ~((1 << x.bestTrump) - 1);
      pushTrumps(over || trumps);
    } else {
      for (let suit = 0; suit < SUIT_COUNT; suit += 1) {
        pushSuit(suit);
      }
    }
    if (x.hands[offset + EXCUSE_SLOT]) {
      MOVES[count++] = EXCUSE;
    }
    if (blocked) {
      x.hands[offset + x.openingSuit] |= blocked;
    }
    return count;
  }

  // ---- playout policy ----

  // Cheap discard: lowest value, from the shortest suit.
  function lowDiscard(x, offset) {
    let best = -1;
    let bestValue = 99;
    for (let suit = 0; suit < SUIT_COUNT; suit += 1) {
      const mask = x.hands[offset + suit];
      if (!mask) {
        continue;
      }
      const card = suit * SUIT_SIZE + lowestBit(mask);
      const value = HALF_POINTS[card] * 4 + bitCount(mask) + random();
      if (value < bestValue) {
        bestValue = value;
        best = card;
      }
    }
    return best;
  }

  // Loads points on a trick the camp will take, keeping a king that can still win a trick of its own.
  function highDiscard(x, offset) {
    let best = -1;
    let bestValue = -1;
    for (let suit = 0; suit < SUIT_COUNT; suit += 1) {
      const mask = x.hands[offset + suit];
      if (!mask) {
        continue;
      }
      const rank = highestBit(mask);
      const card = suit * SUIT_SIZE + rank;
      let value = HALF_POINTS[card];
      if (rank === KING_RANK && !x.gone[suit]) {
        value -= 3;
      }
      value += random() * 0.5;
      if (value > bestValue) {
        bestValue = value;
        best = card;
      }
    }
    return best;
  }

  function handLosers(x, offset) {
    let losers = 0;
    for (let suit = 0; suit < SUIT_COUNT; suit += 1) {
      const mask = x.hands[offset + suit];
      losers += bitCount(mask & ~masters(mask, x.gone[suit], FULL_SUIT));
    }
    const trumps = x.hands[offset + TRUMP_LINE];
    return losers + bitCount(trumps & ~masters(trumps, x.gone[TRUMP_LINE], FULL_TRUMPS));
  }

  // Leading for the slam: draw trumps from the top, then cash the master cards.
  function slamLead(x, offset) {
    const trumps = x.hands[offset + TRUMP_LINE];
    const masterTrumps = masters(trumps, x.gone[TRUMP_LINE], FULL_TRUMPS);
    const outside = TRUMP_COUNT - bitCount(x.gone[TRUMP_LINE]) - bitCount(trumps);
    if (masterTrumps && outside > 0) {
      return SUIT_CARDS + highestBit(masterTrumps);
    }
    for (let suit = 0; suit < SUIT_COUNT; suit += 1) {
      const top = masters(x.hands[offset + suit], x.gone[suit], FULL_SUIT);
      if (top) {
        return suit * SUIT_SIZE + highestBit(top);
      }
    }
    return masterTrumps ? SUIT_CARDS + highestBit(masterTrumps) : -1;
  }

  function leadCard(x, player, mayExcuse, slamAlive) {
    const offset = player * SLOTS;
    const trumps = x.hands[offset + TRUMP_LINE];
    const suitCards = x.hands[offset] | x.hands[offset + 1] | x.hands[offset + 2] | x.hands[offset + 3];
    if (!trumps && !suitCards) {
      return x.hands[offset + EXCUSE_SLOT] ? EXCUSE : -1;
    }
    if (slamAlive && handLosers(x, offset) <= SLAM_LOSERS) {
      const card = slamLead(x, offset);
      if (card >= 0) {
        return card;
      }
    }
    const camp = x.camps[player];
    let best = -1;
    let bestValue = -1e9;
    for (let suit = 0; suit < SUIT_COUNT; suit += 1) {
      const mask = x.hands[offset + suit];
      if (!mask) {
        continue;
      }
      const count = bitCount(mask);
      const top = highestBit(mask);
      const low = lowestBit(mask);
      const gone = bitCount(x.gone[suit]);
      if (masters(mask, x.gone[suit], FULL_SUIT) >>> top) {
        const value = 3 + HALF_POINTS[suit * SUIT_SIZE + top] * 0.5 - gone * 0.9 + random() * 2;
        if (value > bestValue) {
          bestValue = value;
          best = suit * SUIT_SIZE + top;
        }
      }
      const value =
        (camp === TAKER_CAMP ? count * 0.8 : count * 0.6 + gone * 0.12) -
        HALF_POINTS[suit * SUIT_SIZE + low] * 0.8 +
        random() * 2.5;
      if (value > bestValue) {
        bestValue = value;
        best = suit * SUIT_SIZE + low;
      }
    }
    if (trumps) {
      const count = bitCount(trumps);
      const top = highestBit(trumps);
      const outside = TRUMP_COUNT - bitCount(x.gone[TRUMP_LINE]) - count;
      // Every trump but the Petit, unless the Petit is the only one.
      const spare = trumps & ~1 ? lowestBit(trumps & ~1) : 0;
      if (outside > 0 && camp === TAKER_CAMP && count >= LONG_TRUMPS) {
        const master = masters(trumps, x.gone[TRUMP_LINE], FULL_TRUMPS) >>> top;
        const value = (count - outside / (x.n - 1)) * 1.1 + (master ? 2 : 0) + random() * 2;
        if (value > bestValue) {
          bestValue = value;
          best = SUIT_CARDS + (master ? top : spare);
        }
      }
      if (best < 0) {
        best = SUIT_CARDS + spare;
      }
    }
    return best;
  }

  function followCard(x, player, mayExcuse) {
    const offset = player * SLOTS;
    const trumps = x.hands[offset + TRUMP_LINE];
    const camp = x.camps[player];
    const last = x.len === x.n - 1;
    const ally = x.bestPlayer >= 0 && x.camps[x.bestPlayer] === camp;
    const safe =
      ally &&
      (last ||
        x.bestTrump >= SAFE_TRUMP ||
        (x.lead < SUIT_COUNT &&
          x.bestTrump === 0 &&
          x.best % SUIT_SIZE === KING_RANK &&
          bitCount(x.gone[x.lead]) <= SAFE_KING_CARDS_GONE));

    if (x.lead < SUIT_COUNT && x.hands[offset + x.lead]) {
      const suit = x.lead;
      const mask = x.hands[offset + suit];
      const top = suit * SUIT_SIZE + highestBit(mask);
      const low = suit * SUIT_SIZE + lowestBit(mask);
      if (x.bestTrump > 0) {
        return safe ? top : low;
      }
      if (top > x.best) {
        const master = masters(mask, x.gone[suit], FULL_SUIT) >>> highestBit(mask);
        return last || master || (ally && safe) ? top : low;
      }
      if (safe) {
        return top;
      }
      return mayExcuse && HALF_POINTS[low] >= COSTLY_HALF_POINTS && !ally ? EXCUSE : low;
    }

    if (trumps) {
      const over = trumps & ~((1 << x.bestTrump) - 1);
      if (over) {
        if (over & 1 && (last || over === 1)) {
          return PETIT;
        }
        const rank = lowestBit(over & ~1 || over);
        if (mayExcuse && !last && rank >= HIGH_CUT_TRUMP && x.left > EXCUSE_KEEP_TRICKS && random() < 0.5) {
          return EXCUSE;
        }
        return SUIT_CARDS + rank;
      }
      if (trumps & 1 && safe) {
        return PETIT;
      }
      const spare = trumps & ~1;
      if (!spare) {
        return mayExcuse ? EXCUSE : PETIT;
      }
      return SUIT_CARDS + lowestBit(spare);
    }

    if (!(x.hands[offset] | x.hands[offset + 1] | x.hands[offset + 2] | x.hands[offset + 3])) {
      return x.hands[offset + EXCUSE_SLOT] ? EXCUSE : -1;
    }
    if (safe || (ally && random() < 0.6)) {
      return highDiscard(x, offset);
    }
    const card = lowDiscard(x, offset);
    return mayExcuse && HALF_POINTS[card] >= COSTLY_HALF_POINTS ? EXCUSE : card;
  }

  function chooseCard(x, player) {
    const offset = player * SLOTS;
    const hasExcuse = x.hands[offset + EXCUSE_SLOT] !== 0;
    const slamAlive = x.wonTricks[1 - x.camps[player]] === 0;
    // A camp still heading for the slam keeps the Excuse for the last trick.
    const keepExcuse = slamAlive && x.left > 1;
    if (hasExcuse && x.left === 2 && !keepExcuse) {
      return EXCUSE;
    }
    const mayExcuse = hasExcuse && !keepExcuse;
    return x.lead < 0 ? leadCard(x, player, mayExcuse, slamAlive) : followCard(x, player, mayExcuse);
  }

  function policyCard(x, player) {
    const blocked = openingBlocked(x, player);
    if (!blocked) {
      return chooseCard(x, player);
    }
    const slot = player * SLOTS + x.openingSuit;
    x.hands[slot] &= ~blocked;
    const card = chooseCard(x, player);
    x.hands[slot] |= blocked;
    return card;
  }

  function playOut(x) {
    while (x.left > 0) {
      const card = policyCard(x, x.cur);
      if (card < 0) {
        // Positions built by hand may hold uneven hands: the deal stops with the first empty one.
        return;
      }
      applyCard(x, x.cur, card);
    }
  }

  // ---- scoring of a finished position, always from the taker camp, per defender ----
  const cardMargin = (x) => (x.pts - TARGET_HALF_POINTS[x.bouts]) / 2;

  function slamSign(x) {
    if (x.total < 2) {
      return 0;
    }
    if (x.wonTricks[TAKER_CAMP] === x.total) {
      return 1;
    }
    return x.wonTricks[DEFENSE_CAMP] === x.total ? -1 : 0;
  }

  // `terms` holds the contract multiplier and the total of the announced handful bonuses.
  function utility(x, terms) {
    const margin = cardMargin(x);
    const step = Math.tanh((margin + UTILITY_CENTER) / UTILITY_SPREAD);
    return (
      terms.multiplier * (margin + CONTRACT_BASE * step + PETIT_BONUS * x.petit) +
      terms.handfulBonus * step +
      SLAM_BONUS * slamSign(x)
    );
  }

  function dealScore(x, terms) {
    const margin = cardMargin(x);
    const success = margin >= 0;
    const rounded = success ? Math.ceil(margin) : -Math.floor(margin);
    const sign = success ? 1 : -1;
    return (
      sign * ((CONTRACT_BASE + rounded) * terms.multiplier + terms.handfulBonus) +
      PETIT_BONUS * terms.multiplier * x.petit +
      SLAM_BONUS * slamSign(x)
    );
  }

  // ---- view: what one seat is entitled to know ----

  // Builds the view from the public information and the viewer's own cards. Nothing about another hand, the hidden
  // partner or the hidden dog is read here.
  function buildView(game, seat) {
    const playerCount = game.players.length;
    const hand = game.players[seat].hand.map(toIndex);
    const contract = game.contract || CONTRACTS[DEFAULT_CONTRACT_ID];
    const dogMode = contract.dogMode || CONTRACTS[contract.id]?.dogMode || "take";
    const trick = (game.trick || []).map((entry) => [entry.player, toIndex(entry.card)]);
    const history = [...(game.trickReviews || [])]
      .sort((a, b) => a.trickNumber - b.trickNumber)
      .map((review) => ({
        winner: review.winner,
        cards: review.cards.map((entry) => [entry.player, toIndex(entry.card)]),
      }));
    const left = hand.length + (trick.some(([player]) => player === seat) ? 1 : 0);
    const view = {
      n: playerCount,
      me: seat,
      taker: game.taker,
      multiplier: contract.multiplier || 1,
      handfulBonus: (game.handfuls || []).reduce((sum, handful) => sum + (handful.bonus || 0), 0),
      dogMode,
      dogSize: game.dogSize ?? dogSizeForCount(playerCount),
      left,
      total: history.length + left,
      hand,
      counts: Array.from({ length: playerCount }, (_, player) =>
        trick.some(([other]) => other === player) ? left - 1 : left
      ),
      voids: new Array(playerCount).fill(0),
      trumpCap: new Array(playerCount).fill(TRUMP_COUNT),
      held: Array.from({ length: playerCount }, () => []),
      seen: new Uint8Array(DECK_SIZE),
      history,
      trick,
      camps: Array.from({ length: playerCount }, (_, player) => publicTeam(game, seat, player)),
      calledCard: -1,
      knownPartner: -1,
      partnerKnown: true,
      shownDog: [],
      pileSize: 0,
      pileDiscardOnly: false,
      pileCamp: DEFENSE_CAMP,
      knownPilePoints: 0,
    };
    for (const card of hand) {
      view.seen[card] = 1;
    }
    for (const review of history) {
      observeTrick(view, review.cards);
    }
    observeTrick(view, trick);
    readDog(view, game);
    readHandfuls(view, game);
    readPartner(view, game);
    return view;
  }

  // Marks the played cards and deduces voids and trump limits.
  function observeTrick(view, cards) {
    let lead = -1;
    let bestTrump = 0;
    for (const [player, card] of cards) {
      view.seen[card] = 1;
      if (card === EXCUSE) {
        continue;
      }
      const trump = card >= SUIT_CARDS ? card - SUIT_CARDS + 1 : 0;
      if (lead < 0) {
        lead = trump ? TRUMP_LINE : suitOf(card);
        bestTrump = trump;
        continue;
      }
      if (lead < SUIT_COUNT && (trump || suitOf(card) !== lead)) {
        view.voids[player] |= 1 << lead;
      }
      if (!trump && suitOf(card) !== lead) {
        view.trumpCap[player] = 0;
      }
      if (trump > bestTrump) {
        bestTrump = trump;
      } else if (trump) {
        view.trumpCap[player] = Math.min(view.trumpCap[player], bestTrump - 1);
      }
    }
  }

  function readDog(view, game) {
    const shownDiscard = (game.shownDiscard || []).map(toIndex);
    const revealed = (game.revealedDog || []).map(toIndex);
    if (view.dogMode !== "take") {
      view.pileSize = view.dogSize;
      view.pileCamp = view.dogMode === "taker" ? TAKER_CAMP : DEFENSE_CAMP;
      return;
    }
    view.pileCamp = TAKER_CAMP;
    if (view.me === view.taker) {
      for (const card of (game.discard || []).map(toIndex)) {
        view.seen[card] = 1;
        view.knownPilePoints += HALF_POINTS[card];
      }
      return;
    }
    for (const card of shownDiscard) {
      view.seen[card] = 1;
      view.knownPilePoints += HALF_POINTS[card];
    }
    view.pileSize = Math.max(0, view.dogSize - shownDiscard.length);
    view.pileDiscardOnly = true;
    view.shownDog = revealed.filter((card) => !view.seen[card]);
  }

  function readHandfuls(view, game) {
    for (const handful of game.handfuls || []) {
      const player = handful.player;
      const cards = (handful.cards || []).map(toIndex).filter((card) => card !== undefined);
      if (player === view.me) {
        continue;
      }
      for (const card of cards) {
        if (!view.seen[card]) {
          view.seen[card] = 1;
          view.held[player].push(card);
        }
      }
      // Showing the Excuse means there is no other trump than the ones shown.
      if (cards.includes(EXCUSE)) {
        view.trumpCap[player] = 0;
      }
    }
  }

  function readPartner(view, game) {
    if (view.n !== 5 || !game.calledCard) {
      return;
    }
    view.calledCard = toIndex(game.calledCard);
    const partner = view.camps.findIndex((camp, player) => camp === "taker" && player !== view.taker);
    if (partner >= 0) {
      view.knownPartner = partner;
      return;
    }
    const alone = view.camps.every((camp, player) => player === view.taker || camp === "defense");
    view.partnerKnown = alone;
  }

  // Seat holding the called card in a world, the taker when nobody else holds it.
  function partnerInWorld(view, position) {
    if (view.partnerKnown) {
      return view.knownPartner >= 0 ? view.knownPartner : view.taker;
    }
    const card = view.calledCard;
    for (const review of [...view.history.map((item) => item.cards), view.trick]) {
      const entry = review.find((item) => item[1] === card);
      if (entry) {
        return entry[0];
      }
    }
    for (let player = 0; player < view.n; player += 1) {
      if (position.hands[player * SLOTS + suitOf(card)] & (1 << card % SUIT_SIZE)) {
        return player;
      }
    }
    return view.taker;
  }

  // ---- worlds: deals of the unseen cards that agree with the view ----
  function createDealer(view) {
    const { n, me } = view;
    const pileSlot = n;
    const cards = [];
    const masks = [];
    const shownDog = new Set(view.shownDog);
    const discardable = (card) => card < SUIT_CARDS && card % SUIT_SIZE !== KING_RANK;

    for (let card = 0; card < DECK_SIZE; card += 1) {
      if (view.seen[card]) {
        continue;
      }
      let mask = 0;
      for (let player = 0; player < n; player += 1) {
        if (player !== me && allows(view, player, card)) {
          mask |= 1 << player;
        }
      }
      if (view.pileSize && (!view.pileDiscardOnly || discardable(card))) {
        mask |= 1 << pileSlot;
      }
      if (shownDog.has(card)) {
        const known = (1 << view.taker) | (discardable(card) ? 1 << pileSlot : 0);
        mask = mask & known || known;
      }
      cards.push(card);
      masks.push(mask);
    }

    const capacity = view.counts.map((count, player) =>
      player === me ? 0 : Math.max(0, count - view.held[player].length)
    );
    capacity.push(view.pileSize);

    return { view, cards, masks, capacity, free: capacity.slice(), owner: new Int8Array(cards.length),
      order: new Int32Array(cards.length), keys: new Float64Array(cards.length) };
  }

  const allows = (view, player, card) => {
    if (card === EXCUSE) {
      return true;
    }
    if (card < SUIT_CARDS) {
      return !(view.voids[player] & (1 << suitOf(card)));
    }
    return card - SUIT_CARDS + 1 <= view.trumpCap[player];
  };

  // Last resort when the constraints contradict each other: ignore voids first, then the trump limit.
  function relaxedSlot(dealer, card) {
    const { view, free } = dealer;
    for (let player = 0; player < view.n; player += 1) {
      if (free[player] > 0 && (card < SUIT_CARDS || allows(view, player, card))) {
        return player;
      }
    }
    return free.findIndex((room) => room > 0);
  }

  // Moves an already dealt card elsewhere to make room for the current one.
  function swapSlot(dealer, mask, dealt) {
    const { free, masks, owner, order } = dealer;
    for (let index = 0; index < dealt; index += 1) {
      const other = order[index];
      const slot = owner[other];
      if (slot < 0 || !((mask >> slot) & 1)) {
        continue;
      }
      for (let target = 0; target < free.length; target += 1) {
        if (free[target] > 0 && (masks[other] >> target) & 1) {
          owner[other] = target;
          free[target] -= 1;
          free[slot] += 1;
          return slot;
        }
      }
    }
    return -1;
  }

  // Known limit: late in a deal, when several seats have different known voids, the chance of a card being in a
  // given hand is slightly off its exact value. No effect on the advice could be measured.
  function dealOwners(dealer) {
    const { cards, masks, free, owner, order, keys } = dealer;
    for (let slot = 0; slot < free.length; slot += 1) {
      free[slot] = dealer.capacity[slot];
    }
    // Most constrained cards first, in random order among equals.
    for (let index = 0; index < cards.length; index += 1) {
      keys[index] = bitCount(masks[index]) + random();
      let position = index;
      while (position > 0 && keys[order[position - 1]] > keys[index]) {
        order[position] = order[position - 1];
        position -= 1;
      }
      order[position] = index;
    }
    for (let dealt = 0; dealt < cards.length; dealt += 1) {
      const index = order[dealt];
      const mask = masks[index];
      let total = 0;
      for (let slot = 0; slot < free.length; slot += 1) {
        if ((mask >> slot) & 1 && free[slot] > 0) {
          total += free[slot];
        }
      }
      let chosen = -1;
      if (total > 0) {
        let pick = random() * total;
        for (let slot = 0; slot < free.length; slot += 1) {
          if ((mask >> slot) & 1 && free[slot] > 0) {
            chosen = slot;
            pick -= free[slot];
            if (pick <= 0) {
              break;
            }
          }
        }
      } else {
        chosen = swapSlot(dealer, mask, dealt);
        if (chosen < 0) {
          chosen = relaxedSlot(dealer, cards[index]);
        }
      }
      owner[index] = chosen;
      if (chosen >= 0) {
        free[chosen] -= 1;
      }
    }
  }

  // Fills the position with one world: hands, camps, points and tricks already played, current trick.
  function dealWorld(dealer, x) {
    const { view, cards, owner } = dealer;
    const pileSlot = view.n;
    dealOwners(dealer);
    resetPosition(x);
    x.total = view.total;
    for (const card of view.hand) {
      addCard(x.hands, view.me * SLOTS, card);
    }
    for (let player = 0; player < view.n; player += 1) {
      for (const card of view.held[player]) {
        addCard(x.hands, player * SLOTS, card);
      }
    }
    let pilePoints = view.knownPilePoints;
    let pileBouts = 0;
    for (let index = 0; index < cards.length; index += 1) {
      const slot = owner[index];
      const card = cards[index];
      if (slot === pileSlot) {
        pilePoints += HALF_POINTS[card];
        pileBouts += isBout(card) ? 1 : 0;
        if (card === PETIT) {
          x.petitCamp = view.pileCamp;
        }
      } else if (slot >= 0) {
        addCard(x.hands, slot * SLOTS, card);
      }
    }
    if (view.pileCamp === TAKER_CAMP) {
      x.pts += pilePoints;
      x.bouts += pileBouts;
    }

    x.camps[view.taker] = TAKER_CAMP;
    if (view.n === 5 && view.calledCard >= 0) {
      x.camps[partnerInWorld(view, x)] = TAKER_CAMP;
      setOpeningRestriction(x, view.calledCard);
    }
    replayHistory(view, x);
    x.left = view.left;
    for (const [player, card] of view.trick) {
      applyCard(x, player, card);
    }
    x.cur = view.me;
  }

  // Counts the finished tricks with the camps of this world.
  function replayHistory(view, x) {
    for (let index = 0; index < view.history.length; index += 1) {
      const { winner, cards } = view.history[index];
      const winnerCamp = x.camps[winner];
      x.left = view.total - index;
      for (const [player, card] of cards) {
        if (card < SUIT_CARDS) {
          x.gone[suitOf(card)] |= 1 << card % SUIT_SIZE;
        } else if (card !== EXCUSE) {
          x.gone[TRUMP_LINE] |= 1 << (card - SUIT_CARDS);
        }
        if (card === EXCUSE) {
          scoreExcuse(x, x.camps[player], winnerCamp, false);
          continue;
        }
        if (winnerCamp === TAKER_CAMP) {
          x.pts += HALF_POINTS[card];
          x.bouts += isBout(card) ? 1 : 0;
        }
        if (card === PETIT) {
          x.petitCamp = winnerCamp;
          x.petitPenultimate = x.left === 2 ? (winnerCamp === TAKER_CAMP ? 1 : -1) : 0;
        }
      }
      x.wonTricks[winnerCamp] += 1;
    }
  }

  // ---- decision: every candidate on the same worlds with the same playout seeds ----
  function analyze(view, options = {}) {
    const worlds = Math.max(1, options.worlds ?? DEFAULT_WORLDS);
    const maxMs = options.maxMs ?? DEFAULT_MAX_MS;
    const minWorlds = Math.min(worlds, MIN_WORLDS);
    const started = Date.now();
    setSeed(callerSeed(options.seed));
    let stream = randomSeed();

    const dealer = createDealer(view);
    const base = createPosition(view.n);
    const x = createPosition(view.n);
    dealWorld(dealer, base);
    const candidates = Array.from(MOVES.subarray(0, legalMoves(base, view.me)));
    const count = candidates.length;
    const terms = { multiplier: view.multiplier, handfulBonus: view.handfulBonus };
    const values = candidates.map(() => []);
    const totals = candidates.map(() => ({
      utility: 0, success: 0, margin: 0, petit: 0, camp: 0, self: 0, campSwing: 0, selfSwing: 0,
    }));
    const petitSettled = view.history.some((item) => item.cards.some((entry) => entry[1] === PETIT));
    let done = 0;

    while (done < worlds && (done < minWorlds || Date.now() - started < maxMs)) {
      setSeed(stream);
      const playSeed = randomSeed();
      if (done > 0) {
        dealWorld(dealer, base);
      }
      stream = randomSeed();
      const camp = base.camps[view.me];
      const sign = camp === TAKER_CAMP ? 1 : -1;
      for (let index = 0; index < count; index += 1) {
        copyPosition(x, base);
        setSeed(playSeed + 1);
        applyCard(x, view.me, candidates[index]);
        playOut(x);
        const total = totals[index];
        const value = sign * utility(x, terms);
        const margin = sign * cardMargin(x);
        const points = x.firstPoints / 2;
        const campTakes = x.firstWinner >= 0 && x.camps[x.firstWinner] === camp;
        const selfTakes = x.firstWinner === view.me;
        values[index].push(value);
        total.utility += value;
        total.success += (cardMargin(x) >= 0) === (camp === TAKER_CAMP) ? 1 : 0;
        total.margin += margin;
        total.petit += x.petitCamp === camp ? 1 : 0;
        total.camp += campTakes ? 1 : 0;
        total.self += selfTakes ? 1 : 0;
        total.campSwing += campTakes ? points : -points;
        total.selfSwing += selfTakes ? points : -points;
      }
      done += 1;
    }

    let best = 0;
    for (let index = 1; index < count; index += 1) {
      if (totals[index].utility > totals[best].utility) {
        best = index;
      }
    }

    return {
      worlds: done,
      cards: candidates.map((card, index) => {
        const total = totals[index];
        const gap = (totals[best].utility - total.utility) / done;
        let variance = 0;
        for (let world = 0; world < done; world += 1) {
          const difference = values[best][world] - values[index][world] - gap;
          variance += difference * difference;
        }
        return {
          cardId: toId(card),
          utility: total.utility / done,
          standardError: done > 1 ? Math.sqrt(variance / (done - 1) / done) : 0,
          contractRate: total.success / done,
          margin: total.margin / done,
          trickRate: total.camp / done,
          selfRate: total.self / done,
          trickSwing: total.campSwing / done,
          selfSwing: total.selfSwing / done,
          petitRate: petitSettled ? null : total.petit / done,
        };
      }),
    };
  }

  // ---- discard plans ----

  // Candidate discards of `size` cards: void one or several suits, then complete with low or high cards.
  // Never a king nor a bout; trumps only when the other cards do not suffice.
  function discardPlans(hand, size, excluded) {
    const bySuit = [[], [], [], []];
    for (const card of hand) {
      if (card < SUIT_CARDS) {
        bySuit[suitOf(card)].push(card);
      }
    }
    for (const cards of bySuit) {
      cards.sort((a, b) => a - b);
    }
    const free = bySuit.map((cards) => cards.filter((card) => card % SUIT_SIZE !== KING_RANK && card !== excluded));
    const all = free.flat();
    const plans = new Map();
    const add = (cards) => {
      if (cards.length === size) {
        const plan = [...cards].sort((a, b) => a - b);
        plans.set(plan.join(), plan);
      }
    };

    if (all.length <= size) {
      const trumps = hand.filter((card) => card > PETIT && card < WORLD).sort((a, b) => a - b);
      add(all.concat(trumps).slice(0, size));
      return [...plans.values()];
    }
    const low = [...all].sort(
      (a, b) => HALF_POINTS[a] - HALF_POINTS[b] || bySuit[suitOf(a)].length - bySuit[suitOf(b)].length || a - b
    );
    const high = [...all].sort((a, b) => HALF_POINTS[b] - HALF_POINTS[a] || a - b);
    for (let voidSet = 0; voidSet < 1 << SUIT_COUNT; voidSet += 1) {
      const voided = free.filter((_, suit) => (voidSet >> suit) & 1).flat();
      if (voided.length > size) {
        continue;
      }
      for (const order of [low, high]) {
        add(voided.concat(order.filter((card) => !voided.includes(card)).slice(0, size - voided.length)));
      }
    }
    return [...plans.values()];
  }

  // Static value of a discard: points secured, suits emptied, honours left without protection.
  function staticDiscardValue(hand, discard) {
    let value = 0;
    for (const card of discard) {
      value += HALF_POINTS[card];
    }
    const kept = [0, 0, 0, 0];
    for (const card of hand) {
      if (card < SUIT_CARDS && !discard.includes(card)) {
        kept[suitOf(card)] |= 1 << card % SUIT_SIZE;
      }
    }
    for (let suit = 0; suit < SUIT_COUNT; suit += 1) {
      const mask = kept[suit];
      const length = bitCount(mask);
      if (!mask) {
        value += 5;
      } else if (mask & KING_BIT) {
        value += length * 0.25;
      } else {
        for (let rest = mask; rest; rest &= rest - 1) {
          const points = HALF_POINTS[suit * SUIT_SIZE + lowestBit(rest)];
          if (points > 1) {
            value -= points * (length < 4 ? 0.9 : 0.5);
          }
        }
        value -= length * 0.4;
      }
    }
    return value;
  }

  function quickDiscard(hand, size, excluded) {
    let best = [];
    let bestValue = -1e9;
    for (const plan of discardPlans(hand, size, excluded)) {
      const value = staticDiscardValue(hand, plan);
      if (value > bestValue) {
        bestValue = value;
        best = plan;
      }
    }
    return best;
  }

  function shuffleInPlace(cards) {
    for (let index = cards.length - 1; index > 0; index -= 1) {
      const swap = (random() * (index + 1)) | 0;
      const card = cards[index];
      cards[index] = cards[swap];
      cards[swap] = card;
    }
  }

  // One deal from the taker's point of view: `unknown` is shuffled, the other hands are served first.
  function setUpTakerDeal(x, unknown, deal) {
    const { n, seat, handSize, calledCard } = deal;
    resetPosition(x);
    x.total = handSize;
    x.left = handSize;
    x.camps[seat] = TAKER_CAMP;
    let next = 0;
    for (let player = 0; player < n; player += 1) {
      if (player === seat) {
        continue;
      }
      for (let index = 0; index < handSize; index += 1) {
        const card = unknown[next++];
        addCard(x.hands, player * SLOTS, card);
        if (card === calledCard) {
          x.camps[player] = TAKER_CAMP;
        }
      }
    }
    setOpeningRestriction(x, calledCard);
    x.cur = deal.first;
    return next;
  }

  function scorePile(x, card) {
    x.pts += HALF_POINTS[card];
    x.bouts += isBout(card) ? 1 : 0;
  }

  // planDiscard({ hand, size, playerCount, seat, first, calledCard }) where `hand` includes the dog.
  // Returns the discard giving the best mean result and every plan with its mean.
  function planDiscard(input, options = {}) {
    const full = input.hand.map(toIndex);
    const n = input.playerCount;
    const size = input.size ?? dogSizeForCount(n);
    const calledCard = n === 5 && input.calledCard ? toIndex(input.calledCard) : -1;
    const plans = discardPlans(full, size, calledCard);
    if (plans.length === 0) {
      return { discard: [], plans: [] };
    }
    const unknown = [];
    for (let card = 0; card < DECK_SIZE; card += 1) {
      if (!full.includes(card)) {
        unknown.push(card);
      }
    }
    const worlds = options.worlds ?? DISCARD_WORLDS;
    const maxMs = options.maxMs ?? DEFAULT_MAX_MS;
    const started = Date.now();
    setSeed(callerSeed(options.seed));
    let stream = randomSeed();
    const x = createPosition(n);
    const deal = { n, seat: input.seat ?? 0, first: input.first ?? 0, handSize: full.length - size, calledCard };
    const terms = { multiplier: 1, handfulBonus: 0 };
    const sums = plans.map(() => 0);
    let done = 0;

    while (plans.length > 1 && done < worlds && (done < MIN_WORLDS || Date.now() - started < maxMs)) {
      setSeed(stream);
      shuffleInPlace(unknown);
      const playSeed = randomSeed();
      stream = randomSeed();
      for (let index = 0; index < plans.length; index += 1) {
        setSeed(playSeed + 1);
        setUpTakerDeal(x, unknown, deal);
        for (const card of full) {
          if (plans[index].includes(card)) {
            x.pts += HALF_POINTS[card];
          } else {
            addCard(x.hands, deal.seat * SLOTS, card);
          }
        }
        playOut(x);
        sums[index] += utility(x, terms);
      }
      done += 1;
    }

    const ranked = plans
      .map((plan, index) => ({ discard: plan.map(toId), value: done ? sums[index] / done : 0 }))
      .sort((a, b) => b.value - a.value);
    return { discard: ranked[0].discard, plans: ranked, worlds: done };
  }

  // ---- contract estimates from a hand alone ----

  // Returns { petite, garde, gardeSans, gardeContre }, each { success, value } where value is the mean score
  // per defender. `first` is the seat that leads the first trick.
  function estimateContracts(hand, options = {}) {
    const own = hand.map(toIndex);
    const n = options.playerCount ?? 4;
    const size = dogSizeForCount(n);
    const seat = options.seat ?? 0;
    const calledCard = n === 5 && options.calledCard ? toIndex(options.calledCard) : -1;
    const contracts = CONTRACT_ORDER.map((id) => CONTRACTS[id]);
    const trumpCount = own.filter((card) => card >= SUIT_CARDS).length;
    const thresholds = HANDFUL_THRESHOLDS[n];
    const trumpsAndExcuse = trumpCount + (own.includes(EXCUSE) ? 1 : 0);
    // A hand holding a handful is expected to announce it.
    const handfulBonus = trumpsAndExcuse >= thresholds.triple ? 40
      : trumpsAndExcuse >= thresholds.double ? 30
        : trumpsAndExcuse >= thresholds.poignee ? 20 : 0;

    const unknown = [];
    for (let card = 0; card < DECK_SIZE; card += 1) {
      if (!own.includes(card)) {
        unknown.push(card);
      }
    }
    const worlds = options.worlds ?? ESTIMATE_WORLDS;
    const maxMs = options.maxMs ?? DEFAULT_MAX_MS;
    const started = Date.now();
    setSeed(callerSeed(options.seed));
    let stream = randomSeed();
    const x = createPosition(n);
    const deal = { n, seat, first: options.first ?? 0, handSize: own.length, calledCard };
    const sums = contracts.map(() => ({ success: 0, value: 0 }));
    let done = 0;

    while (done < worlds && (done < MIN_WORLDS || Date.now() - started < maxMs)) {
      setSeed(stream);
      shuffleInPlace(unknown);
      const playSeed = randomSeed();
      stream = randomSeed();
      // Petite and Garde are played the same way and differ only by the multiplier.
      for (const mode of ["take", "taker", "defense"]) {
        setSeed(playSeed + 1);
        const next = setUpTakerDeal(x, unknown, deal);
        const dog = unknown.slice(next);
        let cards = own;
        if (mode === "take") {
          const full = own.concat(dog);
          const discard = quickDiscard(full, size, calledCard);
          cards = full.filter((card) => !discard.includes(card));
          for (const card of discard) {
            x.pts += HALF_POINTS[card];
          }
        } else if (mode === "taker") {
          for (const card of dog) {
            scorePile(x, card);
          }
        }
        for (const card of cards) {
          addCard(x.hands, seat * SLOTS, card);
        }
        playOut(x);
        contracts.forEach((contract, index) => {
          if (contract.dogMode !== mode) {
            return;
          }
          sums[index].success += cardMargin(x) >= 0 ? 1 : 0;
          sums[index].value += dealScore(x, { multiplier: contract.multiplier, handfulBonus });
        });
      }
      done += 1;
    }

    return Object.fromEntries(
      contracts.map((contract, index) => [
        contract.id,
        { success: sums[index].success / done, value: sums[index].value / done },
      ])
    );
  }

  return {
    analyze,
    buildView,
    estimateContracts,
    planDiscard,
    discardPlans: (hand, size, excluded) =>
      discardPlans(hand.map(toIndex), size, excluded ? toIndex(excluded) : -1).map((plan) => plan.map(toId)),
    // Low level access, for tests and measurements.
    internals: {
      addCard, applyCard, buildView, createDealer, createPosition, dealWorld, legalMoves, policyCard, playOut,
      setSeed, setOpeningRestriction, utility, dealScore, cardMargin, slamSign, toIndex, toId,
      MOVES, SLOTS, TAKER_CAMP, DEFENSE_CAMP,
    },
  };
})();
