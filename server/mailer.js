const { Resend } = require("resend");
const {
  AREA_LABELS,
  MODEL_LABELS,
  SOURCE_LABELS,
  formatDateDE,
  formatDateTimeDE,
  escapeHtml
} = require("./constants");

function getMailerSettings() {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const from = (process.env.EMAIL_FROM || "Karma Yoga Nordsee <anmeldung@yvn-orga.de>").trim();
  const publicBaseUrl = (process.env.PUBLIC_BASE_URL || "https://yvn-orga.de").replace(/\/+$/, "");

  return {
    configured: apiKey.length > 0 && !apiKey.includes("xxxxxxxx"),
    apiKey,
    from,
    publicBaseUrl
  };
}

function resolveNotificationRecipients(submission, emailConfig) {
  const rules = Array.isArray(emailConfig?.rules) ? emailConfig.rules : [];
  const seen = new Set();
  const matched = [];

  for (const rule of rules) {
    if (!rule || !rule.enabled) continue;
    const email = String(rule.email || "").trim();
    if (!email || !email.includes("@")) continue;

    // Filter by form source (empty = all)
    if (Array.isArray(rule.sources) && rule.sources.length > 0) {
      if (!rule.sources.includes(submission.source)) continue;
    }

    // Filter by work areas (empty = all)
    if (Array.isArray(rule.workAreas) && rule.workAreas.length > 0) {
      const subAreas = Array.isArray(submission.workAreas) ? submission.workAreas : [];
      const hasMatch = subAreas.some((area) => rule.workAreas.includes(area));
      if (!hasMatch) continue;
    }

    const lower = email.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      matched.push(email);
    }
  }

  return matched;
}

