const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, "..", "data");

const SUBMISSIONS_FILE = path.join(DATA_DIR, "submissions.json");
const EMAIL_CONFIG_FILE = path.join(DATA_DIR, "email-config.json");

const DEFAULT_RECIPIENT = "seminarplanung@nordsee.yoga-vidya.de";

// Simple per-file async write queue to prevent concurrent read-modify-write races
const queues = new Map();

function enqueue(key, task) {
  const prev = queues.get(key) || Promise.resolve();
  const next = prev.then(task, task);
  queues.set(key, next.catch(() => {}));
  return next;
}

function ensureDataDirSync() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o750 });
  }
}

async function atomicWriteJson(filePath, data) {
  ensureDataDirSync();
  const tmpFile = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(6).toString("hex")}`;
  const serialized = JSON.stringify(data, null, 2) + "\n";
  await fsp.writeFile(tmpFile, serialized, { encoding: "utf8", mode: 0o640 });
  await fsp.rename(tmpFile, filePath);
}

async function readJsonSafe(filePath, fallbackValue) {
  try {
    const raw = await fsp.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return fallbackValue;
    }
    throw err;
  }
}

function buildDefaultEmailConfig() {
  const envRecipients = (process.env.DEFAULT_EMAIL_RECIPIENTS || DEFAULT_RECIPIENT)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const uniqueEmails = Array.from(new Set(envRecipients.length ? envRecipients : [DEFAULT_RECIPIENT]));

  return {
    rules: uniqueEmails.map((email, idx) => ({
      id: `rule_default_${idx + 1}`,
      email,
      label: idx === 0 ? "Seminarplanung (Hauptempfänger)" : `Standard-Empfänger ${idx + 1}`,
      enabled: true,
      sources: ["erst-anmeldung", "wiederkehrer"],
      workAreas: [] // leer = alle Einsatzbereiche
    })),
    sendApplicantConfirmation: false,
    applicantConfirmationSubject: "Eingangsbestätigung deiner Karma-Yoga-Anmeldung – Yoga Vidya Nordsee",
    updatedAt: new Date().toISOString()
  };
}

// --- Submissions ---

async function listSubmissions() {
  const items = await readJsonSafe(SUBMISSIONS_FILE, []);
  if (!Array.isArray(items)) return [];
  return items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function getSubmission(id) {
  const items = await listSubmissions();
  return items.find((item) => item.id === id) || null;
}

async function createSubmission(record) {
  return enqueue("submissions", async () => {
    const items = await readJsonSafe(SUBMISSIONS_FILE, []);
    const list = Array.isArray(items) ? items : [];
    const now = new Date().toISOString();
    const id = `ky_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;

    const entry = {
      id,
      createdAt: now,
      updatedAt: now,
      status: "neu",
      notes: "",
      emailLogs: [],
      ...record
    };

    list.unshift(entry);
    await atomicWriteJson(SUBMISSIONS_FILE, list);
    return entry;
  });
}

async function updateSubmission(id, updater) {
  return enqueue("submissions", async () => {
    const items = await readJsonSafe(SUBMISSIONS_FILE, []);
    const list = Array.isArray(items) ? items : [];
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return null;

    const current = list[idx];
    const patch = typeof updater === "function" ? updater(current) : updater;
    const updated = {
      ...current,
      ...patch,
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString()
    };

    list[idx] = updated;
    await atomicWriteJson(SUBMISSIONS_FILE, list);
    return updated;
  });
}

async function appendEmailLogs(id, newLogs) {
  if (!Array.isArray(newLogs) || newLogs.length === 0) return getSubmission(id);
  return updateSubmission(id, (current) => ({
    emailLogs: [...(Array.isArray(current.emailLogs) ? current.emailLogs : []), ...newLogs]
  }));
}

async function deleteSubmission(id) {
  return enqueue("submissions", async () => {
    const items = await readJsonSafe(SUBMISSIONS_FILE, []);
    const list = Array.isArray(items) ? items : [];
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return false;

    list.splice(idx, 1);
    await atomicWriteJson(SUBMISSIONS_FILE, list);
    return true;
  });
}

// --- Email Configuration ---

async function getEmailConfig() {
  const existing = await readJsonSafe(EMAIL_CONFIG_FILE, null);
  if (existing && Array.isArray(existing.rules)) {
    return existing;
  }
  return enqueue("email-config", async () => {
    const recheck = await readJsonSafe(EMAIL_CONFIG_FILE, null);
    if (recheck && Array.isArray(recheck.rules)) return recheck;
    const initial = buildDefaultEmailConfig();
    await atomicWriteJson(EMAIL_CONFIG_FILE, initial);
    return initial;
  });
}

async function saveEmailConfig(nextConfig) {
  return enqueue("email-config", async () => {
    const configToSave = {
      rules: nextConfig.rules,
      sendApplicantConfirmation: Boolean(nextConfig.sendApplicantConfirmation),
      applicantConfirmationSubject:
        String(nextConfig.applicantConfirmationSubject || "").trim() ||
        "Eingangsbestätigung deiner Karma-Yoga-Anmeldung – Yoga Vidya Nordsee",
      updatedAt: new Date().toISOString()
    };
    await atomicWriteJson(EMAIL_CONFIG_FILE, configToSave);
    return configToSave;
  });
}

module.exports = {
  DATA_DIR,
  ensureDataDirSync,
  listSubmissions,
  getSubmission,
  createSubmission,
  updateSubmission,
  appendEmailLogs,
  deleteSubmission,
  getEmailConfig,
  saveEmailConfig
};
