const AREA_LABELS = {
  kitchen: "🥗 Parvati Küchenteam (Schnippeln, Buffet & Abwasch)",
  housekeeping: "🧹 Sattva Team (Zimmerpflege & putzen)",
  vishnu: "🌿 Vishnu Team (Garten, Reparaturen, Handwerk)",
  garden: "🌿 Vishnu Team (Garten, Reparaturen, Handwerk)",
  crafts: "🌿 Vishnu Team (Garten, Reparaturen, Handwerk)",
  yoga_teaching: "🧘 Yoga unterrichten",
  music_tech: "🎵 Musik, Kirtan & Satsang"
};

const AREA_SHORT_LABELS = {
  kitchen: "🥗 Parvati Küche",
  housekeeping: "🧹 Sattva Team",
  vishnu: "🌿 Vishnu Team",
  garden: "🌿 Vishnu Team",
  crafts: "🌿 Vishnu Team",
  yoga_teaching: "🧘 Yoga unterrichten",
  music_tech: "🎵 Musik & Satsang"
};

const VALID_AREAS = ["kitchen", "housekeeping", "vishnu", "yoga_teaching", "music_tech"];

const SOURCE_LABELS = {
  "erst-anmeldung": "Erst-Anmeldung",
  "wiederkehrer": "Wiederkehrer"
};

const VALID_SOURCES = Object.keys(SOURCE_LABELS);

const STATUS_LABELS = {
  neu: "Neu",
  in_klaerung: "In Klärung",
  bestaetigt: "Bestätigt",
  abgesagt: "Abgesagt",
  archiviert: "Archiviert"
};

const VALID_STATUSES = Object.keys(STATUS_LABELS);

const MODEL_LABELS = {
  "6h": "6 Stunden täglich (100% Seva • Kost & Logis frei)",
  "3h": "50% (3 Stunden täglich • Freiraum für Praxis & Seminare)"
};

const MODEL_SHORT_LABELS = {
  "6h": "100% · 6 Std./Tag",
  "3h": "50% · 3 Std./Tag"
};

function parseLocalDate(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return null;
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function getDurationDays(arrivalStr, departureStr) {
  const arr = parseLocalDate(arrivalStr);
  const dep = parseLocalDate(departureStr);
  if (!arr || !dep) return null;
  return Math.round((dep - arr) / (1000 * 60 * 60 * 24));
}

function formatDateDE(dateStr) {
  if (!dateStr) return "-";
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr;
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatDateTimeDE(isoStr) {
  if (!isoStr) return "-";
  try {
    return new Date(isoStr).toLocaleString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Berlin"
    });
  } catch {
    return isoStr;
  }
}

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

module.exports = {
  AREA_LABELS,
  AREA_SHORT_LABELS,
  VALID_AREAS,
  SOURCE_LABELS,
  VALID_SOURCES,
  STATUS_LABELS,
  VALID_STATUSES,
  MODEL_LABELS,
  MODEL_SHORT_LABELS,
  parseLocalDate,
  getDurationDays,
  formatDateDE,
  formatDateTimeDE,
  escapeHtml
};
