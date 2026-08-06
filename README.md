# WHS Student Profiles

Upload **any** CSV file. The program **reads the file only** — it does not use fixed categories or keywords. It infers columns and values from your CSV, builds a profile and graphs from that, so staff can search students and case manage with full context.

## How it works

1. **Upload a CSV** – First row = headers. One column is used as the student name (first column, or a header containing "name" / "student" / "learner").
2. **Schema from your data** – The app looks at your columns and values:
   - **Date column**: A header like "date" / "time" / "when", or a column where most values look like dates.
   - **Categorical columns**: Columns with a small number of distinct text values (e.g. type, outcome, category). Used for bar charts and grouping.
   - **Primary category**: One categorical column (e.g. "Type", "Category", "Behaviour") is used to group records into cards. If none is obvious, the first suitable column is used.
3. **Search a student** – Type the student’s name and click to open their profile.
4. **Profile (built from your CSV)**:
   - **Summary charts** – Bar charts using **your column names and values** (no fixed list). One chart per chosen categorical column.
   - **By [column]** – Records grouped by the primary category’s **actual values**. Each card shows the full row (every column) for that group.
   - **Trend over time** – Record count by time period, if a date-like column was found.
   - **All records** – Full table with **every column** from your CSV for case management.

Different CSVs produce different profiles: different columns, different chart labels, and different groupings — all from the file you upload.

## CSV format

- **First row** = headers (column names).
- **Student column** – First column, or a header containing "name", "student", "learner", or "pupil". Rows with the same value here are treated as one student.
- **Any other columns** – All are kept and shown in the profile.

### WHS Chronicle-style CSV (example columns)

The app recognises CSVs that use columns like:

- **Form Group**, **Student Name**, **Display Code**, **Gender**, **Year Level**, **House**, **King**, **Campus**
- **ChronicleItemTypeTextBox** – used for grouping and bar charts (chronicle type)
- **RecordedTimeStamp**, **OccuredTimestamp** – used for trend over time and sorting
- **ParentId**, **Overview**, **Details**, **Original Publisher**, **Rating**, **EntryId**, **GroupAcitvity Name**

All of these are included in the breakdown cards and the "All records" table. The program picks **Student Name** as the student, **RecordedTimeStamp** or **OccuredTimestamp** as the date, and **ChronicleItemTypeTextBox** as the main category for charts and grouping. Other columns are still detected automatically if your file uses different names.

## How to run

1. Open the folder `whs-student-profiles`.
2. Open `index.html` in a browser.
3. Upload a CSV, then search and select a student to view their profile and trends.

Data stays in your browser and is not sent elsewhere.

## Changes by mrdavearms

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
