/* =========================================================================
   PMTK — personal vs school email.
   School email systems often block mail from outside the school, so our emails
   (welcome, Google Meet link) may never reach a school address. We can't know for
   sure, so any address that isn't a well-known personal email provider gets a
   gentle "Is this a school email?" note with a way to switch.
   ========================================================================= */
const PERSONAL = new RegExp(
  "^(?:gmail|googlemail|outlook|hotmail|live|msn|passport|yahoo|ymail|rocketmail|icloud|me|mac|aol|" +
  "proton|protonmail|pm|tuta|tutanota|fastmail|hey|zoho|gmx|mail|yandex|" +
  "qq|foxmail|163|126|yeah|sina|sohu|aliyun|139|naver|daum|hanmail|" +
  "videotron|sympatico|bell|rogers|shaw|telus|cogeco|comcast|verizon|att|sbcglobal|bellsouth|cox|charter|optonline)" +
  "\\.[a-z]{2,}(?:\\.[a-z]{2})?$"
);

// True when the address isn't from a well-known personal email provider (so it may be a school one).
export function maybeSchoolEmail(email) {
  const domain = String(email || "").trim().toLowerCase().split("@")[1] || "";
  return !!domain && !PERSONAL.test(domain);
}

// Shows or hides every [data-school-note] on the page for this address.
export function showSchoolNote(email) {
  const on = maybeSchoolEmail(email);
  document.querySelectorAll("[data-school-note]").forEach((el) => (el.hidden = !on));
}