function buildStaffEmail(submission, publicBaseUrl) {
  const isReturning = submission.source === "wiederkehrer";
  const sourceLabel = SOURCE_LABELS[submission.source] || submission.source;
  const modelText = MODEL_LABELS[submission.karmaModel] || submission.karmaModel;
  const areaNames = (submission.workAreas || []).map((a) => AREA_LABELS[a] || a);
  const durationText =
    submission.durationDays && submission.durationDays > 0
      ? ` (${submission.durationDays} ${submission.durationDays === 1 ? "Tag" : "Tage"})`
      : "";
  const fullNameWithSpiritual = `${submission.fullName}${
    submission.spiritualName ? ` (${submission.spiritualName})` : ""
  }`;
  const modelShort = submission.karmaModel === "6h" ? "100% / 6 Std." : "50% / 3 Std.";
  const overviewUrl = `${publicBaseUrl}/uebersicht/`;

  const subject = isReturning
    ? `[Wiederkehrer] Karma Yoga Anmeldung: ${submission.fullName} (${formatDateDE(submission.arrivalDate)} – ${formatDateDE(submission.departureDate)} | ${modelShort})`
    : `[Erst-Anmeldung] Karma Yoga Anmeldung: ${submission.fullName} (${formatDateDE(submission.arrivalDate)} – ${formatDateDE(submission.departureDate)} | ${modelShort})`;

  const rows = [
    ["Typ", isReturning ? "🔁 Wiederkehrer (bereits bekannt)" : "🌱 Erst-Anmeldung"],
    ["Name", fullNameWithSpiritual],
    ["Zeitraum", `${formatDateDE(submission.arrivalDate)} bis ${formatDateDE(submission.departureDate)}${durationText}`],
    ["Karma-Yoga-Modell", modelText],
    ["Einsatzbereiche", areaNames.join(", ") || "Keine angegeben"]
  ];

  if (submission.email) rows.push(["E-Mail", submission.email]);
  if (submission.phone) rows.push(["Telefon / WhatsApp", submission.phone]);
  if (submission.yogaTeacher) rows.push(["Yogalehrer / Unterricht", submission.yogaTeacher]);
  if (submission.qualifications) rows.push(["Qualifikationen / Beruf", submission.qualifications]);
  if (submission.yogaExperience) rows.push(["Yoga-Erfahrung", submission.yogaExperience]);
  if (submission.motivation) rows.push(["Motivation", submission.motivation]);
  if (submission.healthAndDiet) rows.push(["Ernährung & Gesundheit", submission.healthAndDiet]);
  rows.push(["Eingegangen am", formatDateTimeDE(submission.createdAt)]);

  const textLines = [
    `Om Namo Narayanaya,`,
    ``,
    `es ist eine neue Karma-Yoga-Anmeldung (${sourceLabel}) eingegangen:`,
    ``,
    ...rows.map(([label, val]) => `• ${label}: ${val}`),
    ``,
    `Alle Anmeldungen in der Übersicht ansehen:`,
    overviewUrl,
    ``,
    `Om Shanti`,
    `Yoga Vidya Nordsee – Karma Yoga Orga`
  ];

  const badgeBg = isReturning ? "#E8F5E9" : "#FEF6E9";
  const badgeColor = isReturning ? "#2E7D32" : "#D35400";

  const rowsHtml = rows
    .map(
      ([label, val]) => `
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #F0E4D7;color:#6E6259;font-weight:600;width:36%;vertical-align:top;font-size:14px;">
            ${escapeHtml(label)}
          </td>
          <td style="padding:10px 14px;border-bottom:1px solid #F0E4D7;color:#2C221E;vertical-align:top;font-size:14px;white-space:pre-line;">
            ${escapeHtml(val)}
          </td>
        </tr>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="de">
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:24px;background-color:#FCF9F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2C221E;">
  <div style="max-width:640px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid #EADBCE;overflow:hidden;box-shadow:0 6px 20px rgba(138,80,28,0.08);">
    <div style="background:linear-gradient(135deg,#E67E22,#D35400);padding:24px 28px;color:#FFFFFF;">
      <div style="font-size:12px;letter-spacing:1.8px;text-transform:uppercase;opacity:0.9;margin-bottom:6px;">
        Yoga Vidya Nordsee · Karma Yoga Orga
      </div>
      <h1 style="margin:0;font-size:22px;font-weight:700;line-height:1.3;">
        🕉️ Neue Karma-Yoga-Anmeldung
      </h1>
    </div>

    <div style="padding:24px 28px;">
      <div style="display:inline-block;padding:6px 14px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-weight:700;font-size:13px;margin-bottom:18px;">
        ${isReturning ? "🔁 Wiederkehrer" : "🌱 Erst-Anmeldung"}
      </div>

      <table style="width:100%;border-collapse:collapse;border:1px solid #F0E4D7;border-radius:10px;overflow:hidden;">
        ${rowsHtml}
      </table>

      <div style="margin-top:24px;text-align:center;">
        <a href="${escapeHtml(overviewUrl)}" style="display:inline-block;background:#E67E22;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:999px;font-size:14px;">
          📋 Alle Anmeldungen in der Übersicht öffnen
        </a>
      </div>

      ${
        submission.email
          ? `<p style="margin-top:18px;font-size:13px;color:#6E6259;text-align:center;">
               Tipp: Du kannst direkt auf diese E-Mail antworten, um <strong>${escapeHtml(submission.fullName)}</strong> (${escapeHtml(submission.email)}) zu schreiben.
             </p>`
          : ""
      }
    </div>

    <div style="padding:14px 28px;background:#FEF6E9;border-top:1px solid #F0E4D7;font-size:12px;color:#6E6259;text-align:center;">
      Automatische Benachrichtigung von Yoga Vidya Nordsee – Karma Yoga Orga
    </div>
  </div>
</body>
</html>`;

  return {
    subject,
    text: textLines.join("\n"),
    html
  };
}

function buildApplicantConfirmationEmail(submission, emailConfig) {
  const subject =
    emailConfig?.applicantConfirmationSubject ||
    "Eingangsbestätigung deiner Karma-Yoga-Anmeldung – Yoga Vidya Nordsee";
  const modelText = MODEL_LABELS[submission.karmaModel] || submission.karmaModel;
  const areaNames = (submission.workAreas || []).map((a) => AREA_LABELS[a] || a).join(", ");

  const text = [
    `Om Namo Narayanaya liebe/r ${submission.fullName},`,
    ``,
    `herzlichen Dank für deine Karma-Yoga-Anmeldung bei Yoga Vidya Nordsee!`,
    `Deine Angaben sind gut bei uns eingegangen. Unser Team meldet sich zeitnah bei dir.`,
    ``,
    `Deine Eckdaten im Überblick:`,
    `• Zeitraum: ${formatDateDE(submission.arrivalDate)} bis ${formatDateDE(submission.departureDate)}`,
    `• Modell: ${modelText}`,
    `• Gewünschte Bereiche: ${areaNames || "-"}`,
    ``,
    `Bei Rückfragen erreichst du uns unter seminarplanung@nordsee.yoga-vidya.de.`,
    ``,
    `Herzliche Grüße & Om Shanti,`,
    `Dein Yoga Vidya Nordsee Team`
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="de">
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:24px;background-color:#FCF9F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2C221E;">
  <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid #EADBCE;overflow:hidden;">
    <div style="background:linear-gradient(135deg,#E67E22,#D35400);padding:24px 28px;color:#FFFFFF;">
      <div style="font-size:12px;letter-spacing:1.8px;text-transform:uppercase;opacity:0.9;margin-bottom:6px;">
        Yoga Vidya Nordsee
      </div>
      <h1 style="margin:0;font-size:21px;font-weight:700;">🙏 Herzlichen Dank für deine Anmeldung!</h1>
    </div>
    <div style="padding:24px 28px;font-size:15px;line-height:1.6;">
      <p>Om Namo Narayanaya liebe/r <strong>${escapeHtml(submission.fullName)}</strong>,</p>
      <p>schön, dass du unseren Ashram mit deinem Seva unterstützen möchtest! Deine Karma-Yoga-Anfrage ist erfolgreich bei uns eingegangen. Wir prüfen deine Angaben und melden uns zeitnah bei dir.</p>
      <div style="background:#FEF6E9;border:1px solid #FAD7A0;border-radius:12px;padding:16px 18px;margin:18px 0;font-size:14px;">
        <div><strong>Zeitraum:</strong> ${escapeHtml(formatDateDE(submission.arrivalDate))} bis ${escapeHtml(formatDateDE(submission.departureDate))}</div>
        <div style="margin-top:6px;"><strong>Modell:</strong> ${escapeHtml(modelText)}</div>
        <div style="margin-top:6px;"><strong>Bereiche:</strong> ${escapeHtml(areaNames || "-")}</div>
      </div>
      <p style="font-size:14px;color:#6E6259;">Bei Rückfragen erreichst du uns jederzeit unter <a href="mailto:seminarplanung@nordsee.yoga-vidya.de" style="color:#D35400;">seminarplanung@nordsee.yoga-vidya.de</a>.</p>
      <p style="margin-bottom:0;">Herzliche Grüße &amp; Om Shanti,<br><strong>Dein Yoga Vidya Nordsee Team</strong></p>
    </div>
  </div>
</body>
</html>`;

  return { subject, text, html };
}

async function sendSubmissionNotifications(submission, emailConfig) {
  const settings = getMailerSettings();
  const recipients = resolveNotificationRecipients(submission, emailConfig);
  const logs = [];
  const now = new Date().toISOString();

  if (recipients.length === 0) {
    logs.push({
      sentAt: now,
      to: [],
      subject: "",
      status: "skipped",
      provider: "resend",
      messageId: null,
      error: "Keine passenden aktiven E-Mail-Empfänger konfiguriert.",
      type: "staff_notification"
    });
    return { logs, staffEmailSent: false };
  }

  const staffEmail = buildStaffEmail(submission, settings.publicBaseUrl);

  if (!settings.configured) {
    console.warn(
      `[Mailer] RESEND_API_KEY nicht konfiguriert. E-Mail an ${recipients.join(", ")} wurde nicht versendet.`
    );
    logs.push({
      sentAt: now,
      to: recipients,
      subject: staffEmail.subject,
      status: "not_configured",
      provider: "resend",
      messageId: null,
      error: "RESEND_API_KEY ist in der Server-Umgebung noch nicht hinterlegt.",
      type: "staff_notification"
    });
    return { logs, staffEmailSent: false };
  }

  const resend = new Resend(settings.apiKey);
  let staffEmailSent = false;

  try {
    const payload = {
      from: settings.from,
      to: recipients,
      subject: staffEmail.subject,
      html: staffEmail.html,
      text: staffEmail.text
    };
    if (submission.email && submission.email.includes("@")) {
      payload.replyTo = submission.email;
    }

    const result = await resend.emails.send(payload);
    if (result?.error) {
      throw new Error(result.error.message || JSON.stringify(result.error));
    }

    staffEmailSent = true;
    logs.push({
      sentAt: new Date().toISOString(),
      to: recipients,
      subject: staffEmail.subject,
      status: "sent",
      provider: "resend",
      messageId: result?.data?.id || null,
      error: null,
      type: "staff_notification"
    });
  } catch (err) {
    console.error("[Mailer] Fehler beim Senden der Benachrichtigung via Resend:", err);
    logs.push({
      sentAt: new Date().toISOString(),
      to: recipients,
      subject: staffEmail.subject,
      status: "failed",
      provider: "resend",
      messageId: null,
      error: err?.message || "Unbekannter Fehler beim E-Mail-Versand",
      type: "staff_notification"
    });
  }

  // Optional: automatische Eingangsbestätigung an den Bewerber (falls in /uebersicht aktiviert)
  if (emailConfig?.sendApplicantConfirmation && submission.email && submission.email.includes("@")) {
    const confirmation = buildApplicantConfirmationEmail(submission, emailConfig);
    try {
      const result = await resend.emails.send({
        from: settings.from,
        to: [submission.email],
        replyTo: "seminarplanung@nordsee.yoga-vidya.de",
        subject: confirmation.subject,
        html: confirmation.html,
        text: confirmation.text
      });
      if (result?.error) {
        throw new Error(result.error.message || JSON.stringify(result.error));
      }
      logs.push({
        sentAt: new Date().toISOString(),
        to: [submission.email],
        subject: confirmation.subject,
        status: "sent",
        provider: "resend",
        messageId: result?.data?.id || null,
        error: null,
        type: "applicant_confirmation"
      });
    } catch (err) {
      console.error("[Mailer] Fehler bei Eingangsbestätigung an Bewerber:", err);
      logs.push({
        sentAt: new Date().toISOString(),
        to: [submission.email],
        subject: confirmation.subject,
        status: "failed",
        provider: "resend",
        messageId: null,
        error: err?.message || "Unbekannter Fehler bei Eingangsbestätigung",
        type: "applicant_confirmation"
      });
    }
  }

  return { logs, staffEmailSent };
}

module.exports = {
  getMailerSettings,
  resolveNotificationRecipients,
  sendSubmissionNotifications
};
