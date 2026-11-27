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
    phone: "",                                               // e.g. "(555) 123-4567"
    website: "justkaoss.github.io/pmtk-website",
    signer: "",                                              // supervisor's full name; "" prints "PMTK Volunteer Program"
    signerTitle: ""                                          // e.g. "Founder" or "Volunteer Coordinator"
  }
};
