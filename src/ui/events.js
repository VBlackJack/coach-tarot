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

function handleAppClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target) {
    return;
  }

  const action = target.dataset.action;
  if (action !== "scroll-hand" && target.closest?.(".hand-panel")) {
    rememberHandScrollFrom(target);
  }

  const handler = APP_ACTIONS.get(action);
  if (handler) {
    handler(target, event);
  }
}

function handleAppChange(event) {
  const target = event.target.closest("[data-action]");
  if (!target) {
    return;
  }

  if (target.dataset.action === "set-player-count") {
    setPlayerCount(Number(target.value));
  } else if (target.dataset.action === "set-opponent-speed") {
    setOpponentSpeed(target.value);
  } else if (target.dataset.action === "set-opponent-level") {
    setOpponentLevel(target.value);
  } else if (target.dataset.action === "set-coach-mode") {
    setCoachMode(target.value);
  } else if (target.dataset.action === "set-card-size") {
    setCardSize(target.value);
  }
}

function handleAppKeydown(event) {
  const cardButton = event.target.closest?.(".card-button");
  if (!cardButton || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
    return;
  }

  const hand = cardButton.closest(".hand");
  if (!hand) {
    return;
  }

  const cards = Array.from(hand.querySelectorAll(".card-button:not(:disabled)"));
  const currentIndex = cards.indexOf(cardButton);
  if (currentIndex === -1) {
    return;
  }

  let nextIndex = currentIndex;
  if (event.key === "ArrowLeft") {
    nextIndex = Math.max(0, currentIndex - 1);
  } else if (event.key === "ArrowRight") {
    nextIndex = Math.min(cards.length - 1, currentIndex + 1);
  } else if (event.key === "Home") {
    nextIndex = 0;
  } else if (event.key === "End") {
    nextIndex = cards.length - 1;
  }

  if (nextIndex !== currentIndex) {
    event.preventDefault();
    cards[nextIndex].focus();
    cards[nextIndex].scrollIntoView({ block: "nearest", inline: "nearest" });
  }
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

const HAND_WHEEL_HANDLED = "__coachTarotHandWheelHandled";

function wheelDeltaPixels(event, hand) {
  const dominantDelta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  let pixels = dominantDelta;
  if (event.deltaMode === 1) {
    pixels *= 36;
  } else if (event.deltaMode === 2) {
    pixels *= hand.clientWidth;
  }

  const maxStep = Math.max(80, Math.min(260, hand.clientWidth * 0.38));
  return Math.max(-maxStep, Math.min(maxStep, pixels));
}

function temporarilyDisableHandSnap(hand, restoreDelay = 180) {
  if (!hand) {
    return;
  }

  if (hand.dataset.snapRestoreValue === undefined) {
    hand.dataset.snapRestoreValue = hand.style.scrollSnapType || "";
  }
  hand.style.scrollSnapType = "none";

  if (hand._snapRestoreTimer) {
    window.clearTimeout(hand._snapRestoreTimer);
  }
  hand._snapRestoreTimer = window.setTimeout(() => {
    hand.style.scrollSnapType = hand.dataset.snapRestoreValue || "";
    delete hand.dataset.snapRestoreValue;
    hand._snapRestoreTimer = null;
  }, restoreDelay);
}

function scrollHandBy(hand, delta, options = {}) {
  if (!hand || hand.scrollWidth <= hand.clientWidth) {
    return false;
  }

  const smooth = typeof options === "boolean" ? options : Boolean(options.smooth);
  const snapRestoreDelay =
    typeof options === "object" && Number.isFinite(options.snapRestoreDelay)
      ? Math.max(180, options.snapRestoreDelay)
      : 180;
  const maxScroll = hand.scrollWidth - hand.clientWidth;
  const nextScroll = Math.max(0, Math.min(maxScroll, hand.scrollLeft + delta));
  if (nextScroll === hand.scrollLeft) {
    return false;
  }

  temporarilyDisableHandSnap(hand, snapRestoreDelay);
  if (smooth && typeof hand.scrollTo === "function") {
    hand.scrollTo({ left: nextScroll, behavior: "auto" });
  } else {
    hand.scrollLeft = nextScroll;
  }
  return true;
}

function scrollHandFromControl(control, direction) {
  const panel = control.closest?.(".hand-panel");
  const hand = panel?.querySelector(".grouped-hand") || document.querySelector(".grouped-hand");
  if (!hand) {
    return;
  }

  scrollHandBy(hand, direction * Math.max(220, hand.clientWidth * 0.72), {
    smooth: true,
    snapRestoreDelay: 320,
  });
}

function handleWheelForHand(event, hand) {
  if (event?.[HAND_WHEEL_HANDLED] || !hand || hand.scrollWidth <= hand.clientWidth) {
    return false;
  }

  const delta = wheelDeltaPixels(event, hand);
  if (!delta) {
    return false;
  }

  const moved = scrollHandBy(hand, delta, { snapRestoreDelay: 700 });
  if (moved && typeof event.preventDefault === "function") {
    event[HAND_WHEEL_HANDLED] = true;
    event.preventDefault();
    event.stopPropagation();
  }
  return moved;
}

function handleHandWheel(event) {
  handleWheelForHand(event, event.currentTarget);
}

function handFromWheelTarget(target) {
  const closest = target.closest?.(".grouped-hand");
  if (closest) {
    return closest;
  }

  return target.closest?.(".hand-panel")?.querySelector(".grouped-hand") || null;
}

function handleHandPanelWheel(event) {
  const hand = event.currentTarget?.querySelector?.(".grouped-hand");
  handleWheelForHand(event, hand);
}

function handleDocumentHandWheel(event) {
  const hand = handFromWheelTarget(event.target);
  handleWheelForHand(event, hand);
}

let pendingHandScroll = null;
let handWheelDelegationBound = false;

function rememberHandScrollFrom(target) {
  const hand = handFromWheelTarget(target);
  if (!hand) {
    return;
  }

  const maxScroll = Math.max(0, hand.scrollWidth - hand.clientWidth);
  pendingHandScroll = {
    left: hand.scrollLeft,
    ratio: maxScroll > 0 ? hand.scrollLeft / maxScroll : 0,
  };
}

function restorePendingHandScroll(root) {
  if (!pendingHandScroll || !root || typeof root.querySelector !== "function") {
    pendingHandScroll = null;
    return;
  }

  const snapshot = pendingHandScroll;
  pendingHandScroll = null;
  const hand = root.querySelector(".grouped-hand");
  if (!hand) {
    return;
  }

  const restore = () => {
    const maxScroll = Math.max(0, hand.scrollWidth - hand.clientWidth);
    const left = Math.max(snapshot.left, Math.round(maxScroll * snapshot.ratio));
    hand.scrollLeft = Math.max(0, Math.min(maxScroll, left));
  };

  temporarilyDisableHandSnap(hand);
  restore();
  if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(restore);
  }
}

function bindHandWheelScroll(root) {
  if (!root || typeof root.querySelectorAll !== "function") {
    return;
  }
  root.querySelectorAll(".grouped-hand").forEach((hand) => {
    hand.addEventListener("wheel", handleHandWheel, { passive: false });
  });
  root.querySelectorAll(".hand-panel").forEach((panel) => {
    panel.addEventListener("wheel", handleHandPanelWheel, { passive: false });
  });
  if (
    !handWheelDelegationBound &&
    typeof document !== "undefined" &&
    typeof document.addEventListener === "function"
  ) {
    document.addEventListener("wheel", handleDocumentHandWheel, { passive: false, capture: true });
    handWheelDelegationBound = true;
  }
}
