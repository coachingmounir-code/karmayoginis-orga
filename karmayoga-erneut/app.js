/**
 * Karma Yoga Wiederkehrer-Anmeldung - Yoga Vidya Nordsee
 * Reduzierter 4-Schritte-Fragebogen für bekannte Karma Yoginis & Karma Yogis
 */

const STORAGE_DRAFT_KEY = "yv_karma_yogi_returning_draft";

const AREA_LABELS = {
  kitchen: "🥗 Parvati Küchenteam (Schnippeln, Buffet & Abwasch)",
  housekeeping: "🧹 Sattva Team (Zimmerpflege & putzen)",
  vishnu: "🌿 Vishnu Team (Garten, Reparaturen, Handwerk)",
  yoga_teaching: "🧘 Yoga unterrichten",
  music_tech: "🎵 Musik, Kirtan & Satsang"
};

let currentStep = 1;
const totalSteps = 4;
let lastSubmittedData = null;
let isSubmitting = false;

function setSubmitError(message) {
  const box = document.getElementById("submitErrorBox");
  if (!box) return;
  if (message) {
    box.textContent = message;
    box.style.display = "block";
  } else {
    box.textContent = "";
    box.style.display = "none";
  }
}

// Initial Setup
document.addEventListener("DOMContentLoaded", () => {
  restoreDraft();
  ensureDefaultDates();
  updateDateDuration();

  const form = document.getElementById("karmaYogaReturningForm");
  form.addEventListener("input", () => {
    saveDraft();
    updateDateDuration();
  });
  form.addEventListener("change", () => {
    saveDraft();
    updateDateDuration();
  });

  setTimeout(updateWizardUI, 50);
});

function ensureDefaultDates() {
  const arrivalInput = document.getElementById("arrivalDate");
  const departureInput = document.getElementById("departureDate");
  if (!arrivalInput.value) {
    const today = new Date();
    const nextWeek = new Date(today);
    nextWeek.setDate(today.getDate() + 7);
    const twoWeeks = new Date(today);
    twoWeeks.setDate(today.getDate() + 21);

    arrivalInput.value = toLocalIsoDate(nextWeek);
    departureInput.value = toLocalIsoDate(twoWeeks);
  }
}

function toLocalIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseLocalDate(dateStr) {
  if (!dateStr) return null;
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function getDurationDays(arrivalStr, departureStr) {
  const arr = parseLocalDate(arrivalStr);
  const dep = parseLocalDate(departureStr);
  if (!arr || !dep) return null;
  const diffMs = dep - arr;
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

function updateDateDuration() {
  const pill = document.getElementById("dateDurationPill");
  if (!pill) return;
  const arrivalStr = document.getElementById("arrivalDate").value;
  const departureStr = document.getElementById("departureDate").value;
  const days = getDurationDays(arrivalStr, departureStr);

  if (days !== null && days > 0) {
    const unit = days === 1 ? "Tag" : "Tage";
    pill.textContent = `🗓️ Geplante Aufenthaltsdauer: ${days} ${unit}`;
    pill.classList.remove("is-invalid");
    pill.style.display = "inline-flex";
  } else if (days !== null && days <= 0) {
    pill.textContent = "⚠️ Das Abreisedatum muss nach dem Anreisedatum liegen.";
    pill.classList.add("is-invalid");
    pill.style.display = "inline-flex";
  } else {
    pill.style.display = "none";
  }
}

// Draft Auto-Save
function saveDraft() {
  const data = getFormData();
  localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(data));
}

function restoreDraft() {
  const json = localStorage.getItem(STORAGE_DRAFT_KEY);
  if (!json) return;
  try {
    const data = JSON.parse(json);
    const form = document.getElementById("karmaYogaReturningForm");

    for (const [key, value] of Object.entries(data)) {
      if (key === "workAreas" && Array.isArray(value)) {
        document.querySelectorAll("input[name='workAreas']").forEach(cb => {
          cb.checked = value.includes(cb.value);
        });
      } else if (key === "karmaModel") {
        const radio = document.querySelector(`input[name='karmaModel'][value='${value}']`);
        if (radio) radio.checked = true;
      } else {
        const el = form.elements[key];
        if (el && el.type !== "checkbox" && el.type !== "radio") {
          el.value = value;
        }
      }
    }
  } catch (e) {
    console.warn("Could not restore draft", e);
  }
}

// Collect Data from Form
function getFormData() {
  const form = document.getElementById("karmaYogaReturningForm");
  const formData = new FormData(form);

  const workAreas = [];
  document.querySelectorAll("input[name='workAreas']:checked").forEach(cb => workAreas.push(cb.value));

  return {
    fullName: (formData.get("fullName") || "").trim(),
    spiritualName: (formData.get("spiritualName") || "").trim(),
    arrivalDate: formData.get("arrivalDate") || "",
    departureDate: formData.get("departureDate") || "",
    karmaModel: formData.get("karmaModel") || "6h",
    workAreas: workAreas,
    submittedAt: new Date().toISOString()
  };
}

// Validation & Form Submission
async function handleFormSubmit(e) {
  e.preventDefault();
  if (isSubmitting) return;

  setSubmitError("");
  const data = getFormData();

  // Validate Dates
  const days = getDurationDays(data.arrivalDate, data.departureDate);
  if (days === null || days <= 0) {
    alert("Das Abreisedatum muss nach dem Anreisedatum liegen.");
    currentStep = 2;
    updateWizardUI();
    document.getElementById("departureDate").focus();
    return;
  }

  // Validate at least one area
  if (data.workAreas.length === 0) {
    alert("Bitte wähle mindestens einen Bereich aus, in dem du gerne mithelfen möchtest.");
    return;
  }

  const submitBtn = document.getElementById("btnSubmit");
  const originalLabel = submitBtn ? submitBtn.innerHTML : "";
  isSubmitting = true;
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = "⏳ Wird übermittelt...";
  }

  try {
    const response = await fetch("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...data,
        source: "wiederkehrer"
      })
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
      throw new Error(result.error || "Die Anmeldung konnte leider nicht übermittelt werden.");
    }

    lastSubmittedData = data;
    showSuccess(data);
    localStorage.removeItem(STORAGE_DRAFT_KEY);
  } catch (err) {
    console.error("Submit error:", err);
    setSubmitError(
      err?.message ||
      "Verbindungsfehler beim Übermitteln. Bitte überprüfe deine Internetverbindung und versuche es noch einmal."
    );
  } finally {
    isSubmitting = false;
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalLabel;
    }
  }
}

