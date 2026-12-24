/**
 * Yoga Vidya Nordsee – Passwortgeschützte Anmeldungs-Übersicht
 */

const AREA_SHORT = {
  kitchen: "🥗 Parvati Küche",
  housekeeping: "🧹 Sattva Team",
  vishnu: "🌿 Vishnu Team",
  garden: "🌿 Vishnu Team",
  crafts: "🌿 Vishnu Team",
  yoga_teaching: "🧘 Yoga unterrichten",
  music_tech: "🎵 Musik & Satsang"
};

const AREA_FULL = {
  kitchen: "🥗 Parvati Küchenteam (Schnippeln, Buffet & Abwasch)",
  housekeeping: "🧹 Sattva Team (Zimmerpflege & putzen)",
  vishnu: "🌿 Vishnu Team (Garten, Reparaturen, Handwerk)",
  garden: "🌿 Vishnu Team (Garten, Reparaturen, Handwerk)",
  crafts: "🌿 Vishnu Team (Garten, Reparaturen, Handwerk)",
  yoga_teaching: "🧘 Yoga unterrichten",
  music_tech: "🎵 Musik, Kirtan & Satsang"
};

const ALL_AREA_KEYS = ["kitchen", "housekeeping", "vishnu", "yoga_teaching", "music_tech"];

const STATUS_OPTIONS = [
  { value: "neu", label: "Neu" },
  { value: "in_klaerung", label: "In Klärung" },
  { value: "bestaetigt", label: "Bestätigt" },
  { value: "abgesagt", label: "Abgesagt" },
  { value: "archiviert", label: "Archiviert" }
];

const state = {
  submissions: [],
  sourceFilter: "all",
  statusFilter: "all",
  areaFilter: "all",
  searchQuery: "",
  sortBy: "newest",
  activeDetailId: null,
  emailConfig: null,
  mailerMeta: null
};

// ============================================================================
// INIT
// ============================================================================

document.addEventListener("DOMContentLoaded", () => {
  bindEvents();
  checkSession();
});

function bindEvents() {
  document.getElementById("loginForm").addEventListener("submit", handleLogin);
  document.getElementById("btnLogout").addEventListener("click", handleLogout);
  document.getElementById("btnRefresh").addEventListener("click", () => loadSubmissions(true));
  document.getElementById("btnExportCsv").addEventListener("click", handleExportCsv);

  // Source filter tabs
  document.querySelectorAll(".tab-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.sourceFilter = btn.dataset.source;
      renderSubmissions();
    });
  });

  // Other filters
  document.getElementById("searchInput").addEventListener("input", (e) => {
    state.searchQuery = e.target.value.trim().toLowerCase();
    renderSubmissions();
  });
  document.getElementById("statusFilter").addEventListener("change", (e) => {
    state.statusFilter = e.target.value;
    renderSubmissions();
  });
  document.getElementById("areaFilter").addEventListener("change", (e) => {
    state.areaFilter = e.target.value;
    renderSubmissions();
  });
  document.getElementById("sortSelect").addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    renderSubmissions();
  });

  // Detail modal
  document.getElementById("btnCloseDetail").addEventListener("click", closeDetailModal);
  document.getElementById("detailModal").addEventListener("click", (e) => {
    if (e.target.id === "detailModal") closeDetailModal();
  });
  document.getElementById("btnSaveDetail").addEventListener("click", saveActiveDetail);
  document.getElementById("btnResendEmail").addEventListener("click", resendActiveEmail);
  document.getElementById("btnDeleteSubmission").addEventListener("click", deleteActiveSubmission);

  // Email config modal
  document.getElementById("btnOpenEmailConfig").addEventListener("click", openEmailConfigModal);
  document.getElementById("btnCloseEmailConfig").addEventListener("click", closeEmailConfigModal);
  document.getElementById("btnCancelEmailConfig").addEventListener("click", closeEmailConfigModal);
  document.getElementById("emailConfigModal").addEventListener("click", (e) => {
    if (e.target.id === "emailConfigModal") closeEmailConfigModal();
  });
  document.getElementById("btnAddRule").addEventListener("click", addEmptyRule);
  document.getElementById("btnSaveEmailConfig").addEventListener("click", saveEmailConfig);
  document.getElementById("chkApplicantConfirmation").addEventListener("change", (e) => {
    document.getElementById("confirmationSubjectWrap").style.display = e.target.checked ? "block" : "none";
  });

  // Escape key closes modals
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeDetailModal();
      closeEmailConfigModal();
    }
  });
}

