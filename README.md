# PMTK website

PMTK is a student-run nonprofit. Free classes, taught by student volunteers, for students in Canada and the United States.

Static site, no build step:
`index.html` (home), `classes.html`, `signup.html` (join a class), `volunteer.html`, `account.html` (parent sign-in + My classes), `privacy.html`, `404.html`, `certificate.html` (printable volunteer certificate).

PMTK runs **free small-group classes** online in four subjects: **English, French, Math and Science**. You set the class times in the Google Sheet; nobody needs to touch the code.

## Class times (the "Classes" tab)
Open the **PMTK sign-ups** sheet → **Classes** tab. **One row per class time.** A subject can have as many times as you like (e.g. two Math times).

| Column | What it does on the website |
|---|---|
| **Show on website** | Tick to show this time, untick to hide it. |
| **Subject** | English, French, Math or Science (dropdown). |
| **Repeats** | **Weekly** (every week on the same day as the first class) or **Once** (a single class). |
| **First class** | The date of the first class. |
| **Last class** | Weekly only. The date of the last class, or leave empty if it keeps going. |
| **Start time** / **End time** | e.g. 4:30 PM. In the sheet's time zone (File → Settings). Visitors see the time converted to their own time zone, so a family in Vancouver and one in New York each see their local time. |
| **Spots** | How many students fit. When it's full, the site says "Full · join the waitlist" and new sign-ups get the **Waitlist** status. |
| **Note** | Optional short line under the time, e.g. "No class Dec 21 – Jan 1". |
| **Tutor email** | The volunteer(s) teaching this time (their account email; comma between two). They see the class when they sign in. |
| **Meet link** | Filled in automatically: the class's Google Meet link, the same every week. Never shown on the public website (see "Google Meet" below). |
| **Lesson plan** | What to teach. Only the tutor(s) see it. |
| ID / Meet event ID / Signed up / Spots left | Filled in automatically (grey columns). Don't type in them. |