function showSuccess(data) {
  const form = document.getElementById("karmaYogaReturningForm");
  const progressBarContainer = document.getElementById("progressBarContainer");
  const successScreen = document.getElementById("successScreen");
  const summaryBox = document.getElementById("summaryPreviewBox");

  const areaNames = (data.workAreas || []).map(a => AREA_LABELS[a] || a).join(", ");
  const modelText = data.karmaModel === "6h"
    ? "6 Stunden täglich (100% Seva • Kost & Logis frei)"
    : "50% (3 Stunden täglich • Freiraum für Praxis & Seminare)";

  const days = getDurationDays(data.arrivalDate, data.departureDate);
  const durationSuffix = days && days > 0 ? ` (${days} ${days === 1 ? "Tag" : "Tage"})` : "";

  summaryBox.innerHTML = `
    <h4 style="color: var(--yv-saffron-deep); font-family: var(--font-serif); font-size: 1.25rem; margin-bottom: 0.8rem; border-bottom: 1px solid var(--yv-border); padding-bottom: 0.4rem;">
      🙏 Deine Anmeldedaten im Überblick
    </h4>
    <div class="summary-row">
      <span class="summary-label">Status:</span>
      <span class="summary-val" style="color: var(--yv-forest-green);">Bereits bekannt / Wiederkehrer</span>
    </div>
    <div class="summary-row">
      <span class="summary-label">Name:</span>
      <span class="summary-val">${escapeHtml(data.fullName)}${data.spiritualName ? ` (${escapeHtml(data.spiritualName)})` : ""}</span>
    </div>
    <div class="summary-row">
      <span class="summary-label">Geplanter Zeitraum:</span>
      <span class="summary-val">${formatDate(data.arrivalDate)} bis ${formatDate(data.departureDate)}${durationSuffix}</span>
    </div>
    <div class="summary-row">
      <span class="summary-label">Gewähltes Modell:</span>
      <span class="summary-val" style="color: var(--yv-saffron-deep); font-weight: 700;">${modelText}</span>
    </div>
    <div class="summary-row">
      <span class="summary-label">Gewünschte Bereiche:</span>
      <span class="summary-val">${escapeHtml(areaNames || "Keine ausgewählt")}</span>
    </div>
  `;

  form.style.display = "none";
  if (progressBarContainer) progressBarContainer.style.display = "none";
  successScreen.style.display = "block";
  scrollToCard();
}

function sendViaEmail() {
  const data = lastSubmittedData || getFormData();
  const days = getDurationDays(data.arrivalDate, data.departureDate);
  const durationSuffix = days && days > 0 ? ` (${days} ${days === 1 ? "Tag" : "Tage"})` : "";

  const subject = encodeURIComponent(
    `Karma Yoga Wiederkehrer-Anmeldung: ${data.fullName} (${data.karmaModel === "6h" ? "6 Std. 100%" : "3 Std. 50%"})`
  );

  const body = encodeURIComponent(
    `Om Namo Narayanaya liebe Ashram-Leitung,\n\n` +
    `ich habe mich soeben als Wiederkehrer für Karma Yoga angemeldet und habe noch eine Rückfrage:\n\n` +
    `• Name: ${data.fullName}${data.spiritualName ? ` (${data.spiritualName})` : ""}\n` +
    `• Zeitraum: ${formatDate(data.arrivalDate)} bis ${formatDate(data.departureDate)}${durationSuffix}\n` +
    `• Gewähltes Modell: ${data.karmaModel === "6h" ? "6 Stunden täglich (100% Seva • Kost & Logis frei)" : "50% (3 Stunden täglich • Freiraum für Praxis)"}\n` +
    `• Einsatzbereiche: ${(data.workAreas || []).map(a => AREA_LABELS[a] || a).join(", ")}\n` +
    `\nHerzliche Grüße & Om Shanti,\n${data.fullName}`
  );

  window.location.href = `mailto:seminarplanung@nordsee.yoga-vidya.de?subject=${subject}&body=${body}`;
}

