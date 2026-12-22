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

function renderNavIcon(icon) {
  const icons = {
    home: `<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/>`,
    book: `<path d="M4 5.5A3.5 3.5 0 0 1 7.5 2H20v17H7.5A3.5 3.5 0 0 0 4 22V5.5Z"/><path d="M4 5.5A3.5 3.5 0 0 1 7.5 9H20"/>`,
    cards: `<path d="m8 3 9 2.5-4 15L4 18 8 3Z"/><path d="M13 5.5 16 4l6 12-7 3"/>`,
    computer: `<path d="M12 8V4"/><path d="M7 8h10a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-5a4 4 0 0 1 4-4Z"/><path d="M8.5 14h.01"/><path d="M15.5 14h.01"/><path d="M9 18h6"/>`,
    target: `<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="M2 12h3"/><path d="M19 12h3"/>`,
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${icons[icon] || icons.home}</svg>`;
}

function renderAppSidebar() {
  const collapsed = state.settings.navCollapsed;
  const toggle = t(collapsed ? "table.nav.expand" : "table.nav.collapse");
  return `
    <aside class="app-sidebar" aria-label="${escapeHtml(t("table.nav.label"))}">
      <div class="sidebar-top">
        <button type="button" class="icon-button sidebar-toggle" data-action="toggle-nav" aria-label="${escapeHtml(toggle)}" aria-expanded="${collapsed ? "false" : "true"}">
          ${collapsed ? "&gt;" : "&lt;"}
        </button>
      </div>
      <div class="brand sidebar-brand">
        <div class="brand-mark" aria-hidden="true"><img src="./icon.svg" alt="" /></div>
        <div class="sidebar-label">
          <strong>${escapeHtml(t("table.app.name"))}</strong>
          <span>${escapeHtml(t("table.app.tagline"))}</span>
        </div>
      </div>
      <nav class="mode-tabs sidebar-nav" aria-label="${escapeHtml(t("table.nav.modes"))}">
        ${MODES.map(
          (mode) => `
            <button type="button" class="mode-tab ${state.mode === mode.id ? "active" : ""}" data-action="set-mode" data-mode="${escapeHtml(mode.id)}" aria-label="${escapeHtml(mode.label)}" title="${escapeHtml(mode.label)}" ${state.mode === mode.id ? 'aria-current="page"' : ""}>
              <span class="nav-icon" aria-hidden="true">${renderNavIcon(mode.icon)}</span>
              <span class="sidebar-label">${escapeHtml(mode.label)}</span>
            </button>
          `
        ).join("")}
      </nav>
    </aside>
  `;
}

registerActions({
  "set-mode": (element) => setMode(element.dataset.mode),
  "toggle-nav": () => toggleNavigation(),
});
