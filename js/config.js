/* =========================================================================
   PMTK settings
   ========================================================================= */
window.PMTK_CONFIG = {
  // Shown on the site as the contact address.
  email: "itzkaoss408@gmail.com",

  // Google Apps Script web app: saves sign-ups to the Google Sheet and serves the class list.
  sheets: "https://script.google.com/macros/s/AKfycbxFl6lqewXoq-lsGCyZlIf4gT2GQwKcvhArFPpOY6qsLLrDyNpQC2DXsbXIfaQ3T7ud/exec",

  // Optional backup (Formspree form link). Not used while `sheets` is set.
  formspree: "",

  // Parent accounts (Firebase Authentication, project pmtk-39402). These values are public by design;
  // what protects accounts is the list of allowed web addresses in Firebase → Authentication → Settings.
  firebase: {
    apiKey: "AIzaSyBJ6NGZ8206TgCWuH5pn_uV6YKypYWLrIY",
    authDomain: "pmtk-39402.firebaseapp.com",
    projectId: "pmtk-39402",
    appId: "1:193562932029:web:ba7d4d5c29c8aa3bfacb54"
  },

  // Community service certificate (certificate.html). Leave a line "" to leave it off the certificate.
  certificate: {
    orgLine: "Free online tutoring",                        // next to "Nonprofit Organization" under PMTK
    address: "Online classes · Canada · United States",
    phone: "(438) 779-5102",
    website: "justkaoss.github.io/pmtk-website",
    signer: "",                                              // supervisor's full name; "" prints "PMTK Volunteer Program"
    signerTitle: ""                                          // e.g. "Founder" or "Volunteer Coordinator"
  }
};

/* ---------- when Google's sign-in can't load: a content blocker, a school filter, no internet ----------
   The scripts that need it never start then, so the page has to say so itself instead of waiting forever. */
window.PMTK_NO_SIGNIN = () => {
  if (window.PMTK_SIGNIN) return;
  document.querySelectorAll("[data-gate-state]").forEach((e) => (e.hidden = e.dataset.gateState !== "error"));
  const p = document.querySelector("section[data-view=loading] p"), m = document.querySelector("[data-stage]") && document.querySelector("[data-msg]");
  if (p) { p.className = "class-empty"; p.textContent = "Can't reach sign-in. Check your internet connection, then refresh this page."; document.querySelector(".top__view[data-view=loading] .lead")?.remove(); }
  if (m) m.textContent = "Couldn't load your certificate right now. Check your connection, then refresh this page.";
};
if (window.PMTK_BLOCKED) window.PMTK_NO_SIGNIN(); else if (document.querySelector("[data-gate-state], [data-view=loading], [data-stage]")) setTimeout(window.PMTK_NO_SIGNIN, 15000);

/* ---------- motion preference ----------
   The site follows the system's "reduce motion" setting (on Windows: Settings › Accessibility › Visual effects ›
   Animation effects). The switch in the footer, or ?motion=1, turns the full motion on for this browser; the switch
   can also turn it off ("calm"). ?motion=0 forgets the choice and ?reduce=1 shows the calm version once.
   Each page's head script marks <html> with .motion-full / .reduce; scripts call window.PMTK_REDUCE() to decide. */
window.PMTK_MOTION_PREF = (() => {
  try { return { full: "full", calm: "calm" }[localStorage.getItem("pmtk-motion")] || "auto"; }
  catch (e) { return document.documentElement.classList.contains("motion-full") ? "full" : "auto"; }
})();
window.PMTK_REDUCE = () => {
  try { if (new URLSearchParams(location.search).get("reduce") === "1") return true; } catch (e) {}
  if (window.PMTK_MOTION_PREF !== "auto") return window.PMTK_MOTION_PREF === "calm";
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
};
