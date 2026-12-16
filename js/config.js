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
    address: "Online classes · Canada · United States · China",
    phone: "(438) 779-5102",
    website: "justkaoss.github.io/pmtk-website",
    signer: "",                                              // supervisor's full name; "" prints "PMTK Volunteer Program"
    signerTitle: ""                                          // e.g. "Founder" or "Volunteer Coordinator"
  }
};

/* ---------- motion preference ----------
   The site follows the system's "reduce motion" setting (on Windows: Settings › Accessibility › Visual effects ›
   Animation effects). Each page's head script reads ?motion=1 (remembered on this browser; ?motion=0 forgets it)
   and ?reduce=1, and marks <html> with .motion-full / .reduce. Scripts call window.PMTK_REDUCE() to decide. */
window.PMTK_MOTION_PREF = (() => {
  try { if (document.documentElement.classList.contains("motion-full") || localStorage.getItem("pmtk-motion") === "full") return "full"; } catch (e) {}
  return "auto";
})();
window.PMTK_REDUCE = () => {
  try { if (new URLSearchParams(location.search).get("reduce") === "1") return true; } catch (e) {}
  if (window.PMTK_MOTION_PREF === "full") return false;
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
};