Add a time: fill in a new row and tick it. It appears on the site within about 2 minutes (visitors' browsers keep the list for 2 minutes). A row needs a Subject, First class and Start time to show. Times whose last class has passed hide themselves.

The website shows each time with a calendar date, e.g. "Tuesdays · 4:30–5:30 PM EST · Weekly · starts Tue, Dec 8, 2026 · 6 spots left". A subject with no times shows "New times coming soon", and families can still sign up.

**Families who are waiting:** the website promises them an email when a time opens. The script doesn't send it, you do. After you tick a new time, filter **Class sign-ups** for that subject and "No time picked yet", and email those families the sign-up link.

**Sign-up form:** families make a free account (or sign in), then pick a subject, write what the student needs help with (shown in the **Needs help with** column), pick a time (or "None of these times work"), then fill in the student and parent details. After signing up they can add the class dates to their calendar.

A sign-up takes a spot while its Status is New, Contacted, Scheduled or Active. Set it to **Done** or **Waitlist** to free the spot. To move someone off the waitlist, change their Status to **Contacted** and email them yourself (the script doesn't). Sign-ups with no time picked come in as **Waitlist** with Class time "No time picked yet".

## Sign-ups
Everything lands in the same sheet, each on its own tab: **Class sign-ups**, **Volunteers**, **Messages**. You also get an email for each one.

**Check first, then email (spam protection):** nothing is emailed automatically to a family, a volunteer or anyone who sends a message. You get a "to review" email for each new entry. Open the sheet and look at the row:
- Real? Tick **Approve** (for a volunteer: only after the interview). Their welcome email goes out right away from your Gmail ("You're in: Math with PMTK" with the class time, first class date in your time zone and theirs, and what they need help with; a waitlist or "no time picked yet" version; a thank-you for volunteers and messages). The **Welcome email** column then says "Sent Nov 27, 3:40 PM", and a New sign-up becomes Contacted. Ticking it again never sends twice; to resend, clear the Welcome email cell and tick Approve again.
- Spam or a troll? Set **Status** to **Spam**. Nothing is ever sent to them, they don't take a class spot, and they don't show anywhere (My classes, the Calendar). You can also just delete the row.
- If Approve can't send (no valid email, Gmail's daily limit of about 100), the Welcome email column says why.
- To change the wording, edit `sendWelcome_` in `apps-script/Code.gs`. To never send welcome emails, set `WELCOME_EMAILS = false`.
- Ticking Approve works because `setupSheet` installs an "on edit" trigger (`onApproveEdit`). If ticking stops sending, run `setupSheet` again.

**Where new entries go:** each new sign-up, application or message is written on the first empty row right under the last entry (column A, Submitted). Don't type anything in column A below your entries, or new ones will land under it.

**The Calendar tab** is redrawn automatically every 15 minutes and after edits, but only when what it shows has changed (redrawing takes about a minute, and free Google accounts get 90 minutes of automatic run time a day). Never type in it. If you did by mistake, run `rebuildCalendarNow` from the Apps Script editor.

**Spam and duplicates:** the script only saves the fields each form really has (junk can't add columns to your sheet) and ignores a repeat from the same email for the same thing within 10 minutes (double taps, refreshes; siblings in the same class still both save). The page then says that the first one is already here, and to email you to change something. It also keeps saving entries even after Gmail's daily email limit is reached.

**FAQ:** the questions on the home page are plain text in the "Questions" section of `index.html`. If you change one, also change the matching text in the `FAQPage` block near the top of the file (Google shows it in search results).

**Replying to people:** the notification email you get for each sign-up has its Reply-To set to the family's email, so just press Reply.

Use the **Status** dropdown to track people: New → Contacted → Scheduled → Active → Done, plus **Waitlist** and **Spam** (each has its own colour). Use **Notes** for anything your team wants to remember; the website never shows it to anyone.

## Google Meet
Classes run live on Google Meet (free group calls up to 60 minutes).

**The meeting is made for you.** Once a class time is ticked **Show on website**, the script creates a repeating event in your Google Calendar with a Google Meet (within the hour, or right away when you edit the Classes tab) and writes the link (like `https://meet.google.com/abc-defg-hij`) into **Meet link**. It's the same link every week. The event's ID goes in **Meet event ID**.

- **Who's invited:** the tutor(s) in **Tutor email** and every family whose sign-up you've **Approved** for that time (not waitlisted, not Spam). Approve a family later and they're added; mark one Spam and they're removed. Guests can't see each other's emails or invite anyone. Google sends no invite emails: the script emails the families (below), and you write to the tutor yourself.
- **Changes follow the sheet:** change the day, time or last class and the event moves, with the same link. Delete the event in Google Calendar and a new one (new link) is made on the next run.
- **Your own link instead?** Paste it (or just the code `abc-defg-hij`) into **Meet link** before ticking Show on website, and leave Meet event ID empty. The script then leaves that time alone and invites no one, so families "Ask to join" and you let them in.
- **A brand new meeting:** clear both Meet link and Meet event ID.
- Needs the **Google Calendar API** service in the Apps Script editor (Services, already added). Run `syncMeetingsNow` from the editor to make or update all meetings right away.

- **Families** only get it after you tick **Approve** on their sign-up (and they're not on the waitlist): it shows in their **My classes**, and the script emails it automatically about 2 days before their next class (checked every hour). The **Meet email** column on Class sign-ups shows when it went out; clear it to send again.
- **Tutors** always see it for the classes they teach, with a **Join on Google Meet** button.
- Invited families and tutors go **straight in** when they open the link signed in to the Google account for their invited email. Anyone signed in to a different Google account clicks "Ask to join", and you (the meeting's owner) let them in; with free Gmail accounts the tutor can't admit people. Only meet.google.com links are passed on, and the public website never shows them.
- Free Google accounts end group calls (3+ people) at 60 minutes, so keep classes to an hour or less.

## Volunteers and tutors
Volunteers make a free account before applying (same as families), so their account is matched to them. The website promises them a short interview: press Reply on the notification email to set it up. Tick **Approve** on their Volunteers row only after it, because that marks them approved in their account and sends their email.

To give a volunteer a class, put their account email in **Tutor email** on that class time's row, then email them yourself (the script only writes to families). When they sign in, their account shows **Classes you teach**: the schedule in their time zone, the Google Meet link, the **Lesson plan**, and each approved student's name, grade, confidence and what they need help with. Tutors never see parents' emails or phone numbers. An approved volunteer with no class yet sees "No class is assigned to you yet"; one you haven't approved sees "We're reviewing your application".

## Volunteer hours and certificates
After each class a volunteer teaches (anyone in that class time's **Tutor email**), the script adds a row to the **Volunteer hours** tab within the hour: date, volunteer name and email, subject, class, time and hours (from the class's start and end time).

- Check they really taught it, then tick **Verified**. The row gets a **Certificate no.** (PMTK-2026-001, -002…, numbered per year) and today's date as **Date issued**.
- The volunteer then sees that day in their account under **Volunteer hours**, with a **Certificate** button. It opens `certificate.html` with your PMTK Community Service certificate filled in: their name, the date, hours, role ("Volunteer Tutor, Math"), what they did, date issued and certificate number. They print it or save it as a PDF (US Letter, one page).
- Unticked days show "Waiting to be verified". Only the volunteer themself can open their certificates (they must be signed in).
- Fix the **Volunteer name** or **Hours** in the sheet if needed; the certificate always uses what's in the sheet. Unticking Verified hides the certificate but keeps its number.
- If someone asks you to confirm a certificate, look up its number in the Volunteer hours tab.
- The certificate's header and signature lines are set in `js/config.js` → `certificate` (organization line, address, phone, website, signer name and title). Leave one empty to leave it off (without a signer it says "PMTK Volunteer Program", under an empty line to sign by hand).

## Parent accounts
Parents can sign in with **Google** or **email + password** on `account.html` (header: "Sign in" / "My classes").

**An account is required to sign up for a class** (volunteers need one too; contact messages don't). `signup.html` first shows "First, a free account": Continue with Google (one tap), or Use my email (goes to `account.html`, which sends them straight back to the sign-up once their email is verified, keeping the subject and time they picked). The script checks the sign-in with Google before saving, and the class's Contact email is always the account's email, so nobody can sign up under someone else's email, and every class shows up in that parent's My classes. Sign-ups sent without a valid sign-in are refused.

- **My classes** lists every class sign-up whose *Contact email* matches the parent's account email, with the subject, the class time in their time zone, and a friendly status: New/Contacted → "Spot saved", Scheduled → "Scheduled", Active → "In class", Waitlist → "Waitlist" ("Waiting for a time" when they signed up without one), Done → "Finished". Change the Status in the sheet and the parent sees it next time they look.
- Email accounts must click a verification link before they see anything, so nobody can see another family's classes by typing their email.
- The sign-up form fills in the parent's name and locks the email to their account email.
- Accounts are run by **Firebase Authentication** (project `pmtk-39402`, in the same Google account as the Apps Script). See or remove accounts at console.firebase.google.com → PMTK → Authentication → Users. Passwords never touch PMTK.
- The sign-in settings are in `js/config.js` (`firebase`). These values are public by design. What protects accounts is **Authentication → Settings → Authorized domains**: if the site ever moves to a new web address (e.g. your own domain), add it there or Google sign-in will stop working on it.

## How it's connected
- `apps-script/Code.gs` runs in Google Apps Script (project "PMTK sign-ups"). The `apps-script` folder is not in the repository: it stays on the owner's Mac. It receives sign-ups, serves the class list, and answers My classes after checking the parent's sign-in with Google.
- The web app link is in `js/config.js` as `sheets`.
- **If you change the script:** paste it in, save, pick `authorize` in the function menu and press **Run** once (approve if Google asks), then Deploy → Manage deployments → pencil icon → Version: **New version** → Deploy. The link stays the same.
- **Re-doing the sheet layout:** in Apps Script, pick `setupSheet` in the function menu and press **Run**. It rebuilds headers, dropdowns, checkboxes and formatting, keeps every real entry and class time, and removes rows whose name starts with "TEST".
- **Adding a subject:** add it to `SUBJECTS` in both `apps-script/Code.gs` and `js/classes.js` (with a one-line description), deploy a new script version, and run `setupSheet` so the dropdown includes it. Then add its picture as `assets/still/<key>.webp`, a part for it in the classes chapter of `index.html`, and a checkbox in `volunteer.html`. Change "four subjects" in both places in `index.html`: the title of the classes chapter and the first goal. The live 3D needs it too: `js/world/book.js` has a cover and four fixed pages. Until a fifth is drawn there (its floor colour goes in `FLOOR`), the home page shows the science model beside the new subject.

## Run locally
python3 -m http.server 4321 --directory .
Then open http://localhost:4321 (sign-in works on localhost).

## Publishing (GitHub Pages)
The site is published from the GitHub repo `JustKaoss/pmtk-website` (branch `main`, root folder) at https://justkaoss.github.io/pmtk-website/. Every push goes live in about a minute.

The full web address is written in a few places for search engines and link previews: `<link rel="canonical">` and `og:` tags in each page, `sitemap.xml` and `robots.txt`. If you move to your own domain, search for `justkaoss.github.io/pmtk-website` (without a slash at the end) and replace it.

**Updating a file:** when you change `css/styles.css` or a file in `js/`, bump its `?v=` number in the pages that load it, so visitors don't get the old copy. For `js/home.js`, `js/page.js` and anything in `js/world/`, replace the old number everywhere at once: in all pages, in those two files and in the import lines inside `js/world/`. `js/email-check.js` is loaded by `js/account.js` and `js/signup-gate.js`: its number is in their first lines.

## What's where
- `js/config.js`: email, Google Sheet link, sign-in settings
- `js/classes.js`: the four subjects, loads the class times from the sheet, converts them to the visitor's time zone, and draws the schedule page, the next class of each subject on the home page, the sign-up subject + time steps and the calendar download
- `js/account.js`: sign in, create account, password reset, My classes, the tutor's own part (account.html only)
- `js/signup-gate.js`: "First, a free account" on the class sign-up and the volunteer form
- `js/email-check.js`: notices a school email address ("Is this a school email?"), because schools often block mail from outside. The well-known personal providers are listed at the top
- `js/certificate.js` and `css/certificate.css`: the volunteer certificate, on screen and on paper
- `js/main.js`: smooth scroll, header, forms, the multi-step sign-up, the "Turn motion off" switch in the footer, and the header "Sign in / My classes" link
- `js/motion.js`: page motion with GSAP (headlines that rise, sections that arrive, the questions, the footer). If GSAP can't load, the pages simply show.
- `js/home.js`: the home page story. The table `CH` at the top lists the six chapters, the 3D stage each one uses, its floor colours and where the model stands on wide and tall screens. The words are plain HTML in `index.html`.
- `js/page.js`: the small 3D scene on top of every inner page
- `js/world/`: the 3D models, all drawn in code (three.js, no model files). `gl.js` is the shared engine: brand colours (`COL`), light, shadows, camera, quality levels. Then one file per scene: `hero` (the headline), `book` (four subjects), `plan` (calendar, paper plane, house), `night` (1,000 dots, globe, $0), `cradle` (students pass it on), `ruler` (goals), `clock`, `award`, `steps`, `badge`, `lock` and `cups` (the inner pages).
- `js/vendor/`: GSAP, Lenis and three.js, kept here so nothing depends on another site
- `assets/still/`: a picture of every scene, shown when a device can't draw 3D or the visitor asks for less motion
- `css/styles.css`: all styling (colours and fonts are at the top)

## The 3D and the motion
The orange dot from the logo is a student, and it runs through the whole site.

- **Who sees what:** the live 3D shows when the browser has WebGL 2 on a graphics chip. Everyone else (older computers, "reduce motion" switched on, and on the home page a very small window, such as a page zoomed to 400%) gets the same page with still pictures. Quality steps down by itself if a device is slow, and back up when it has time again.
- **Motion switch:** the footer has "Turn motion off" / "Turn motion on". On Windows, "Animation effects" in Settings turns the calm version on; a small button then offers the full one.
- **For checking:** `?motion=1` full motion, `?motion=0` forget the choice, `?reduce=1` the calm version once, `?level=0` to `?level=3` a fixed 3D quality. The browser console says which version is running.
- **If you change a scene or its words**, make its still picture again too, so both versions match.

**Home page text:** goals, numbers and chapter lines are plain text in `index.html`. The number "1,000+" and "$0" are formed by the dots themselves; their places are in `js/world/dots.data.js`, so changing the figure means making that file again. The same figure stands in words in `index.html` ("Over a thousand students helped.").

**Privacy:** the sheet holds people's names and emails, some of them minors. Keep it private (don't share the link), only give access to teammates who need it, and delete entries you no longer need. The web app only lets people *send* entries, read the public class list, and (once signed in and verified) read their own sign-ups. `privacy.html` explains this to families in plain words; it isn't legal advice, so have someone check it if your school or region has extra rules.
