# WHS Student Profiles

A dashboard for Wangaratta High School that turns Compass exports into student profiles, cohort
summaries and leadership reports.

You give it two files — a **Chronicle behaviour export** and an **attendance export** — and it
builds whole-school, year-level, class and individual views from them. Everything happens inside
your browser. Student data is never uploaded anywhere.

There is nothing to install. Open `index.html` and you are running it.

---

## Contents

- [Who this is for](#who-this-is-for)
- [Getting your data out of Compass](#getting-your-data-out-of-compass)
- [Loading your files](#loading-your-files)
- [The nine views](#the-nine-views)
- [How the numbers are worked out](#how-the-numbers-are-worked-out)
- [Term and week filters](#term-and-week-filters)
- [Exports](#exports)
- [Saved tracking counters](#saved-tracking-counters)
- [Privacy and student data](#privacy-and-student-data)
- [Never save student files in this folder](#never-save-student-files-in-this-folder)
- [Running the app](#running-the-app)
- [Known limitations](#known-limitations)
- [For developers](#for-developers)
- [Changes by mrdavearms](#changes-by-mrdavearms)

---

## Who this is for

Two audiences, and the app tries to serve both:

- **Year level coordinators, wellbeing staff and school leadership** — who want to see which
  students need attention, how a cohort is tracking, and what to raise at a meeting.
- **Anyone case-managing an individual student** — who wants that student's history in one place
  rather than scrolling Compass.

You do not need both files. Load the behaviour file on its own and you get profiles, behaviour
summaries and trends. Load the attendance file on its own and you get attendance tiers and stats.
Load both and students are matched across the two by their student code, falling back to their
name.

---

## Getting your data out of Compass

These steps are also shown on the app's start screen. They are repeated here so you can read them
without opening the app.

### Behaviour file (Chronicle)

1. Compass → **Organisation** (the nine-dot menu) → **Chronicle**
2. **Chronicle Reports** → **Detailed Report**
3. Set **File Type** to **CSV** and choose your date range
4. Under **Templates**, include at least:
   - BEHAVIOUR – Disruptive
   - BEHAVIOUR – Unsafe
   - Positive Celebration
   - Positive Recognition
   - Student support group
   - Behaviour support plan
   - IEP
   - Parent communication
   - Left class without permission
   - Present / not present
   - Red out of class pass
5. Choose your students — a form group, a year level, or the whole school
6. Click **Generate Report**

The more templates you include, the more of the dashboard fills in. If you leave out the support
plan templates, for example, the compliance columns will show everyone as having nothing on file.

### Attendance file

1. Compass → **Organisation** (the nine-dot menu) → **Attendance**
2. Select the profile you want (for example Year 9, or 9A)
3. Open the **Attendance – BY Students** tab
4. Click **Export** on the right

---

## Loading your files

Use the two buttons in the left sidebar. Each one only accepts `.csv`.

The app checks that the file you picked looks like the kind it was expecting. If you put the
attendance file in the behaviour box by mistake — easily done, they are both CSVs — it will say so
rather than showing you a dashboard full of zeros. It will also tell you if any rows in the file
could not be read.

Reloading the page clears everything. Nothing is remembered between sessions except the manual
tracking counters described [below](#saved-tracking-counters).

---

## The nine views

Once your data is loaded, the tabs across the top switch between these. They all respect whatever
year level, class and time frame you have selected.

### Dashboard Summary
The whole-school snapshot. Total students, attendance rate and critical incident count, plus charts
breaking wandering, disruptive incidents and positive recognition down by year level. This is also
where the **Early Warning System** lives — two separate priority queues, one for attendance and one
for behaviour, listing the students most in need of a look.

### Action Centre
A single table of the students currently carrying the most risk in whatever scope you are viewing,
with their support-plan status alongside. Built for the conversation where you need to know who to
talk about and what is already in place for them. The **Weekly Executive Briefing** export button
sits here.

### Homeroom Leaderboard
Available when you have a year level selected. Compares every form group in that year against each
other — positives versus negatives, wandering spikes, and a table covering student numbers,
positive points, disruptions, unsafe logs, wandering logs and average attendance.

### Behavioural Analysis
The Tier 1–4 breakdown for disruptive and unsafe entries across the current scope, with each
student named in their band.

### Positive Recognition
The same tiering, but for positive entries. Useful as a counterweight — it shows which students are
being noticed for the right reasons, and which are not being noticed at all.

### Wandering Tiers
Tier 1–4 for out-of-class and wandering incidents. This tab also holds the **Operational Data
Collection** panel, where staff can manually count things Compass does not record. See
[Saved tracking counters](#saved-tracking-counters).

### Attendance Tiers
Students banded by attendance percentage. Also lists students with fewer than ten classes on their
timetable, who are usually enrolment anomalies rather than attendance problems.

### Suspension Tracker
Whole-school external suspension tracking — days by year level, a trend over time, and a registry
of students with their incident count, total days and most recent suspension date.

### Individual Profiles
One student at a time. Their support and compliance matrix (IEP, Student Support Group, Behaviour
Support Plan, Safety Plan, Modified Timetable, Parent Communication logs), a summary of their
entries, a heatmap of when incidents happen across the week, their disruptive and unsafe
breakdowns, wandering detail, suggested PBIS strategies, and their attendance profile.

---

## How the numbers are worked out

This section is the honest version. It is worth reading before you make a decision from a number on
screen.

### Where the categories come from

The app reads the Chronicle **template/category** on each entry and matches it against keywords:

| Counted as | Matches entries containing |
| ---------- | -------------------------- |
| Positive | "positive", "recognition", "celebration" |
| Unsafe | "unsafe", "danger", "fight", "hazard" |
| Disruptive | "disrupt", "interruption", "conduct" |
| Wandering | "wander", "left class without permission", "present in previous, not present now", and the Wanderers tag |

An entry is only ever counted once, and positive templates are checked first — so an entry matching
both a positive and a negative rule is treated as positive.

### Positive points

Not all positives weigh the same:

- **Positive Celebration** — 5 points
- **Positive Recognition** — 1 point

### The PBIS 4:1 gauge

On an individual profile, this compares positive entries against negative ones. The target is the
PBIS four-to-one rule: four positive interactions for every corrective one. The gauge shows the
ratio and whether it meets that target. If a student has no negative entries at all, it shows the
positive count rather than a ratio.

### Behaviour tiers (Behavioural Analysis, Positive Recognition, Wandering Tiers)

Tiers are worked out **within whatever scope you are viewing** — filter to a form group and the
tiers are relative to that form group, not the school.

| Band | Meaning |
| ---- | ------- |
| **Tier 4 (highest need)** | Up to ten students with the highest count. **A student with no recorded incidents is never placed here.** |
| **Tier 3 (above average)** | Above the group average |
| **Tier 2 (around average)** | Close to the group average |
| **Tier 1 (below average)** | Below the group average |

"Close to average" means within a quarter of a standard deviation, or half an incident, whichever is
wider — so small differences do not push students between bands.

Because Tier 4 caps at ten, a large cohort can contain students with high counts who sit in Tier 3.
Read Tier 4 as "the ten most affected in this view", not as an absolute threshold.

### Attendance tiers

These are fixed percentage bands, not relative to the group:

| Band | Attendance |
| ---- | ---------- |
| Tier 1 | Above 80% |
| Tier 2 | Above 60%, up to 80% |
| Tier 3 | Above 40%, up to 60% |
| Tier 4 | 40% or below |

### The Early Warning System

Two independent queues on the Dashboard Summary. Each student gets a risk badge.

**Attendance risk** is based on attendance percentage: below 85% is high, 85–91% is medium, above
that is low. Students above 91% are left off the board entirely as near-perfect.

**Behaviour risk** is based on a weighted score — each unsafe entry counts 3, each disruptive entry
1.5, each wandering entry 1. Two or more unsafe entries, or a score of 6 or more, is high risk.

The behaviour queue only includes students who actually have behaviour entries.

### Support plan compliance

The app counts Chronicle entries against ten template types to work out what a student has on file:
IEP, Student Support Group, Behaviour Support Plan, Safety Plan, mobile phone misdemeanour,
external suspension, internal suspension, adjustment, parent/carer communication, and modified
timetable.

**This is only as good as the templates you exported.** A student shown as having no IEP may simply
have had the IEP template left out of the report.

Support plan status deliberately ignores the term and week filter — it always reflects the whole
file, because "does this child have a Behaviour Support Plan" is not a question about last week.

---

## Term and week filters

The Term and Week selectors in the top bar narrow everything down to a slice of the year.

Three things to know, and the last two are traps:

1. **The filter applies to behaviour records only, not attendance.** Attendance figures come from a
   cumulative snapshot in the Compass export, so they cannot be sliced by week. The app shows a note
   on screen wherever this matters. If you have Term 2 Week 4 selected, the behaviour numbers are
   for that week and the attendance numbers are for the year.
2. **Always pick a Term before picking a Week.** A Week on its own does nothing — the selector will
   read "Week 3" while the dashboard quietly shows you the whole year. Being fixed.
3. **Term dates are set for 2026 only.** Loading data from a different year and then selecting a
   term filters *everything* out, so the cohort looks clean when in fact nothing matched. There is
   no warning yet. Being fixed. Until then, leave Term on "All Year" for non-2026 data.

Week 11 also only exists in Terms 2 and 4. Selecting it for Term 1 or 3 shows an empty dashboard.

---

## Exports

Four exports, all generated on your own machine. Nothing is sent anywhere.

| Export | Where | Formats |
| ------ | ----- | ------- |
| **Weekly Executive Briefing** | Action Centre | `.png`, `.doc`, and a styled email summary you can paste |
| **Action Briefs by year band** | Weekly Executive Briefing window | `.png` per year band (7–8, 9–10, 11–12) and per individual year |
| **Snapshot for Staff Bulletin** | Dashboard toolbar | `.png`, `.doc` |
| **Weekly Positive Champions** | Dashboard toolbar | Copyable text |

### Please read this bit

**The briefing exports name individual students and list which support plans they do not have.** A
file called `Action_Brief_Year_9.png` sitting in a Downloads folder contains children's names
alongside suspension counts and gaps in their documentation. That is sensitive information about
identified children, and it should be stored and shared according to your school's records policy —
not left on a shared desktop or emailed casually.

The "copy" buttons put the same content on your system clipboard. On Windows, clipboard history
(`Win+V`) can retain it, so clear it on a shared machine.

---

## Saved tracking counters

The **Wandering Tiers** tab has an Operational Data Collection panel with manual counters for things
Compass does not log — attendance, engagement, and wandering categories such as "present in previous
class, not present now" and "left class without permission".

These counters are saved **in this browser**, per student, and they persist across reloads and
across sessions. The uploaded CSV files are *not* saved — only these manual counts.

On a shared staff computer this matters. Use the **Clear saved tracking data** button in the sidebar
before you hand the machine over. It works whether or not you have a file loaded.

---

## Privacy and student data

**Your student data is never uploaded or transmitted.** There is no server, no account, no database
and no analytics. The CSV files you load are read into the browser's memory, used to draw the
dashboards, and discarded when you close or reload the page.

To be precise about one thing: the *page itself* does load some pieces from the internet — the fonts
from Google, and the charting library from a public code CDN. Those are requests for the page's own
furniture and **carry no student information**. If the school network blocks them, the app still
works; you just lose the charts, and the rest of the profile renders normally.

The only thing written to disk is the manual tracking counters described above.

---

## Never save student files in this folder

**This folder is a public code repository.** Anything saved here can end up published on the
internet.

Do not save Compass exports, generated briefings, screenshots or any other student file inside it.
Keep them in your school OneDrive or network drive.

The repository is configured to ignore `.csv`, `.xlsx`, `.doc`, `.png`, `.pdf` and the generated
`Action_Brief_*` and `Weekly_*` files as a safety net — but the safety net is not the plan. Keep
student data out of the folder.

---

## Running the app

1. Download or clone this folder.
2. Open `index.html` in a browser. Chrome and Edge are both fine.
3. Load your CSV files from the sidebar.

No installation, no build step, no server, and no internet connection needed for your data. Once the
fonts and chart library have been cached, it works offline.

---

## Known limitations

An honest list of what is not right yet, so you are not caught out. These are being worked through.

- **Very low attendance percentages can display incorrectly.** A student on around 1% attendance may
  be shown as near-perfect and left off the Early Warning board. Under review — waiting on
  confirmation of the exact export format.
- **Wording in a note can affect classification.** Behaviour classification currently reads the free
  text of an entry as well as its category, so an incident whose note happens to contain a word like
  "recognition" can be counted as a positive. A fix to read the category only is planned.
- **Unexcused period counts may include approved absence.** Where the export does not state
  unexcused periods, the figure is currently estimated from the attendance rate, which includes
  approved leave. Treat that column as indicative.
- **Suspension lengths written as words are under-counted.** A suspension recorded as "3 days"
  rather than a plain number may be counted as one day.
- **Term dates are 2026 only**, have not yet been confirmed against the Department's published
  calendar, and there is no warning when your data falls outside them — a term filter on
  non-2026 data silently empties the dashboard.
- **Choosing a Week without a Term does nothing**, while still displaying the week you chose.
- **Some totals differ between tabs.** The tier pyramids and the Action Centre count "unsafe" and
  "wandering" slightly differently. Being consolidated.

If a number looks wrong, it may well be. Please say so rather than working around it.

---

## For developers

### Layout

| File | Lines | What it holds |
| ---- | ----- | ------------- |
| `index.html` | ~660 | All markup, plus one inline `<style>` block |
| `app.js` | ~10,000 | The entire application, in a single IIFE |
| `styles.css` | ~3,700 | Everything else |

### Constraints

- **No build step, no bundler, no package manager, no ES modules.** The app must run by opening
  `index.html` directly from the filesystem. Anything requiring a build breaks that.
- **One runtime dependency** — Chart.js, loaded from a CDN. `html2canvas` is fetched on demand for
  image exports. If either is unavailable the app degrades rather than failing.
- **No automated tests.** Changes are verified by loading fabricated CSVs into the real app and
  checking the rendered output. Never use real student data for this.
- Style is ES5-flavoured in places, but arrow functions, template literals and `const`/`let` are all
  used throughout. Match the surrounding code.

### Things that will catch you out

- `app.js` is one closure. Almost every function depends on the DOM element constants and mutable
  state declared at the top, so functions cannot simply be moved to another file.
- Students are keyed on their **Display Code** where present, falling back to a normalised name. Do
  not key on a column merely because its name contains "id" — the parent ID column is shared between
  siblings, and keying on it merges them into one student.
- The CSV parser tracks quote state across newlines. Chronicle notes routinely contain line breaks
  and are destroyed by any line-at-a-time parsing.
- `escapeHtml` escapes quotes as well as angle brackets, because its output is used inside HTML
  attributes as well as in text.

### Contributing

Branch from `main`, keep each change small and single-purpose, and open a pull request. Add an entry
to [Changes by mrdavearms](#changes-by-mrdavearms) in the same pull request describing what changed
and why in plain English — that section is how non-developers follow what is happening.

---

## Changes by mrdavearms

### Rewrite the README
The README still described an earlier version of this app — a general-purpose tool that read any CSV
and had no fixed categories. That stopped being true a long time ago. It now documents what the app
actually does: where to get the Compass files, what each of the nine views is for, how the tiers and
risk ratings are calculated, what the exports contain and how to handle them, and what is known to
still be wrong. Nothing about the app itself changed.

### Say something when the wrong file is uploaded
Selecting the attendance file in the behaviour box — or the other way round — reported
success and then showed a dashboard with no incidents on it, which looks exactly like a
school with no behaviour records. The app now checks that the file has the columns it
expects and says so plainly if it does not. It also tells you when rows in a file could
not be read, instead of skipping them quietly.

### Make "clear saved tracking data" reachable, and quieten the debug output
The wandering, attendance and engagement counters are saved in this browser and stay there
indefinitely. The button to clear them was only reachable after loading a file, switching
to the Wandering Tiers view and picking a student — so anyone wanting to wipe a shared
staff computer before handing it over could not get to it at all. There is now a clear
button in the sidebar that always works. Leftover debugging output that printed on every
upload has been removed, and two internal warnings no longer include student names.

### Keep student profiles working when the charting library is blocked
The charts are loaded from an internet address. If a school network blocks it, the app
used to stop building the student profile part way through, so the heatmap, PBIS
strategies, attendance and wandering sections never appeared and nothing explained why.
The profile now renders in full and only the charts are missing. Also fixed: the export
window left a keyboard shortcut listening after it was closed with the X button, adding
another one every time it was opened.

### Stop the top tabs being cut off in a smaller window
The row of nine tabs across the top could not fit on one line in anything narrower than a
wide desktop, and it neither wrapped nor scrolled — so the tabs on the right, including
"Individual Profiles", were simply cut off and could not be clicked. They now wrap onto a
second line. A related fix: the main panel reserved a fixed amount of space for the header
that did not match the real header height, which forced a scrollbar onto every page even
when there was nothing to scroll.

### Read dates correctly after a file has been opened in Excel
Opening a Compass export in Excel and saving it changes how dates are written — for
example "12/03/2026, 9:15". The app did not recognise that form and fell back to reading
it month-first, so an incident from 12 March was filed as 3 December: the wrong term, the
wrong week, and missing from any filtered view. Those formats are now read day-first, and
impossible dates such as a thirteenth month are rejected instead of quietly rolling over
into the following year. Separately, an entry with a date but no time used to be recorded
as happening at 9am, which made the first session of the day look busier than it really
was; those entries now appear in the "no time recorded" row instead.

### Handle quotes and apostrophes in names and categories
Text taken from the CSV was made safe for display, but not for the pop-up tooltips on the
incident heatmap. A Chronicle category or a name containing a quotation mark could
therefore break the tooltip and, in the worst case, add markup to the page that was never
meant to be there. All values are now escaped consistently wherever they are used, using
one shared helper instead of three slightly different ones. Names with apostrophes, such
as O'Brien, display correctly.

### Keep students with no incidents out of Tier 4
Tier 4 was filled by taking the ten students with the highest count, whatever that count
was. In a form group of ten or fewer that meant every student in the class was shown in
the highest-need band — including students with no recorded incidents at all. Tier 4 now
only includes students who actually have incidents, and the band is labelled "highest
need" rather than "top 10" since it will often hold fewer than ten. Tier counts will
change, and most class-level views will show far fewer Tier 4 students than before.

### Identify students by their own code, not a shared parent ID
The app worked out which record belonged to which student by looking for a column whose
name contained "id". In a Chronicle export the first such column is the parent ID — which
brothers and sisters at the school share. Two siblings were therefore treated as one
student: one of them disappeared from the student list entirely, and the other's profile
showed their sibling's incidents under the wrong name, year level and form group. The app
now uses the student's own Display Code, and warns rather than merging if two different
names ever share an identifier. If you have drawn conclusions about a student who has a
sibling at the school, please re-check them against a fresh load.

### Keep multi-line notes intact when reading a CSV
When a teacher wrote an incident note across more than one line, the file reader treated
each line as a separate record. The note was cut off at the first line break, and every
column after it — including who logged the entry and its Chronicle ID — was silently
emptied. In some files the leftover text even appeared as an extra "student" in the list.
The reader now understands that a quoted note can span several lines, so the full note and
the rest of the row are kept. Existing files will now show more complete notes than before.

### Stop generated reports being committed by accident
The app exports briefings as `.png` and `.doc` files, and those images contain student
names, suspension counts and which support plans a student is missing. The repository
ignored spreadsheets and Word files but not images, so a report saved into this folder
could have been published to a public repository without anyone noticing. Images and PDFs
are now ignored too. Nothing had been committed — this is prevention, not a clean-up.