// ============================================================================
// AUTH
// ============================================================================

async function checkSession() {
  try {
    const res = await fetch("/api/auth/session", { credentials: "same-origin" });
    const data = await res.json();
    if (data.authenticated) {
      showDashboard();
      await loadSubmissions();
    } else {
      showLogin(!data.passwordConfigured);
    }
  } catch {
    showLogin(false);
  }
}

function showLogin(showConfigWarning) {
  document.getElementById("loginView").style.display = "block";
  document.getElementById("dashboardView").style.display = "none";
  document.getElementById("headerActions").style.display = "none";
  document.getElementById("loginConfigWarning").style.display = showConfigWarning ? "block" : "none";
  setTimeout(() => document.getElementById("adminPasswordInput").focus(), 50);
}

function showDashboard() {
  document.getElementById("loginView").style.display = "none";
  document.getElementById("dashboardView").style.display = "block";
  document.getElementById("headerActions").style.display = "flex";
}

async function handleLogin(e) {
  e.preventDefault();
  const pwInput = document.getElementById("adminPasswordInput");
  const errorBox = document.getElementById("loginError");
  const btn = document.getElementById("btnLoginSubmit");

  errorBox.style.display = "none";
  btn.disabled = true;
  btn.textContent = "Prüfe Passwort...";

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ password: pwInput.value })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Anmeldung fehlgeschlagen.");
    }
    pwInput.value = "";
    showDashboard();
    await loadSubmissions();
  } catch (err) {
    errorBox.textContent = err.message;
    errorBox.style.display = "block";
    pwInput.focus();
    pwInput.select();
  } finally {
    btn.disabled = false;
    btn.textContent = "Anmelden";
  }
}

async function handleLogout() {
  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
  state.submissions = [];
  showLogin(false);
  showToast("Erfolgreich abgemeldet.");
}

// ============================================================================
// DATA LOADING & RENDERING
// ============================================================================

async function loadSubmissions(showRefreshToast = false) {
  const loading = document.getElementById("loadingState");
  loading.style.display = "block";

  try {
    const res = await fetch("/api/submissions", { credentials: "same-origin" });
    if (res.status === 401) {
      showLogin(false);
      return;
    }
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Fehler beim Laden.");
    }

    state.submissions = Array.isArray(data.submissions) ? data.submissions : [];
    const resendConfigured = Boolean(data.meta?.resendConfigured);
    document.getElementById("resendNotice").style.display = resendConfigured ? "none" : "block";

    updateKPIs();
    renderSubmissions();
    if (showRefreshToast) showToast("Liste aktualisiert.");
  } catch (err) {
    showToast(err.message || "Laden fehlgeschlagen.");
  } finally {
    loading.style.display = "none";
  }
}

function updateKPIs() {
  const all = state.submissions;
  document.getElementById("kpiTotal").textContent = all.length;
  document.getElementById("kpiNew").textContent = all.filter((s) => s.status === "neu").length;
  document.getElementById("kpiFirst").textContent = all.filter((s) => s.source === "erst-anmeldung").length;
  document.getElementById("kpiReturning").textContent = all.filter((s) => s.source === "wiederkehrer").length;
}

