# PMTK website

Static site, no build step:
`index.html` (home), `classes.html`, `signup.html` (join a class), `volunteer.html`, `account.html` (parent sign-in + My classes), `privacy.html`, `404.html`.

PMTK runs **free small-group classes** only. You control them from the Google Sheet; nobody needs to touch the code.

## Manage your classes (the "Classes" tab)
Open the **PMTK sign-ups** sheet → **Classes** tab. One row per class:

| Column | What it does on the website |
|---|---|
| **Show on website** | Tick to show the class, untick to hide it. |
| **Class name** | The class title. Sign-ups are matched to classes by this name, so avoid renaming a class that already has sign-ups. |
| **Subject** | English, French or Math (filters on the classes page). |
| **Level** | e.g. Beginner, All levels, Any grade up to 10. |
| **When** | e.g. "Tuesdays 4:30–5:30 PM". Empty shows "Time to be announced". |
| **Where** | Always Online (PMTK only runs online classes). The website shows "Online" no matter what's typed here. |
| **Spots** | How many students fit. When it's full, the site says "Full · join the waitlist" and new sign-ups get the **Waitlist** status. |
| **About** | One short line describing the class. |
| Signed up / Spots left | Filled in automatically (grey columns). Don't type in them. |

Add a class: fill in a new row and tick it. It appears on the site within about 2 minutes (visitors' browsers keep the list for 2 minutes).

A sign-up takes a spot while its Status is New, Contacted, Scheduled or Active. Set it to **Done** or **Waitlist** to free the spot. To move someone off the waitlist, change their Status to **Contacted**.

## Sign-ups
Everything lands in the same sheet, each on its own tab: **Class sign-ups**, **Volunteers**, **Messages**. You also get an email for each one.

**Welcome emails:** everyone who signs up instantly gets a short email from your Gmail ("You're in: Math Help", or a waitlist version if the class is full; volunteers and contact messages get a thank-you). Replies come to you. To change the wording, edit `sendWelcome_` in `apps-script/Code.gs`; to turn them off, set `WELCOME_EMAILS = false`. Then deploy a new version. Gmail lets a free account send about 100 of these a day.

**Spam and duplicates:** the script only saves the fields each form really has (junk can't add columns to your sheet), ignores a repeat from the same email for the same thing within 10 minutes (double taps, refreshes; siblings in the same class still both save), and keeps saving entries even after Gmail's daily email limit is reached.

**FAQ:** the questions on the home page are plain text in the "Questions" section of `index.html`. If you change one, also change the matching text in the `FAQPage` block near the top of the file (Google shows it in search results).

**Replying to people:** the notification email you get for each sign-up has its Reply-To set to the family's email, so just press Reply.

Use the **Status** dropdown to track people: New → Contacted → Scheduled → Active → Done, plus **Waitlist** (each has its own colour). Use **Notes** for anything your team wants to remember; the website never shows it to anyone.

## Parent accounts
Parents can sign in with **Google** or **email + password** on `account.html` (header: "Sign in" / "My classes").

- **My classes** lists every class sign-up whose *Contact email* matches the parent's account email, with a friendly status: New/Contacted → "Spot saved", Scheduled → "Scheduled", Active → "In class", Waitlist → "Waitlist", Done → "Finished". Change the Status in the sheet and the parent sees it next time they look.
- Email accounts must click a verification link before they see anything, so nobody can see another family's classes by typing their email.
- When signed in, the sign-up form fills in the parent's name and email for them.
- Someone signed up with a different email? Change their *Contact email* in the sheet to their account email.
- Accounts are run by **Firebase Authentication** (project `pmtk-39402`, in the same Google account as the Apps Script). See or remove accounts at console.firebase.google.com → PMTK → Authentication → Users. Passwords never touch PMTK.
- The sign-in settings are in `js/config.js` (`firebase`). These values are public by design. What protects accounts is **Authentication → Settings → Authorized domains**: if the site ever moves to a new web address (e.g. your own domain), add it there or Google sign-in will stop working on it.

## How it's connected
- `apps-script/Code.gs` runs in Google Apps Script (project "PMTK sign-ups"). It receives sign-ups, serves the class list, and answers My classes after checking the parent's sign-in with Google.
- The web app link is in `js/config.js` as `sheets`.
- **If you change the script:** paste it in, save, pick `authorize` in the function menu and press **Run** once (approve if Google asks), then Deploy → Manage deployments → pencil icon → Version: **New version** → Deploy. The link stays the same.
- **Re-doing the sheet layout:** in Apps Script, pick `setupSheet` in the function menu and press **Run**. It rebuilds headers, dropdowns, checkboxes and formatting, keeps every real entry and class, and removes rows whose name starts with "TEST".

## Run locally
python3 -m http.server 4321 --directory .
Then open http://localhost:4321 (sign-in works on localhost).

## Publishing (GitHub Pages)
The site is published from the GitHub repo `JustKaoss/pmtk-website` (branch `main`, root folder) at https://justkaoss.github.io/pmtk-website/. Every push goes live in about a minute.

The full web address is written in a few places for search engines and link previews: `<link rel="canonical">` and `og:` tags in each page, `sitemap.xml` and `robots.txt`. If you move to your own domain, search for `justkaoss.github.io/pmtk-website/` and replace it.

**Updating a file:** when you change `css/styles.css` or a file in `js/`, bump its `?v=` number in the pages that load it, so visitors don't get the old copy.

## What's where
- `js/config.js`: email, Google Sheet link, sign-in settings
- `js/classes.js`: loads the classes from the sheet and draws the classes page, the home page cards and the sign-up class picker
- `js/account.js`: sign in, create account, password reset, My classes (account.html only)
- `js/globe.js`: the home page globe (three.js). Countries are in `PLACES` at the top; to add one, add its name and its centre's latitude/longitude, plus a route in `ROUTES`. Also update the "Countries" number and names in `index.html`.
- `js/main.js`: smooth scroll, reveal and count-up animations, forms, the multi-step sign-up, and the header "Sign in / My classes" link

**Home page numbers** ("1,000+ students", "3 countries", "$0") are plain text in the "Why we exist" section of `index.html`. To change the student count, edit both the `data-count` number and the text, e.g. `<b data-count="1500" data-suffix="+">1,500+</b>`.
- `css/styles.css`: all styling (colors and fonts are at the top)

**Privacy:** the sheet holds people's names and emails, some of them minors. Keep it private (don't share the link), only give access to teammates who need it, and delete entries you no longer need. The web app only lets people *send* entries, read the public class list, and (once signed in and verified) read their own sign-ups. `privacy.html` explains this to families in plain words; it isn't legal advice, so have someone check it if your school or region has extra rules.

**China:** Google is blocked in mainland China, so people there can't load the class list, sign in, or submit these forms. For students in China, use a form that works there (e.g. Tencent Wenjuan or Jinshuju) and link to it from the site.
