require("dotenv").config();

const path = require("path");
const crypto = require("crypto");
const express = require("express");

const {
  AREA_LABELS,
  MODEL_LABELS,
  SOURCE_LABELS,
  STATUS_LABELS,
  VALID_AREAS,
  VALID_SOURCES,
  VALID_STATUSES,
  getDurationDays,
  formatDateDE,
  formatDateTimeDE
} = require("./constants");

const {
  ensureDataDirSync,
  listSubmissions,
  getSubmission,
  createSubmission,
  updateSubmission,
  appendEmailLogs,
  deleteSubmission,
  getEmailConfig,
  saveEmailConfig
} = require("./storage");

const {
  isAdminPasswordConfigured,
  verifyPassword,
  checkLoginRateLimit,
  recordFailedLogin,
  clearLoginAttempts,
  setSessionCookie,
  clearSessionCookie,
  isAuthenticated,
  requireAdmin
} = require("./auth");

const { getMailerSettings, sendSubmissionNotifications } = require("./mailer");

const ROOT_DIR = path.join(__dirname, "..");
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");

// Basic security headers
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use(express.json({ limit: "256kb" }));

// Lightweight IP rate limiter for public form submissions
const submitRateMap = new Map();
function checkSubmitRateLimit(req) {
  const fwd = req.headers["x-forwarded-for"];
  const ip = typeof fwd === "string" && fwd.trim() ? fwd.split(",")[0].trim() : req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxRequests = 25;
  const entry = submitRateMap.get(ip);

  if (!entry || now > entry.resetAt) {
    submitRateMap.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

function cleanText(val, maxLen = 4000) {
  if (val === null || val === undefined) return "";
  return String(val).trim().slice(0, maxLen);
}

function isValidIsoDate(str) {
  return /^\d{4}-\d{2}-\d{2}$/.test(str);
}

function isValidEmail(str) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str);
}

// ============================================================================
// API ROUTES
// ============================================================================

app.get("/api/health", (req, res) => {
  const mailer = getMailerSettings();
  res.json({
    ok: true,
    resendConfigured: mailer.configured,
    adminPasswordConfigured: isAdminPasswordConfigured()
  });
});

// --- Auth ---

app.get("/api/auth/session", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    authenticated: isAuthenticated(req),
    passwordConfigured: isAdminPasswordConfigured()
  });
});

app.post("/api/auth/login", (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  if (!isAdminPasswordConfigured()) {
    return res.status(503).json({
      ok: false,
      error: "ADMIN_PASSWORD ist auf dem Server noch nicht in der .env-Datei gesetzt."
    });
  }

  const rate = checkLoginRateLimit(req);
  if (!rate.allowed) {
    return res.status(429).json({
      ok: false,
      error: `Zu viele Fehlversuche. Bitte warte ${Math.ceil(rate.retryAfterSec / 60)} Minuten.`
    });
  }

  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!verifyPassword(password)) {
    recordFailedLogin(req);
    return res.status(401).json({
      ok: false,
      error: "Das eingegebene Passwort ist nicht korrekt."
    });
  }

  clearLoginAttempts(req);
  setSessionCookie(req, res);
  return res.json({ ok: true, authenticated: true });
});

