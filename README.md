# 🕉️ Yoga Vidya Karma Yoga Fragebogen & Anmeldung

Eine übersichtliche, einladende und spirituell gestaltete Web-Seite im **Yoga Vidya Stil**, die speziell für **Karma Yoginis und Karma Yogis** entwickelt wurde, um sich einfach und unkompliziert für ihren Dienst im Ashram vorzustellen und anzumelden.

---

## 🌸 Was die Seite für die Karma Yogis enthält:

1. **Name & Persönliches:**
   - Vor- und Nachname, ggf. spiritueller Name

2. **Wie möchtest du uns helfen? (Karma Yoga Modell):**
   - **6 Stunden täglich (100%):** Vollzeit-Seva mit freier Unterkunft, bio-veganer Vollverpflegung, Satsangs & Yogastunden.
   - **50% (3 Stunden täglich):** Teilzeit-Seva mit 50% Ermäßigung und viel Freiraum für Praxis, Seminare & Erholung.

3. **Kontakt:**
   - E-Mail & Telefon / WhatsApp
4. **Reisezeitraum:**
   - Geplanter Anreise- und Abreisezeitraum

5. **Yogalehrer-Ausbildung & Unterrichten:**
   - Eigene Ausbildung und Unterrichtserfahrung bei Yoga Vidya.

6. **Wo möchtest du mithelfen? (Multiple-Choice-Auswahl):**
   - Schnelle, intuitive Auswahl der Bereiche mit Häkchen: Parvati Küchenteam (Schnippeln, Buffet & Abwasch), Sattva Team (Zimmerpflege & putzen), Vishnu Team (Garten, Reparaturen, Handwerk), Yoga unterrichten, Musik & Satsang.

7. **Was kannst du gut?**
   - Kurzes Freitextfeld für Berufe, Qualifikationen oder besondere Talente.

8. **Deine Yoga-Erfahrung, Ernährung & Motivation:**
   - Eigene Yoga- und Meditationspraxis / Vorerfahrung mit Yoga Vidya.
   - Persönliche Motivation für das Seva im Haus.
   - Wichtige Hinweise zu Ernährung, Allergien oder körperlichen Besonderheiten.
   - Bestätigung der spirituellen Ashram-Regeln (100% vegetarisch/vegan, rauch-, drogen- und alkoholfrei).

9. **Einfaches Absenden & Bestätigung:**
   - Direkte Zusammenfassung der Angaben auf dem Bildschirm.
   - 1-Klick-Weiterleitung per formatierter E-Mail an den Ashram.
   - Druck- / PDF-Speicherfunktion für die eigenen Unterlagen.
   - Automatisches Zwischenspeichern des Entwurfs im Browser (damit beim Tippen nichts verloren geht).

---

## 🔁 Zweite Unterseite für Wiederkehrer (`/karmayoga-erneut`)

Unter [karmayoga-erneut/index.html](file:///Users/macbook/Documents/GitHub/karmayoginis-orga/karmayoga-erneut/index.html) steht eine eigenständige, bewusst nicht von der Hauptseite verlinkte Unterseite (für `yvn-orga.de/karmayoga-erneut`) für bereits bekannte Karma Yoginis & Karma Yogis bereit. Sie verwendet dasselbe Design und reduziert den Fragebogen auf 4 Schritte:

1. **Name** (Vor- und Nachname + optional spiritueller Name)
2. **Zeitraum** (Geplante Anreise & Abreise inkl. automatischer Dauer-Anzeige)
3. **Karma-Yoga-Modell** (100% / 6 Std. oder 50% / 3 Std.)
4. **Einsatzbereiche** (Parvati Küchenteam, Sattva Team, Vishnu Team, Yoga unterrichten, Musik, Kirtan & Satsang)

---

## 📋 Passwortgeschützte Übersichts-Unterseite (`/uebersicht`)

Unter [uebersicht/index.html](file:///Users/macbook/Documents/GitHub/karmayoginis-orga/uebersicht/index.html) steht eine bewusst nicht öffentlich verlinkte, **passwortgeschützte Übersichtsseite** (`yvn-orga.de/uebersicht`) bereit. Dort laufen alle Anmeldungen aus beiden Formularen (`/` und `/karmayoga-erneut`) automatisch zusammen:

- **Übersichtliche Liste** mit Kennzeichnung (*Erst-Anmeldung* vs. *Wiederkehrer*)
- **Filter & Suche** nach Typ, Status (*Neu*, *In Klärung*, *Bestätigt*, *Abgesagt*, *Archiviert*), Einsatzbereich und Freitext
- **Detailansicht** mit allen Angaben, internen Team-Notizen, E-Mail-Versandprotokoll und Nachsenden-Funktion
- **CSV-Export** (Excel-kompatibel)
- **E-Mail-Verteiler** direkt im Browser erweiterbar (weitere Adressen, Filter nach Formular-Typ oder Einsatzbereich, sowie optionale Eingangsbestätigung an Bewerber)

---

## ✉️ Automatischer E-Mail-Versand (Resend)

Bei jeder neuen Anmeldung (Erst-Anmeldung & Wiederkehrer) verschickt das Node.js-Backend automatisch eine formatierte HTML- & Text-E-Mail über **Resend** an **`seminarplanung@nordsee.yoga-vidya.de`** (und alle weiteren im Verteiler oder in `.env` hinterlegten Empfänger).

---

## 🚀 Starten & Einrichten (Node.js Backend)

1. **Abhängigkeiten installieren:**
   ```bash
   npm install
   ```

2. **Umgebungsvariablen anlegen:**
   ```bash
   cp .env.example .env
   ```
   In `.env` mindestens setzen:
   - `ADMIN_PASSWORD`: Passwort für `/uebersicht`
   - `RESEND_API_KEY`: API-Key aus dem Resend-Dashboard
   - `EMAIL_FROM`: Verifizierte Absenderadresse (z. B. `Karma Yoga Nordsee <anmeldung@yvn-orga.de>`)
   - `DEFAULT_EMAIL_RECIPIENTS`: Standardmäßig `seminarplanung@nordsee.yoga-vidya.de`

3. **Server starten:**
   ```bash
   npm start
   ```
   - Erst-Anmeldung: `http://localhost:3000/`
   - Wiederkehrer: `http://localhost:3000/karmayoga-erneut/`
   - Übersicht (passwortgeschützt): `http://localhost:3000/uebersicht/`

Alternativ liegt auch ein `Dockerfile` für den Betrieb in Docker/Coolify bei (Datenverzeichnis `/app/data` als Volume mounten).