function startNewForm() {
  const form = document.getElementById("karmaYogaReturningForm");
  const progressBarContainer = document.getElementById("progressBarContainer");
  const successScreen = document.getElementById("successScreen");

  form.reset();
  localStorage.removeItem(STORAGE_DRAFT_KEY);
  lastSubmittedData = null;
  setSubmitError("");
  ensureDefaultDates();
  updateDateDuration();

  form.style.display = "block";
  if (progressBarContainer) progressBarContainer.style.display = "block";
  successScreen.style.display = "none";
  currentStep = 1;
  updateWizardUI();
  scrollToCard();
}

// Helpers
function escapeHtml(text) {
  if (!text) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatDate(dateStr) {
  if (!dateStr) return "-";
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr;
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// --- WIZARD LOGIC ---
function updateWizardUI() {
  for (let i = 1; i <= totalSteps; i++) {
    const stepEl = document.getElementById(`step-${i}`);
    if (stepEl) {
      stepEl.style.display = (i === currentStep) ? "block" : "none";
      if (i === currentStep) {
        stepEl.style.opacity = 0;
        stepEl.style.transform = "translateY(10px)";
        setTimeout(() => {
          stepEl.style.transition = "opacity 0.4s ease, transform 0.4s ease";
          stepEl.style.opacity = 1;
          stepEl.style.transform = "translateY(0)";
        }, 10);
      }
    }
  }

  document.getElementById("btnPrev").style.display = (currentStep === 1) ? "none" : "inline-flex";
  document.getElementById("btnNext").style.display = (currentStep === totalSteps) ? "none" : "inline-flex";
  document.getElementById("btnSubmit").style.display = (currentStep === totalSteps) ? "inline-flex" : "none";

  const progressPercent = (currentStep / totalSteps) * 100;
  document.getElementById("progressFill").style.width = `${progressPercent}%`;
  document.getElementById("progressText").textContent = `Frage ${currentStep} von ${totalSteps}`;

  // Focus first input of the step on non-touch desktop screens only
  const isTouchMobile = window.innerWidth <= 768 || ("ontouchstart" in window);
  if (!isTouchMobile) {
    const activeStep = document.getElementById(`step-${currentStep}`);
    if (activeStep) {
      const firstInput = activeStep.querySelector('input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]), textarea');
      if (firstInput) {
        setTimeout(() => {
          try {
            firstInput.focus({ preventScroll: true });
          } catch (e) {
            firstInput.focus();
          }
        }, 100);
      }
    }
  }
}

function scrollToCard() {
  const card = document.getElementById("formCard");
  if (!card) return;
  const header = document.querySelector(".header-top");
  const headerOffset = header ? header.offsetHeight : 64;
  const cardTop = card.getBoundingClientRect().top + window.pageYOffset;
  const targetY = Math.max(0, cardTop - headerOffset - 12);
  window.scrollTo({ top: targetY, behavior: "smooth" });
}

function validateStep(step) {
  const stepEl = document.getElementById(`step-${step}`);
  if (!stepEl) return true;

  const requiredInputs = stepEl.querySelectorAll("[required]");
  let valid = true;
  for (let i = 0; i < requiredInputs.length; i++) {
    if (!requiredInputs[i].checkValidity()) {
      requiredInputs[i].reportValidity();
      valid = false;
      break;
    }
  }

  if (valid && step === 2) {
    const arr = document.getElementById("arrivalDate").value;
    const dep = document.getElementById("departureDate").value;
    const days = getDurationDays(arr, dep);
    if (days !== null && days <= 0) {
      alert("Das Abreisedatum muss nach dem Anreisedatum liegen.");
      valid = false;
    }
  }

  if (valid && step === 4) {
    const checkedBoxes = stepEl.querySelectorAll("input[name='workAreas']:checked");
    if (checkedBoxes.length === 0) {
      alert("Bitte wähle mindestens einen Bereich aus.");
      valid = false;
    }
  }

  return valid;
}

function nextStep() {
  if (!validateStep(currentStep)) return;
  if (currentStep < totalSteps) {
    currentStep++;
    updateWizardUI();
    scrollToCard();
  }
}

function prevStep() {
  if (currentStep > 1) {
    currentStep--;
    updateWizardUI();
    scrollToCard();
  }
}

// Intercept Enter key to go to next step
document.addEventListener("keydown", function (event) {
  if (event.key === "Enter") {
    const successScreen = document.getElementById("successScreen");
    if (successScreen && successScreen.style.display !== "none") return;

    if (event.target.tagName !== "TEXTAREA" && event.target.tagName !== "BUTTON" && currentStep < totalSteps) {
      event.preventDefault();
      nextStep();
    }
  }
});