app.post("/api/auth/logout", (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// --- Public Submission Endpoint (both forms) ---

app.post("/api/submissions", async (req, res) => {
  try {
    if (!checkSubmitRateLimit(req)) {
      return res.status(429).json({
        ok: false,
        error: "Zu viele Anfragen in kurzer Zeit. Bitte versuche es in ein paar Minuten erneut."
      });
    }

    const body = req.body || {};
    const source = VALID_SOURCES.includes(body.source) ? body.source : "erst-anmeldung";
    const fullName = cleanText(body.fullName, 200);
    const spiritualName = cleanText(body.spiritualName, 200);
    const email = cleanText(body.email, 250);
    const phone = cleanText(body.phone, 100);
    const arrivalDate = cleanText(body.arrivalDate, 20);
    const departureDate = cleanText(body.departureDate, 20);
    const karmaModel = body.karmaModel === "3h" ? "3h" : "6h";
    const yogaTeacher = cleanText(body.yogaTeacher, 2000);
    const qualifications = cleanText(body.qualifications, 2000);
    const yogaExperience = cleanText(body.yogaExperience, 2000);
    const motivation = cleanText(body.motivation, 3000);
    const healthAndDiet = cleanText(body.healthAndDiet, 1000);

    const rawAreas = Array.isArray(body.workAreas) ? body.workAreas : [];
    const workAreas = Array.from(
      new Set(
        rawAreas
          .map((a) => cleanText(a, 50))
          .filter((a) => VALID_AREAS.includes(a) || a === "garden" || a === "crafts")
      )
    );

    // Validation
    if (!fullName) {
      return res.status(400).json({ ok: false, error: "Bitte gib deinen Vor- und Nachnamen an." });
    }
    if (!isValidIsoDate(arrivalDate) || !isValidIsoDate(departureDate)) {
      return res.status(400).json({ ok: false, error: "Bitte gib gültige Anreise- und Abreisedaten an." });
    }
    const durationDays = getDurationDays(arrivalDate, departureDate);
    if (durationDays === null || durationDays <= 0) {
      return res.status(400).json({ ok: false, error: "Das Abreisedatum muss nach dem Anreisedatum liegen." });
    }
    if (workAreas.length === 0) {
      return res.status(400).json({ ok: false, error: "Bitte wähle mindestens einen Einsatzbereich aus." });
    }

    if (source === "erst-anmeldung") {
      if (!email || !isValidEmail(email)) {
        return res.status(400).json({ ok: false, error: "Bitte gib eine gültige E-Mail-Adresse an." });
      }
      if (!phone) {
        return res.status(400).json({ ok: false, error: "Bitte gib eine Telefon- oder WhatsApp-Nummer an." });
      }
      if (!yogaTeacher) {
        return res.status(400).json({ ok: false, error: "Bitte beantworte die Frage zur Yogalehrer-Ausbildung." });
      }
      if (!yogaExperience) {
        return res.status(400).json({ ok: false, error: "Bitte beschreibe kurz deine Yoga-Erfahrung." });
      }
      if (!motivation) {
        return res.status(400).json({ ok: false, error: "Bitte teile uns deine Motivation mit." });
      }
    } else if (email && !isValidEmail(email)) {
      return res.status(400).json({ ok: false, error: "Die angegebene E-Mail-Adresse ist ungültig." });
    }

    // 1. Persist submission atomically
    const saved = await createSubmission({
      source,
      fullName,
      spiritualName,
      email,
      phone,
      arrivalDate,
      departureDate,
      durationDays,
      karmaModel,
      yogaTeacher,
      workAreas,
      qualifications,
      yogaExperience,
      motivation,
      healthAndDiet
    });

    // 2. Trigger automatic Resend email notifications
    const emailConfig = await getEmailConfig();
    const { logs, staffEmailSent } = await sendSubmissionNotifications(saved, emailConfig);
    await appendEmailLogs(saved.id, logs);

    const primaryLog = logs.find((l) => l.type === "staff_notification") || logs[0] || null;

    return res.status(201).json({
      ok: true,
      id: saved.id,
      createdAt: saved.createdAt,
      emailSent: staffEmailSent,
      emailStatus: primaryLog?.status || "skipped"
    });
  } catch (err) {
    console.error("[API] Fehler bei POST /api/submissions:", err);
    return res.status(500).json({
      ok: false,
      error: "Die Anmeldung konnte leider nicht gespeichert werden. Bitte versuche es erneut."
    });
  }
});

// --- Protected Admin Endpoints ---

app.get("/api/submissions", requireAdmin, async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const submissions = await listSubmissions();
    const mailer = getMailerSettings();
    const emailConfig = await getEmailConfig();

    res.json({
      ok: true,
      submissions,
      meta: {
        total: submissions.length,
        resendConfigured: mailer.configured,
        emailFrom: mailer.from,
        activeRecipientCount: (emailConfig.rules || []).filter((r) => r.enabled).length
      }
    });
  } catch (err) {
    console.error("[API] Fehler bei GET /api/submissions:", err);
    res.status(500).json({ ok: false, error: "Anmeldungen konnten nicht geladen werden." });
  }
});