function getFilteredSubmissions() {
  let list = [...state.submissions];

  if (state.sourceFilter !== "all") {
    list = list.filter((s) => s.source === state.sourceFilter);
  }
  if (state.statusFilter !== "all") {
    list = list.filter((s) => s.status === state.statusFilter);
  }
  if (state.areaFilter !== "all") {
    list = list.filter((s) => Array.isArray(s.workAreas) && s.workAreas.includes(state.areaFilter));
  }
  if (state.searchQuery) {
    const q = state.searchQuery;
    list = list.filter((s) => {
      const haystack = [
        s.fullName,
        s.spiritualName,
        s.email,
        s.phone,
        s.qualifications,
        s.yogaTeacher,
        s.yogaExperience,
        s.motivation,
        s.healthAndDiet,
        s.notes,
        ...(s.workAreas || []).map((a) => AREA_FULL[a] || a)
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  if (state.sortBy === "arrival_asc") {
    list.sort((a, b) => (a.arrivalDate || "9999").localeCompare(b.arrivalDate || "9999"));
  } else if (state.sortBy === "name_asc") {
    list.sort((a, b) => (a.fullName || "").localeCompare(b.fullName || "", "de"));
  } else {
    list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  return list;
}

function renderSubmissions() {
  const items = getFilteredSubmissions();
  const tbody = document.getElementById("submissionsTbody");
  const mobileCards = document.getElementById("mobileCards");
  const tableContainer = document.getElementById("tableContainer");
  const emptyState = document.getElementById("emptyState");

  const label = items.length === 1 ? "1 Eintrag" : `${items.length} Einträge`;
  document.getElementById("resultCountText").textContent = label;

  if (items.length === 0) {
    tableContainer.style.display = "none";
    mobileCards.style.display = "none";
    emptyState.style.display = "block";
    tbody.innerHTML = "";
    mobileCards.innerHTML = "";
    return;
  }

  emptyState.style.display = "none";
  tableContainer.style.display = "block";

  tbody.innerHTML = items.map(renderTableRow).join("");
  mobileCards.innerHTML = items.map(renderMobileCard).join("");

  // Attach inline status handlers
  document.querySelectorAll(".inline-status-select").forEach((sel) => {
    sel.addEventListener("change", async (e) => {
      e.stopPropagation();
      const id = sel.dataset.id;
      const newStatus = sel.value;
      await updateStatusInline(id, newStatus);
    });
  });

  // Attach detail buttons
  document.querySelectorAll(".btn-open-detail").forEach((btn) => {
    btn.addEventListener("click", () => openDetailModal(btn.dataset.id));
  });
}

function renderSourceBadge(source) {
  if (source === "wiederkehrer") {
    return `<span class="badge badge-returning">🔁 Wiederkehrer</span>`;
  }
  return `<span class="badge badge-first">🌱 Erst-Anmeldung</span>`;
}

function renderEmailStatusBadge(sub) {
  const logs = Array.isArray(sub.emailLogs) ? sub.emailLogs : [];
  const staffLogs = logs.filter((l) => l.type !== "applicant_confirmation");
  const latest = staffLogs[staffLogs.length - 1];
  if (!latest) return `<span class="email-pill email-pending">–</span>`;
  if (latest.status === "sent") {
    return `<span class="email-pill email-sent" title="Gesendet an ${escapeHtml((latest.to || []).join(", "))}">✓ Gesendet</span>`;
  }
  if (latest.status === "failed") {
    return `<span class="email-pill email-failed" title="${escapeHtml(latest.error || "Fehler")}">✕ Fehler</span>`;
  }
  if (latest.status === "not_configured") {
    return `<span class="email-pill email-pending" title="Resend API-Key fehlt noch">⏸ Offen</span>`;
  }
  return `<span class="email-pill email-pending">Übersprungen</span>`;
}

function renderStatusSelect(sub) {
  const optionsHtml = STATUS_OPTIONS.map(
    (o) => `<option value="${o.value}" ${sub.status === o.value ? "selected" : ""}>${o.label}</option>`
  ).join("");
  return `<select class="status-select status-${escapeHtml(sub.status)} inline-status-select" data-id="${escapeHtml(sub.id)}" aria-label="Status ändern">${optionsHtml}</select>`;
}

function renderTableRow(sub) {
  const areaTags = (sub.workAreas || [])
    .map((a) => `<span class="area-tag">${escapeHtml(AREA_SHORT[a] || a)}</span>`)
    .join("");
  const modelBadge =
    sub.karmaModel === "6h"
      ? `<span class="badge badge-model-6h">100% · 6 Std.</span>`
      : `<span class="badge badge-model-3h">50% · 3 Std.</span>`;
  const durationLabel = sub.durationDays ? `${sub.durationDays} ${sub.durationDays === 1 ? "Tag" : "Tage"}` : "";

  return `
    <tr>
      <td>
        <div class="cell-primary">${escapeHtml(formatDateOnlyDE(sub.createdAt))}</div>
        <div class="cell-sub">${escapeHtml(formatTimeOnlyDE(sub.createdAt))} Uhr</div>
      </td>
      <td>${renderSourceBadge(sub.source)}</td>
      <td>
        <div class="cell-primary">
          ${escapeHtml(sub.fullName)}${sub.spiritualName ? ` <span style="color:var(--yv-saffron-deep);font-weight:500;">(${escapeHtml(sub.spiritualName)})</span>` : ""}
        </div>
        ${sub.email ? `<div class="cell-sub">${escapeHtml(sub.email)}</div>` : ""}
        ${sub.phone ? `<div class="cell-sub">${escapeHtml(sub.phone)}</div>` : ""}
      </td>
      <td>
        <div class="cell-primary">${escapeHtml(formatIsoDateDE(sub.arrivalDate))} – ${escapeHtml(formatIsoDateDE(sub.departureDate))}</div>
        ${durationLabel ? `<div class="cell-sub">${escapeHtml(durationLabel)}</div>` : ""}
      </td>
      <td>${modelBadge}</td>
      <td><div class="area-badges">${areaTags || "-"}</div></td>
      <td>${renderStatusSelect(sub)}</td>
      <td>${renderEmailStatusBadge(sub)}</td>
      <td class="col-actions">
        <button type="button" class="btn btn-outline btn-sm btn-open-detail" data-id="${escapeHtml(sub.id)}">
          Details
        </button>
      </td>
    </tr>
  `;
}

function renderMobileCard(sub) {
  const areaTags = (sub.workAreas || [])
    .map((a) => `<span class="area-tag">${escapeHtml(AREA_SHORT[a] || a)}</span>`)
    .join("");
  const durationLabel = sub.durationDays ? ` (${sub.durationDays} ${sub.durationDays === 1 ? "Tag" : "Tage"})` : "";
  const modelText = sub.karmaModel === "6h" ? "100% · 6 Std./Tag" : "50% · 3 Std./Tag";

  return `
    <div class="mobile-entry-card">
      <div class="mobile-card-top">
        <div>
          <div class="cell-primary">${escapeHtml(sub.fullName)}${sub.spiritualName ? ` (${escapeHtml(sub.spiritualName)})` : ""}</div>
          <div class="cell-sub">${escapeHtml(formatDateTimeDE(sub.createdAt))}</div>
        </div>
        ${renderSourceBadge(sub.source)}
      </div>
      <div class="mobile-card-meta">
        <div>🗓️ <strong>${escapeHtml(formatIsoDateDE(sub.arrivalDate))} – ${escapeHtml(formatIsoDateDE(sub.departureDate))}</strong>${escapeHtml(durationLabel)}</div>
        <div>✨ ${escapeHtml(modelText)} · ${renderEmailStatusBadge(sub)}</div>
        ${sub.email ? `<div>✉️ ${escapeHtml(sub.email)}</div>` : ""}
        ${sub.phone ? `<div>📞 ${escapeHtml(sub.phone)}</div>` : ""}
        <div class="area-badges" style="margin-top:0.25rem;">${areaTags}</div>
      </div>
      <div class="mobile-card-footer">
        ${renderStatusSelect(sub)}
        <button type="button" class="btn btn-outline btn-sm btn-open-detail" data-id="${escapeHtml(sub.id)}">
          Details ansehen
        </button>
      </div>
    </div>
  `;
}

async function updateStatusInline(id, status) {
  try {
    const res = await fetch(`/api/submissions/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ status })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "Status konnte nicht gespeichert werden.");

    const idx = state.submissions.findIndex((s) => s.id === id);
    if (idx !== -1) state.submissions[idx] = data.submission;
    updateKPIs();
    renderSubmissions();
    showToast("Status aktualisiert.");
  } catch (err) {
    showToast(err.message);
    renderSubmissions();
  }
}

// ============================================================================
// DETAIL MODAL
// ============================================================================

function openDetailModal(id) {
  const sub = state.submissions.find((s) => s.id === id);
  if (!sub) return;
  state.activeDetailId = id;

  document.getElementById("detailSourceBadge").innerHTML = renderSourceBadge(sub.source);
  document.getElementById("detailModalTitle").textContent = `${sub.fullName}${sub.spiritualName ? ` (${sub.spiritualName})` : ""}`;
  document.getElementById("detailSubtitle").textContent = `Eingegangen am ${formatDateTimeDE(sub.createdAt)} · ID: ${sub.id}`;

  const durationText = sub.durationDays ? ` (${sub.durationDays} ${sub.durationDays === 1 ? "Tag" : "Tage"})` : "";
  const modelText =
    sub.karmaModel === "6h"
      ? "6 Stunden täglich (100% Seva • Kost & Logis frei)"
      : "50% (3 Stunden täglich • Freiraum für Praxis & Seminare)";
  const areasList = (sub.workAreas || []).map((a) => AREA_FULL[a] || a).join("\n") || "-";

  const statusOptionsHtml = STATUS_OPTIONS.map(
    (o) => `<option value="${o.value}" ${sub.status === o.value ? "selected" : ""}>${o.label}</option>`
  ).join("");

  const logs = Array.isArray(sub.emailLogs) ? sub.emailLogs : [];
  const logsHtml =
    logs.length > 0
      ? logs
          .map((log) => {
            const typeLabel = log.type === "applicant_confirmation" ? "Eingangsbestätigung" : "Team-Benachrichtigung";
            const statusIcon =
              log.status === "sent" ? "✅ Gesendet" : log.status === "failed" ? "❌ Fehlgeschlagen" : "⏸ Nicht gesendet";
            return `
              <div class="email-log-item">
                <strong>${statusIcon}</strong> (${typeLabel}) · ${escapeHtml(formatDateTimeDE(log.sentAt))}<br>
                <span>Empfänger: ${escapeHtml((log.to || []).join(", ") || "-")}</span>
                ${log.error ? `<div style="color:var(--yv-danger);margin-top:2px;">Grund: ${escapeHtml(log.error)}</div>` : ""}
              </div>
            `;
          })
          .join("")
      : `<div class="cell-sub">Noch kein E-Mail-Eintrag vorhanden.</div>`;

  const body = document.getElementById("detailModalBody");
  body.innerHTML = `
    <div class="detail-grid">
      <div class="detail-item">
        <div class="detail-key">Geplanter Zeitraum</div>
        <div class="detail-val"><strong>${escapeHtml(formatIsoDateDE(sub.arrivalDate))} bis ${escapeHtml(formatIsoDateDE(sub.departureDate))}</strong>${escapeHtml(durationText)}</div>
      </div>
      <div class="detail-item">
        <div class="detail-key">Karma-Yoga-Modell</div>
        <div class="detail-val">${escapeHtml(modelText)}</div>
      </div>
      ${
        sub.email || sub.phone
          ? `
        <div class="detail-item">
          <div class="detail-key">E-Mail</div>
          <div class="detail-val">${sub.email ? `<a href="mailto:${escapeHtml(sub.email)}">${escapeHtml(sub.email)}</a>` : "-"}</div>
        </div>
        <div class="detail-item">
          <div class="detail-key">Telefon / WhatsApp</div>
          <div class="detail-val">${sub.phone ? `<a href="tel:${escapeHtml(sub.phone)}">${escapeHtml(sub.phone)}</a>` : "-"}</div>
        </div>
      `
          : ""
      }
      <div class="detail-item full">
        <div class="detail-key">Gewünschte Einsatzbereiche</div>
        <div class="detail-val">${escapeHtml(areasList)}</div>
      </div>
      ${
        sub.yogaTeacher
          ? `<div class="detail-item full"><div class="detail-key">Yogalehrer-Ausbildung &amp; Unterricht</div><div class="detail-val">${escapeHtml(sub.yogaTeacher)}</div></div>`
          : ""
      }
      ${
        sub.qualifications
          ? `<div class="detail-item full"><div class="detail-key">Qualifikationen, Beruf &amp; Hobbys</div><div class="detail-val">${escapeHtml(sub.qualifications)}</div></div>`
          : ""
      }
      ${
        sub.yogaExperience
          ? `<div class="detail-item full"><div class="detail-key">Yoga-Erfahrung</div><div class="detail-val">${escapeHtml(sub.yogaExperience)}</div></div>`
          : ""
      }
      ${
        sub.motivation
          ? `<div class="detail-item full"><div class="detail-key">Motivation</div><div class="detail-val">${escapeHtml(sub.motivation)}</div></div>`
          : ""
      }
      ${
        sub.healthAndDiet
          ? `<div class="detail-item full"><div class="detail-key">Ernährung, Allergien &amp; Gesundheit</div><div class="detail-val">${escapeHtml(sub.healthAndDiet)}</div></div>`
          : ""
      }
    </div>

    <div class="detail-admin-box">
      <div class="detail-grid" style="margin-bottom: 0.75rem;">
        <div>
          <label class="form-label" for="detailStatusSelect">Bearbeitungsstatus</label>
          <select id="detailStatusSelect" class="form-select">${statusOptionsHtml}</select>
        </div>
        <div>
          <label class="form-label">E-Mail-Protokoll</label>
          <div class="email-log-list">${logsHtml}</div>
        </div>
      </div>
      <div class="form-group" style="margin-bottom:0;">
        <label class="form-label" for="detailNotesInput">Interne Team-Notizen</label>
        <textarea id="detailNotesInput" class="form-textarea" placeholder="z. B. Zimmer reserviert, mit Parvati-Leitung abgestimmt...">${escapeHtml(sub.notes || "")}</textarea>
      </div>
    </div>
  `;

  document.getElementById("detailModal").style.display = "flex";
}

function closeDetailModal() {
  document.getElementById("detailModal").style.display = "none";
  state.activeDetailId = null;
}

async function saveActiveDetail() {
  if (!state.activeDetailId) return;
  const btn = document.getElementById("btnSaveDetail");
  const status = document.getElementById("detailStatusSelect").value;
  const notes = document.getElementById("detailNotesInput").value;

  btn.disabled = true;
  try {
    const res = await fetch(`/api/submissions/${encodeURIComponent(state.activeDetailId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ status, notes })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "Speichern fehlgeschlagen.");

    const idx = state.submissions.findIndex((s) => s.id === state.activeDetailId);
    if (idx !== -1) state.submissions[idx] = data.submission;
    updateKPIs();
    renderSubmissions();
    closeDetailModal();
    showToast("Änderungen gespeichert.");
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
  }
}

async function resendActiveEmail() {
  if (!state.activeDetailId) return;
  const btn = document.getElementById("btnResendEmail");
  btn.disabled = true;
  const original = btn.textContent;
  btn.textContent = "⏳ Sende...";

  try {
    const res = await fetch(`/api/submissions/${encodeURIComponent(state.activeDetailId)}/resend-email`, {
      method: "POST",
      credentials: "same-origin"
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "Versand fehlgeschlagen.");

    const idx = state.submissions.findIndex((s) => s.id === state.activeDetailId);
    if (idx !== -1 && data.submission) state.submissions[idx] = data.submission;
    renderSubmissions();
    openDetailModal(state.activeDetailId);
    showToast(data.emailSent ? "E-Mail erfolgreich erneut gesendet." : "E-Mail-Versand protokolliert (siehe Details).");
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
}

async function deleteActiveSubmission() {
  if (!state.activeDetailId) return;
  const sub = state.submissions.find((s) => s.id === state.activeDetailId);
  const name = sub ? sub.fullName : "diese Anmeldung";
  if (!confirm(`Möchtest du die Anmeldung von "${name}" wirklich dauerhaft löschen?`)) {
    return;
  }

  try {
    const res = await fetch(`/api/submissions/${encodeURIComponent(state.activeDetailId)}`, {
      method: "DELETE",
      credentials: "same-origin"
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "Löschen fehlgeschlagen.");

    state.submissions = state.submissions.filter((s) => s.id !== state.activeDetailId);
    updateKPIs();
    renderSubmissions();
    closeDetailModal();
    showToast("Anmeldung gelöscht.");
  } catch (err) {
    showToast(err.message);
  }
}

// ============================================================================
// CSV EXPORT
// ============================================================================

function handleExportCsv() {
  const params = new URLSearchParams();
  if (state.sourceFilter !== "all") params.set("source", state.sourceFilter);
  if (state.statusFilter !== "all") params.set("status", state.statusFilter);
  const qs = params.toString();
  window.location.href = `/api/submissions/export.csv${qs ? `?${qs}` : ""}`;
}

// ============================================================================
// EMAIL DISTRIBUTION CONFIG MODAL
// ============================================================================

async function openEmailConfigModal() {
  const feedback = document.getElementById("emailConfigFeedback");
  feedback.style.display = "none";

  try {
    const res = await fetch("/api/email-config", { credentials: "same-origin" });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "Konfiguration konnte nicht geladen werden.");

    state.emailConfig = JSON.parse(JSON.stringify(data.config));
    state.mailerMeta = data.mailer;

    const statusBox = document.getElementById("emailMailerStatusBox");
    if (data.mailer?.configured) {
      statusBox.innerHTML = `✅ <strong>Resend aktiv</strong> · Absender: <code>${escapeHtml(data.mailer.from)}</code>`;
      statusBox.style.background = "#E8F5E9";
      statusBox.style.borderColor = "#A9DFBF";
    } else {
      statusBox.innerHTML = `⚠️ <strong>Resend noch nicht aktiv:</strong> Bitte hinterlege <code>RESEND_API_KEY</code> und <code>EMAIL_FROM</code> in der Server-<code>.env</code>. Du kannst den Empfänger-Verteiler trotzdem schon vollständig einrichten.`;
      statusBox.style.background = "#FEF9E7";
      statusBox.style.borderColor = "#F9E79F";
    }

    const chkConfirm = document.getElementById("chkApplicantConfirmation");
    chkConfirm.checked = Boolean(state.emailConfig.sendApplicantConfirmation);
    document.getElementById("applicantConfirmationSubject").value =
      state.emailConfig.applicantConfirmationSubject ||
      "Eingangsbestätigung deiner Karma-Yoga-Anmeldung – Yoga Vidya Nordsee";
    document.getElementById("confirmationSubjectWrap").style.display = chkConfirm.checked ? "block" : "none";

    renderEmailRules();
    document.getElementById("emailConfigModal").style.display = "flex";
  } catch (err) {
    showToast(err.message);
  }
}

function closeEmailConfigModal() {
  document.getElementById("emailConfigModal").style.display = "none";
}

function renderEmailRules() {
  const container = document.getElementById("emailRulesList");
  const rules = state.emailConfig?.rules || [];

  if (rules.length === 0) {
    container.innerHTML = `<div class="cell-sub">Noch keine Empfänger angelegt. Klicke auf „+ Weitere E-Mail hinzufügen“.</div>`;
    return;
  }

  container.innerHTML = rules
    .map((rule, idx) => {
      const hasFirst = !rule.sources?.length || rule.sources.includes("erst-anmeldung");
      const hasReturning = !rule.sources?.length || rule.sources.includes("wiederkehrer");
      const selectedAreas = Array.isArray(rule.workAreas) ? rule.workAreas : [];

      const areaChecks = ALL_AREA_KEYS.map(
        (key) => `
          <label class="checkbox-inline">
            <input type="checkbox" class="rule-area-cb" data-idx="${idx}" value="${key}" ${selectedAreas.includes(key) ? "checked" : ""}>
            <span>${escapeHtml(AREA_SHORT[key])}</span>
          </label>
        `
      ).join("");

      return `
        <div class="rule-card" data-rule-idx="${idx}">
          <div class="rule-row-top">
            <div>
              <label class="form-label">E-Mail-Adresse</label>
              <input type="email" class="form-input rule-email-input" data-idx="${idx}" value="${escapeHtml(rule.email || "")}" placeholder="name@nordsee.yoga-vidya.de" required>
            </div>
            <div>
              <label class="form-label">Bezeichnung (intern)</label>
              <input type="text" class="form-input rule-label-input" data-idx="${idx}" value="${escapeHtml(rule.label || "")}" placeholder="z. B. Seminarplanung / Küche">
            </div>
            <div style="display:flex;align-items:center;gap:0.6rem;padding-bottom:0.35rem;">
              <label class="checkbox-inline">
                <input type="checkbox" class="rule-enabled-cb" data-idx="${idx}" ${rule.enabled !== false ? "checked" : ""}>
                <span>Aktiv</span>
              </label>
              <button type="button" class="btn btn-danger-outline btn-sm btn-remove-rule" data-idx="${idx}" title="Empfänger entfernen">✕</button>
            </div>
          </div>

          <div class="rule-filters">
            <div class="rule-filter-group">
              <span class="rule-filter-title">Formular:</span>
              <label class="checkbox-inline">
                <input type="checkbox" class="rule-source-cb" data-idx="${idx}" value="erst-anmeldung" ${hasFirst ? "checked" : ""}>
                <span>Erst-Anmeldung</span>
              </label>
              <label class="checkbox-inline">
                <input type="checkbox" class="rule-source-cb" data-idx="${idx}" value="wiederkehrer" ${hasReturning ? "checked" : ""}>
                <span>Wiederkehrer</span>
              </label>
            </div>
            <div class="rule-filter-group">
              <span class="rule-filter-title">Bereiche (leer = alle):</span>
              ${areaChecks}
            </div>
          </div>
        </div>
      `;
    })
    .join("");

  // Bind rule removal
  container.querySelectorAll(".btn-remove-rule").forEach((btn) => {
    btn.addEventListener("click", () => {
      syncRulesFromDom();
      const idx = Number(btn.dataset.idx);
      state.emailConfig.rules.splice(idx, 1);
      renderEmailRules();
    });
  });
}

function syncRulesFromDom() {
  if (!state.emailConfig) return;
  const cards = document.querySelectorAll("#emailRulesList .rule-card");
  const updated = [];
  cards.forEach((card, i) => {
    const existing = state.emailConfig.rules[i] || {};
    const email = card.querySelector(".rule-email-input").value.trim();
    const label = card.querySelector(".rule-label-input").value.trim();
    const enabled = card.querySelector(".rule-enabled-cb").checked;
    const sources = Array.from(card.querySelectorAll(".rule-source-cb:checked")).map((cb) => cb.value);
    const workAreas = Array.from(card.querySelectorAll(".rule-area-cb:checked")).map((cb) => cb.value);

    updated.push({
      id: existing.id || `rule_${Date.now()}_${i}`,
      email,
      label,
      enabled,
      sources,
      workAreas
    });
  });
  state.emailConfig.rules = updated;
}

function addEmptyRule() {
  syncRulesFromDom();
  state.emailConfig.rules.push({
    id: `rule_${Date.now()}`,
    email: "",
    label: "",
    enabled: true,
    sources: ["erst-anmeldung", "wiederkehrer"],
    workAreas: []
  });
  renderEmailRules();
  const inputs = document.querySelectorAll(".rule-email-input");
  if (inputs.length) inputs[inputs.length - 1].focus();
}

async function saveEmailConfig() {
  syncRulesFromDom();
  const feedback = document.getElementById("emailConfigFeedback");
  feedback.style.display = "none";

  const payload = {
    rules: state.emailConfig.rules,
    sendApplicantConfirmation: document.getElementById("chkApplicantConfirmation").checked,
    applicantConfirmationSubject: document.getElementById("applicantConfirmationSubject").value.trim()
  };

  const btn = document.getElementById("btnSaveEmailConfig");
  btn.disabled = true;

  try {
    const res = await fetch("/api/email-config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Konfiguration konnte nicht gespeichert werden.");
    }

    state.emailConfig = data.config;
    closeEmailConfigModal();
    showToast("E-Mail-Verteiler gespeichert.");
  } catch (err) {
    feedback.className = "alert alert-error";
    feedback.textContent = err.message;
    feedback.style.display = "block";
  } finally {
    btn.disabled = false;
  }
}

// ============================================================================
// HELPERS
// ============================================================================

let toastTimer = null;
function showToast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.style.display = "none";
  }, 3200);
}

function escapeHtml(val) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatIsoDateDE(dateStr) {
  if (!dateStr) return "-";
  const parts = String(dateStr).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function formatDateTimeDE(isoStr) {
  if (!isoStr) return "-";
  try {
    return new Date(isoStr).toLocaleString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return isoStr;
  }
}

function formatDateOnlyDE(isoStr) {
  if (!isoStr) return "-";
  try {
    return new Date(isoStr).toLocaleDateString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  } catch {
    return isoStr;
  }
}

function formatTimeOnlyDE(isoStr) {
  if (!isoStr) return "";
  try {
    return new Date(isoStr).toLocaleTimeString("de-DE", {
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return "";
  }
}
