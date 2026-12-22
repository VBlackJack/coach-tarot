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

// Strategy lessons: each one opens a situation where the user plays on the same side.
const STRATEGY_LESSONS = [
  { id: "readHand", camp: "taker", scenario: 4 },
  { id: "cut", camp: "taker", scenario: 1 },
  { id: "bouts", camp: "taker", scenario: 2 },
  { id: "discard", camp: "taker", scenario: 3 },
  { id: "control", camp: "taker", scenario: 4 },
  { id: "emptySuit", camp: "taker", scenario: 0 },
  { id: "load", camp: "defense", scenario: 5 },
  { id: "keepKing", camp: "defense", scenario: 6 },
  { id: "longSuit", camp: "defense", scenario: 7 },
  { id: "petit", camp: "defense", scenario: 8 },
  { id: "countTrumps", camp: "defense", scenario: 8 },
].map((lesson) => ({
  ...lesson,
  title: t(`content.lesson.${lesson.id}.title`),
  text: t(`content.lesson.${lesson.id}.text`),
}));