app.get("/api/submissions/export.csv", requireAdmin, async (req, res) => {
  try {
    let items = await listSubmissions();
    const sourceFilter = cleanText(req.query.source, 40);
    const statusFilter = cleanText(req.query.status, 40);

    if (sourceFilter && VALID_SOURCES.includes(sourceFilter)) {
      items = items.filter((item) => item.source === sourceFilter);
    }
    if (statusFilter && VALID_STATUSES.includes(statusFilter)) {
      items = items.filter((item) => item.status === statusFilter);
    }

    const csvCell = (val) => {
      const str = String(val ?? "").replace(/\r?\n/g, " | ");
      return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = [
      "Eingegangen",
      "Typ",
      "Status",
      "Name",
      "Spiritueller Name",
      "Anreise",
      "Abreise",
      "Tage",
      "Modell",
      "Einsatzbereiche",
      "E-Mail",
      "Telefon",
      "Yogalehrer / Unterricht",
      "Qualifikationen",
      "Yoga-Erfahrung",
      "Motivation",
      "Ernährung & Gesundheit",
      "Interne Notizen"
    ];

    const lines = [
      headers.map(csvCell).join(";"),
      ...items.map((item) =>
        [
          formatDateTimeDE(item.createdAt),
          SOURCE_LABELS[item.source] || item.source,
          STATUS_LABELS[item.status] || item.status,
          item.fullName,
          item.spiritualName,
          formatDateDE(item.arrivalDate),
          formatDateDE(item.departureDate),
          item.durationDays ?? "",
          MODEL_LABELS[item.karmaModel] || item.karmaModel,
          (item.workAreas || []).map((a) => AREA_LABELS[a] || a).join(", "),
          item.email,
          item.phone,
          item.yogaTeacher,
          item.qualifications,
          item.yogaExperience,
          item.motivation,
          item.healthAndDiet,
          item.notes
        ]
          .map(csvCell)
          .join(";")
      )
    ];

    const todayStr = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="karma-yoga-anmeldungen-${todayStr}.csv"`);
    res.setHeader("Cache-Control", "no-store");
    // UTF-8 BOM for German Excel compatibility
    res.send("\uFEFF" + lines.join("\r\n"));
  } catch (err) {
    console.error("[API] Fehler bei CSV-Export:", err);
    res.status(500).json({ ok: false, error: "CSV-Export fehlgeschlagen." });
  }
});

app.patch("/api/submissions/:id", requireAdmin, async (req, res) => {
  try {
    const id = cleanText(req.params.id, 80);
    const patch = {};

    if (req.body && Object.prototype.hasOwnProperty.call(req.body, "status")) {
      const nextStatus = cleanText(req.body.status, 30);
      if (!VALID_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ ok: false, error: "Ungültiger Statuswert." });
      }
      patch.status = nextStatus;
    }

    if (req.body && Object.prototype.hasOwnProperty.call(req.body, "notes")) {
      patch.notes = cleanText(req.body.notes, 4000);
    }

    const updated = await updateSubmission(id, patch);
    if (!updated) {
      return res.status(404).json({ ok: false, error: "Anmeldung nicht gefunden." });
    }

    return res.json({ ok: true, submission: updated });
  } catch (err) {
    console.error("[API] Fehler bei PATCH /api/submissions/:id:", err);
    return res.status(500).json({ ok: false, error: "Änderungen konnten nicht gespeichert werden." });
  }
});

app.post("/api/submissions/:id/resend-email", requireAdmin, async (req, res) => {
  try {
    const id = cleanText(req.params.id, 80);
    const submission = await getSubmission(id);
    if (!submission) {
      return res.status(404).json({ ok: false, error: "Anmeldung nicht gefunden." });
    }

    const emailConfig = await getEmailConfig();
    const { logs, staffEmailSent } = await sendSubmissionNotifications(submission, emailConfig);
    const updated = await appendEmailLogs(id, logs);

    return res.json({
      ok: true,
      emailSent: staffEmailSent,
      logs,
      submission: updated
    });
  } catch (err) {
    console.error("[API] Fehler bei resend-email:", err);
    return res.status(500).json({ ok: false, error: "E-Mail konnte nicht erneut versendet werden." });
  }
});

app.delete("/api/submissions/:id", requireAdmin, async (req, res) => {
  try {
    const id = cleanText(req.params.id, 80);
    const deleted = await deleteSubmission(id);
    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Anmeldung nicht gefunden." });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error("[API] Fehler bei DELETE /api/submissions/:id:", err);
    return res.status(500).json({ ok: false, error: "Anmeldung konnte nicht gelöscht werden." });
  }
});

// --- Protected Email Rules Configuration ---

app.get("/api/email-config", requireAdmin, async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const config = await getEmailConfig();
    const mailer = getMailerSettings();
    res.json({
      ok: true,
      config,
      mailer: {
        configured: mailer.configured,
        from: mailer.from,
        publicBaseUrl: mailer.publicBaseUrl
      }
    });
  } catch (err) {
    console.error("[API] Fehler bei GET /api/email-config:", err);
    res.status(500).json({ ok: false, error: "E-Mail-Konfiguration konnte nicht geladen werden." });
  }
});

app.put("/api/email-config", requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const rawRules = Array.isArray(body.rules) ? body.rules : null;
    if (!rawRules) {
      return res.status(400).json({ ok: false, error: "Ungültige Empfängerliste." });
    }

    const cleanedRules = [];
    for (const r of rawRules) {
      const email = cleanText(r?.email, 250);
      if (!email || !isValidEmail(email)) {
        return res.status(400).json({
          ok: false,
          error: `Ungültige E-Mail-Adresse im Verteiler: "${email || "(leer)"}"`
        });
      }

      const sources = Array.isArray(r.sources)
        ? r.sources.filter((s) => VALID_SOURCES.includes(s))
        : VALID_SOURCES;

      const workAreas = Array.isArray(r.workAreas)
        ? r.workAreas.filter((a) => VALID_AREAS.includes(a))
        : [];

      cleanedRules.push({
        id: cleanText(r.id, 60) || `rule_${crypto.randomBytes(4).toString("hex")}`,
        email,
        label: cleanText(r.label, 120) || email,
        enabled: r.enabled !== false,
        sources: sources.length ? Array.from(new Set(sources)) : VALID_SOURCES,
        workAreas: Array.from(new Set(workAreas))
      });
    }

    const saved = await saveEmailConfig({
      rules: cleanedRules,
      sendApplicantConfirmation: Boolean(body.sendApplicantConfirmation),
      applicantConfirmationSubject: cleanText(body.applicantConfirmationSubject, 200)
    });

    return res.json({ ok: true, config: saved });
  } catch (err) {
    console.error("[API] Fehler bei PUT /api/email-config:", err);
    return res.status(500).json({ ok: false, error: "E-Mail-Konfiguration konnte nicht gespeichert werden." });
  }
});

// ============================================================================
// STATIC FRONTEND ROUTES (strictly allowlisted — never exposes server/data/.env)
// ============================================================================

const PUBLIC_ROOT_FILES = new Map([
  ["/", "index.html"],
  ["/index.html", "index.html"],
  ["/style.css", "style.css"],
  ["/app.js", "app.js"],
  ["/logo.svg", "logo.svg"],
  ["/logo.png", "logo.png"]
]);

for (const [routePath, filename] of PUBLIC_ROOT_FILES.entries()) {
  app.get(routePath, (req, res) => {
    res.sendFile(path.join(ROOT_DIR, filename));
  });
}

// Redirect without trailing slash so relative assets resolve cleanly
app.use((req, res, next) => {
  if (req.method === "GET" && (req.path === "/karmayoga-erneut" || req.path === "/uebersicht")) {
    const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    return res.redirect(302, `${req.path}/${qs}`);
  }
  return next();
});

app.use(
  "/karmayoga-erneut",
  (req, res, next) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    next();
  },
  express.static(path.join(ROOT_DIR, "karmayoga-erneut"), {
    dotfiles: "ignore",
    index: "index.html"
  })
);

app.use(
  "/uebersicht",
  (req, res, next) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    next();
  },
  express.static(path.join(ROOT_DIR, "uebersicht"), {
    dotfiles: "ignore",
    index: "index.html"
  })
);

// 404 fallback
app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ ok: false, error: "API-Endpunkt nicht gefunden." });
  }
  return res.status(404).type("text/plain; charset=utf-8").send("Seite nicht gefunden (404).");
});

// Start server
ensureDataDirSync();
app.listen(PORT, HOST, () => {
  const mailer = getMailerSettings();
  console.log(`\n🕉️  Yoga Vidya Nordsee – Karma Yoga Orga läuft auf http://${HOST}:${PORT}`);
  console.log(`   • Erst-Anmeldung:  http://localhost:${PORT}/`);
  console.log(`   • Wiederkehrer:    http://localhost:${PORT}/karmayoga-erneut/`);
  console.log(`   • Übersicht:       http://localhost:${PORT}/uebersicht/`);
  console.log(
    `   • Admin-Passwort:  ${isAdminPasswordConfigured() ? "Konfiguriert ✓" : "⚠️ NICHT gesetzt (bitte ADMIN_PASSWORD in .env setzen!)"}`
  );
  console.log(
    `   • Resend E-Mail:   ${mailer.configured ? `Aktiv ✓ (Absender: ${mailer.from})` : "⚠️ RESEND_API_KEY noch nicht gesetzt (Einträge werden trotzdem gespeichert)"}`
  );
  console.log("");
});
