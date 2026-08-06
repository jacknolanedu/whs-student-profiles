/**
 * WHS Student Profiles - Data-driven: reads CSV, infers structure, builds profile from the file only.
 * No fixed categories; charts and sections use the CSV's own columns and values.
 */

let schoolState = {
  allStudents: [],
  currentScope: { level: "school", year: null, class: null, studentId: null },
  timeFrame: { term: "", week: "" },
};

/** Pre-indexed lookups rebuilt on each CSV sync — O(1) student/year/class access. */
window.studentMap = Object.create(null);
window.yearGroupMap = Object.create(null);
window.classGroupMap = Object.create(null);
window.studentNameMap = Object.create(null);
/** Unfiltered Chronicle history for document-compliance lookups (IEP/BSP/Safety/SSG/Parent). */
window.masterGlobalDataset = [];
window.masterStudentHistoryMap = null;

/** Optional hook — set by app bootstrap to slice entries by term/week. */
let activeDataTimeframeFilter = null;
/** Optional hook — ensures parsed tracking properties exist on active view records. */
let normalizeActiveStudentRecord = null;

/** Short debounce for search/filter/resize handlers (150–200ms). */
function debounce(fn, waitMs) {
  let timer = null;
  const wait = waitMs == null ? 175 : waitMs;
  return function debounced() {
    const ctx = this;
    const args = arguments;
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () {
      timer = null;
      fn.apply(ctx, args);
    }, wait);
  };
}

function getActiveData() {
  let data = schoolState.allStudents;
  const scope = schoolState.currentScope;
  if (scope.level === "year") {
    const yearKey = String(scope.year);
    data = (window.yearGroupMap && window.yearGroupMap[yearKey])
      ? window.yearGroupMap[yearKey].slice()
      : data.filter((s) => String(s.yearLevel || s.year || "") === yearKey);
  } else if (scope.level === "class") {
    const classKey = String(scope.class);
    data = (window.classGroupMap && window.classGroupMap[classKey])
      ? window.classGroupMap[classKey].slice()
      : data.filter((s) => String(s.classGroup || s.class || s.formGroup || "") === classKey);
  } else if (scope.level === "student") {
    const studentKey = String(scope.studentId);
    const hit = (window.studentMap && window.studentMap[studentKey])
      || (window.studentNameMap && window.studentNameMap[studentKey]);
    data = hit
      ? [hit]
      : data.filter((s) => String(s.id || s.studentId || s.name || "") === studentKey);
  }
  if (activeDataTimeframeFilter) {
    data = activeDataTimeframeFilter(data);
  }
  if (normalizeActiveStudentRecord) {
    data = data.map((student) => normalizeActiveStudentRecord(student));
  }
  return data;
}

(function () {
  const fileInputBehaviour = document.getElementById("file-input-behaviour");
  const uploadZoneBehaviour = document.getElementById("upload-zone-behaviour");
  const uploadStatusBehaviour = document.getElementById("upload-status-behaviour");
  const fileInputAttendance = document.getElementById("file-input-attendance");
  const uploadZoneAttendance = document.getElementById("upload-zone-attendance");
  const uploadStatusAttendance = document.getElementById("upload-status-attendance");
  const searchInput = document.getElementById("search");
  const studentListEl = document.getElementById("student-list");
  const profilePlaceholder = document.getElementById("profile-placeholder");
  const landingPageView = document.getElementById("landing-page-view");
  const landingYearSelect = document.getElementById("landing-select-year") || document.getElementById("landing-year-select");
  const landingClassSelect = document.getElementById("landing-select-class") || document.getElementById("landing-class-select");
  const profileCard = document.getElementById("profile-card");
  const profileAvatar = document.getElementById("profile-avatar");
  const profileName = document.getElementById("profile-name");
  const profileSubtitle = document.getElementById("profile-subtitle");
  const chartsContainer = document.getElementById("charts-container");
  const disruptiveSection = document.getElementById("disruptive-section");
  const disruptiveContainer = document.getElementById("disruptive-container");
  const unsafeSection = document.getElementById("unsafe-section");
  const unsafeContainer = document.getElementById("unsafe-container");
  const heatmapSection = document.getElementById("heatmap-section");
  const heatmapEl = document.getElementById("heatmap-container");
  const viewToggle = document.getElementById("view-toggle");
  const viewDashboardBtn = document.getElementById("view-dashboard");
  const viewActionCentreBtn = document.getElementById("view-action-centre");
  const viewHomeroomComparisonBtn = document.getElementById("view-homeroom-comparison");
  const viewIndividualBtn = document.getElementById("view-individual") || viewDashboardBtn;
  const viewBehaviourBtn = document.getElementById("view-behaviour");
  const viewPositiveBtn = document.getElementById("view-positive");
  const viewWanderingBtn = document.getElementById("view-wandering");
  const viewAttendanceBtn = document.getElementById("view-attendance");
  const viewSuspensionsHubBtn = document.getElementById("view-suspensions-hub");
  const viewPbisBtn = document.getElementById("view-pbis");
  const groupSummaryPbisEl = document.getElementById("group-summary-pbis");
  const groupSummaryBehaviourEl = document.getElementById("group-summary-behaviour");
  const groupSummaryPositiveEl = document.getElementById("group-summary-positive");
  const groupSummaryWanderingEl = document.getElementById("group-summary-wandering");
  const groupSummaryAttendanceEl = document.getElementById("group-summary-attendance");
  const homeroomComparisonView = document.getElementById("homeroom-comparison-view");
  const actionCentreView = document.getElementById("action-centre-view");
  const actionCentreHost = document.getElementById("action-centre-host");
  const executiveBriefingExportBtn = document.getElementById("btn-export-executive-briefing");
  const executiveBriefingPrintRoot = document.getElementById("executive-briefing-print-root");
  const suspensionsHubView = document.getElementById("suspensions-hub-view");
  const chartSuspensionsByYearCanvas = document.getElementById("chart-suspensions-by-year");
  const chartSuspensionsTrendCanvas = document.getElementById("chart-suspensions-trend");
  const suspensionsMatrixTableBody = document.querySelector("#suspensions-matrix-table tbody");
  const studIepStatusEl = document.getElementById("stud-iep-status");
  const studBspStatusEl = document.getElementById("stud-bsp-status");
  const studSafetyStatusEl = document.getElementById("stud-safety-status");
  const studTimetableStatusEl = document.getElementById("stud-timetable-status");
  const studCommsCountEl = document.getElementById("stud-comms-count");
  const chartHomeroomBalanceCanvas = document.getElementById("chart-homeroom-balance");
  const chartHomeroomWanderingCanvas = document.getElementById("chart-homeroom-wandering");
  const homeroomMatrixTableBody = document.querySelector("#homeroom-matrix-table tbody");
  const groupSummaryStatsBehaviourEl = document.getElementById("group-summary-stats-behaviour");
  const groupSummaryStatsPositiveEl = document.getElementById("group-summary-stats-positive");
  const groupSummaryStatsWanderingEl = document.getElementById("group-summary-stats-wandering");
  const groupSummaryStatsAttendanceEl = document.getElementById("group-summary-stats-attendance");
  const tierPyramidsBehaviourEl = document.getElementById("tier-pyramids-behaviour");
  const tierPyramidsPositiveEl = document.getElementById("tier-pyramids-positive");
  const tierPyramidsWanderingEl = document.getElementById("tier-pyramids-wandering");
  const tierPyramidsAttendanceEl = document.getElementById("tier-pyramids-attendance");
  const attendanceSection = document.getElementById("attendance-section");
  const attendanceContainer = document.getElementById("attendance-container");
  const behaviourSummarySection = document.getElementById("behaviour-summary-section");
  const noBehaviourMsg = document.getElementById("no-behaviour-msg");
  const studentPbisSection = document.getElementById("student-pbis-section");
  const studentPbisContainer = document.getElementById("student-pbis-container");
  const pbisTop3El = document.getElementById("pbis-top-3-disruptive");
  const pbisStrategiesByBehaviourEl = document.getElementById("pbis-strategies-by-behaviour");
  // These elements were previously used for a student-profile PBIS section.
  // They may be null depending on the current HTML layout.
  const pbisStrategiesSection = document.getElementById("pbis-strategies-section");
  const pbisStrategiesContainer = document.getElementById("pbis-strategies-container");
  const pbisStrategiesNote = document.getElementById("pbis-strategies-note");
  const macroDashboardView = document.getElementById("macro-dashboard-view");
  const macroDashboardTitle = document.getElementById("macro-dashboard-title");
  const macroChartCanvas = document.getElementById("macro-chart");
  const macroAttendanceCanvas = document.getElementById("macro-attendance-trends-canvas");
  const macroWanderingCanvas = document.getElementById("macro-wandering-timeline-canvas");
  const chartWanderingByYearCanvas = document.getElementById("chart-wandering-by-year");
  const chartDisruptiveByYearCanvas = document.getElementById("chart-disruptive-by-year");
  const chartPositiveByYearCanvas = document.getElementById("chart-positive-by-year");
  const macroYearInsightsSection = document.querySelector(".macro-year-insights");
  const themeBreakdownSection = document.querySelector(".theme-breakdown-section");
  const macroUnsafeThemesContainer = document.querySelector("#macro-unsafe-themes .theme-list-container");
  const macroDisruptiveThemesContainer = document.querySelector("#macro-disruptive-themes .theme-list-container");
  const studentUnsafeThemesContainer = document.getElementById("student-unsafe-themes-container");
  const studentDisruptiveThemesContainer = document.getElementById("student-disruptive-themes-container");
  const ewsAttendanceHost = document.getElementById("ews-attendance-table-host");
  const ewsBehaviourHost = document.getElementById("ews-behaviour-table-host");
  const pbisRatioGaugeEl = document.getElementById("pbis-ratio-gauge");
  const pbisRatioGaugeValue = document.getElementById("pbis-ratio-gauge-value");
  const pbisRatioGaugeHint = document.getElementById("pbis-ratio-gauge-hint");
  const wanderingSection = document.getElementById("wandering-section");
  const wanderingContainer = document.getElementById("wandering-container");
  const studentAbsenceDowCanvas = document.getElementById("student-absence-dow-chart");
  const studentWanderingTimelineCanvas = document.getElementById("student-wandering-timeline-chart");
  const kpiTotalStudents = document.getElementById("kpi-total-students");
  const kpiAttendanceRate = document.getElementById("kpi-attendance-rate");
  const kpiCriticalIncidents = document.getElementById("kpi-critical-incidents");
  const scopeBreadcrumbs = document.getElementById("breadcrumbs") || document.getElementById("scope-breadcrumbs");
  const navHomeBtn = document.getElementById("nav-home-btn");
  const yearSelect = document.getElementById("select-year-level") || document.getElementById("year-select");
  const classSelect = document.getElementById("select-class") || document.getElementById("class-select");
  const termSelect = document.getElementById("select-term");
  const weekSelect = document.getElementById("select-week");
  const operationalDataSection = document.getElementById("operational-data-section");
  const operationalDataTablist = document.getElementById("operational-data-tablist");
  const operationalTabPanels = document.getElementById("operational-tab-panels");
  const btnOperationalStartOver = document.getElementById("btn-operational-start-over");
  const btnClearTrackingData = document.getElementById("btn-clear-tracking-data");
  const attendanceTierMatrixEl = document.getElementById("attendance-tier-matrix");
  const engagementTierMatrixEl = document.getElementById("engagement-tier-matrix");
  const wanderingTierMatrixEl = document.getElementById("wandering-tier-matrix");

  const OPERATIONAL_DATA_STORAGE_KEY = "whs-student-profiles-operational-data-v1";
  const OPERATIONAL_TIER_COUNT = 4;
  const OPERATIONAL_TRACKING_DOMAINS = ["attendance", "engagement", "wandering"];
  const WANDERING_COMPLIANCE_STATE_KEYS = ["wanderingMissingNow", "wanderingLeftClass"];
  const SUMMARY_SUPPORT_CHART_LABELS = [
    "Class Pass",
    "Phone Log",
    "Carer / Student Communication",
    "Positives",
  ];
  const SUMMARY_BEHAVIOR_CHART_LABELS = [
    "Behaviour",
    "Behaviour Support",
    "Wandering (Total)",
    "Wandering (Prev Class)",
    "Wandering (No Perm)",
  ];
  const OVERALL_SUMMARY_STUDENT_BAR_COLOR = "#2e7d32";
  const OVERALL_SUMMARY_STUDENT_LABEL_COLOR = "#1b5e20";
  const BEHAVIOR_SUMMARY_STUDENT_BAR_COLOR = "#E53E3E";
  const BEHAVIOR_SUMMARY_STUDENT_BORDER_COLOR = "#C53030";
  const BEHAVIOR_SUMMARY_STUDENT_LABEL_COLOR = "#742A2A";
  const OVERALL_SUMMARY_AVERAGE_LABEL_COLOR = "#5c5c5c";
  const WANDERING_SUMMARY_CHART_METRICS = [
    {
      key: "wanderingMissingNow",
      chartLabel: "Wandering (Prev Class)",
      tooltipLabel: "Present in previous class, not present now",
    },
    {
      key: "wanderingLeftClass",
      chartLabel: "Wandering (No Perm)",
      tooltipLabel: "Left class without permission",
    },
  ];
  /**
   * Chronicle template category rules — exact titles (case-insensitive) plus fallback substrings.
   * Used by Action Centre, Weekly Executive Briefing, and CSV audit totals.
   */
  const CHRONICLE_TEMPLATE_CATEGORY_RULES = {
    iep: {
      exact: [
        "WHS Individual Education Plan",
        "WHS Individual Education Plan (DOCUMENT UPLOAD)",
      ],
      contains: ["iep"],
    },
    ssg: {
      exact: [
        "Student Support Group (SSG)",
        "Student Support Group (Version 2)",
      ],
      contains: ["ssg"],
    },
    bsp: {
      exact: [
        "WHS Behaviour Support Plan",
        "WHS Behaviour Support Plan (DOCUMENT UPLOAD)",
      ],
      contains: ["bsp"],
    },
    safetyPlan: {
      exact: ["WHS Behaviour Safety Plan"],
      contains: ["safety plan"],
    },
    phoneMisdemeanor: {
      exact: ["Mobile Phone Misdemeanor"],
      contains: ["phone misdemeanor"],
    },
    externalSuspension: {
      exact: ["External Suspension", "Out of School Suspension"],
      contains: ["external suspension"],
    },
    internalSuspension: {
      exact: ["Internal Suspension", "In School Suspension"],
      contains: ["internal suspension"],
    },
    adjustment: {
      exact: ["NCCD Adjustment", "Educational Adjustment", "Classroom Adjustment", "Adjustment"],
      contains: ["adjustment"],
    },
    parentComms: {
      exact: ["Parent / Carer / Student Communication"],
      contains: ["parent / carer"],
    },
    modifiedTimetable: {
      exact: ["WHS Modified Timetable"],
      contains: [],
    },
  };
  /** @deprecated Prefer CHRONICLE_TEMPLATE_CATEGORY_RULES — kept as exact-title mirror for legacy callers. */
  const CHRONICLE_INTERVENTION_TEMPLATE_TITLES = Object.keys(CHRONICLE_TEMPLATE_CATEGORY_RULES).reduce((acc, key) => {
    acc[key] = CHRONICLE_TEMPLATE_CATEGORY_RULES[key].exact.slice();
    return acc;
  }, {});
  const CHRONICLE_TEMPLATE_COUNT_KEYS = [
    "iep",
    "ssg",
    "bsp",
    "safetyPlan",
    "phoneMisdemeanor",
    "externalSuspension",
    "internalSuspension",
    "adjustment",
    "parentComms",
    "modifiedTimetable",
  ];

  function createEmptyTemplateCounts() {
    return CHRONICLE_TEMPLATE_COUNT_KEYS.reduce((acc, key) => {
      acc[key] = 0;
      return acc;
    }, {});
  }

  /** School-wide hard counts last computed from Chronicle CSV (Executive Briefing + audit log). */
  let schoolChronicleTemplateCounts = createEmptyTemplateCounts();
  const OPERATIONAL_TRACKING_CONFIG = {
    attendance: {
      label: "Attendance Tracking",
      tierKeyPrefix: "attendanceTier",
      tiers: [
        { tier: 1, desc: "Late to class or missed roll (< 5 minutes)." },
        { tier: 2, desc: "Partial-period unexplained absence (5–15 minutes, on school grounds)." },
        { tier: 3, desc: "Extended unexplained absence (> 15 minutes) or repeated partial absences." },
        { tier: 4, desc: "Left school grounds without authorization or chronic unexplained absence." },
      ],
    },
    engagement: {
      label: "Engagement Tracking",
      tierKeyPrefix: "engagementTier",
      tiers: [
        { tier: 1, desc: "Brief off-task or passive disengagement; responds to cueing." },
        { tier: 2, desc: "Sustained off-task or low participation; needs redirection." },
        { tier: 3, desc: "Refusal to participate or withdrawn for an extended period." },
        { tier: 4, desc: "Complete disengagement; requires removal or intensive support." },
      ],
    },
    wandering: {
      label: "Wandering Tracking",
      tierKeyPrefix: "wanderingTier",
      metrics: [
        { key: "wanderingMissingNow", label: "Category A", desc: "Present in previous class, not present now", bandClass: "tier-1" },
        { key: "wanderingLeftClass", label: "Category B", desc: "Left class without permission", bandClass: "tier-2" },
      ],
      tiers: [],
    },
  };
  let activeOperationalTab = "wandering";
  let operationalTierMatricesRendered = false;
  let supportMetricsChartInstance = null;
  let behaviorMetricsChartInstance = null;

  let macroChartInstance = null;
  let macroAttendanceChartInstance = null;
  let macroWanderingChartInstance = null;
  let forensicChartInstances = [];
  let schoolMacroChartInstances = [];
  let homeroomChartInstances = [];
  let suspensionsChartInstances = [];

  const COMPASS_COLUMN_CANDIDATES = {
    // "display code" is Chronicle's per-student identifier. A bare "id" is NOT listed
    // here on purpose: it substring-matches "ParentId", which siblings share, and that
    // merged siblings into a single profile.
    studentId: ["display code", "displaycode", "student id", "studentid", "student code", "studentcode"],
    yearLevel: ["year level", "year", "yearlevel"],
    classGroup: ["form", "class group", "class", "home group", "form group", "homeroom"],
  };

  let behaviourData = { studentsByName: [], schema: null };
  let attendanceData = { studentsByName: [], schema: null };
  /** Definitive registry: one unique student per key (from attendance summary export). */
  let masterStudentDirectory = new Map();
  /** Unfiltered per-student Chronicle history + precomputed document compliance (all terms). */
  let masterStudentHistoryMap = new Map();
  let cohortAverages = null; // From behaviour data only.
  let currentView = "dashboard";
  let selectedStudent = null;
  /** @type {'guide' | 'landing' | 'dashboard'} */
  let layoutPhase = "guide";
  let rosterBrowseMode = false;
  let chartInstances = [];

  /**
   * Destroy any Chart.js instance bound to a canvas before re-creating.
   * Prevents memory leaks and canvas slowdowns on Snapshot / Behaviour tabs.
   */
  function destroyChartOnCanvas(canvasOrCtx) {
    if (!canvasOrCtx || typeof Chart === "undefined") return;
    const canvas = canvasOrCtx.canvas || canvasOrCtx;
    try {
      if (typeof Chart.getChart === "function") {
        const existing = Chart.getChart(canvas);
        if (existing) existing.destroy();
      }
    } catch (err) {
      /* ignore stale chart instances */
    }
  }

  function createChart(canvasOrCtx, config) {
    // If the Chart.js CDN is blocked by the school network, fail soft. Without this
    // guard the thrown ReferenceError aborted selectStudent partway, leaving the
    // heatmap, PBIS, attendance and wandering sections unrendered with no explanation.
    if (typeof Chart === "undefined") {
      console.warn("Chart library unavailable — chart not rendered.");
      return null;
    }
    destroyChartOnCanvas(canvasOrCtx);
    return new Chart(canvasOrCtx, config);
  }

  /** Destroy a list of charts without letting one failure leak the rest. */
  function destroyAll(list) {
    (list || []).forEach((c) => {
      if (!c || typeof c.destroy !== "function") return;
      try {
        c.destroy();
      } catch (err) {
        /* stale chart instance */
      }
    });
  }

  /** Strip invisible / non-breaking whitespace, lowercase, trim — base cross-file match key. */
  function normalizeStudentMatchKey(name) {
    return String(name == null ? "" : name)
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\u00a0/g, " ")
      .toLowerCase()
      .trim();
  }

  /** Name-order–independent merge key (Last, First vs First Last). */
  function normalizeNameForMerge(n) {
    const base = normalizeStudentMatchKey(n);
    if (!base) return "";
    return base
      .replace(/,/g, " ")
      .replace(/\s+/g, " ")
      .split(" ")
      .filter(Boolean)
      .sort()
      .join(" ");
  }

  function getStudentMergeKey(studentOrMeta) {
    const id = studentOrMeta && studentOrMeta.studentId
      ? normalizeStudentMatchKey(studentOrMeta.studentId)
      : "";
    if (id) return "id:" + id;
    return "name:" + normalizeNameForMerge(studentOrMeta && studentOrMeta.name);
  }

  function stripCodeFromName(name) {
    if (name == null) return "";
    return String(name).replace(/\s*\([^)]*\)\s*$/, "").trim();
  }

  function pickPreferredStudentDisplayName(current, candidate) {
    const next = String(candidate || "").trim();
    if (!next) return current || "";
    if (!current) return next;
    const cur = stripCodeFromName(current);
    const cand = stripCodeFromName(next);
    if (cand.length > cur.length) return next;
    if (/[A-Z]/.test(next) && !/[A-Z]/.test(current)) return next;
    return current;
  }

  function getStudentKey(student) {
    return String(student.studentId || normalizeNameForMerge(student.name));
  }

  /** Build O(1) hash maps after each CSV merge / school state sync. */
  function rebuildStudentIndexes() {
    const studentMap = Object.create(null);
    const yearGroupMap = Object.create(null);
    const classGroupMap = Object.create(null);
    const studentNameMap = Object.create(null);

    schoolState.allStudents.forEach((student) => {
      const key = getStudentKey(student);
      if (key) studentMap[key] = student;
      const id = String(student.id || student.studentId || "");
      if (id) studentMap[id] = student;
      const nameKey = normalizeNameForMerge(student.name);
      if (nameKey) studentNameMap[nameKey] = student;

      const year = String(student.yearLevel || student.year || "");
      if (year) {
        if (!yearGroupMap[year]) yearGroupMap[year] = [];
        yearGroupMap[year].push(student);
      }
      const classGroup = String(student.classGroup || student.class || student.formGroup || "");
      if (classGroup) {
        if (!classGroupMap[classGroup]) classGroupMap[classGroup] = [];
        classGroupMap[classGroup].push(student);
      }
    });

    window.studentMap = studentMap;
    window.yearGroupMap = yearGroupMap;
    window.classGroupMap = classGroupMap;
    window.studentNameMap = studentNameMap;
  }

  function lookupStudentByKey(studentIdOrName) {
    const key = String(studentIdOrName || "");
    if (!key) return null;
    if (window.studentMap && window.studentMap[key]) return window.studentMap[key];
    const nameKey = normalizeNameForMerge(key);
    if (window.studentNameMap && window.studentNameMap[nameKey]) return window.studentNameMap[nameKey];
    return null;
  }

  /** Document-compliance fields evaluated across ALL terms (never timeframe-sliced). */
  function extractDocumentComplianceFields(compliance) {
    const counts = (compliance && compliance.counts) || createEmptyTemplateCounts();
    return {
      hasIEP: Boolean(compliance && compliance.hasIEP) || Number(counts.iep || 0) > 0,
      hasBSP: Boolean(compliance && compliance.hasBSP) || Number(counts.bsp || 0) > 0,
      hasSafetyPlan: Boolean(compliance && compliance.hasSafetyPlan) || Number(counts.safetyPlan || 0) > 0,
      ssgCount: Number(
        compliance && compliance.ssgCount != null ? compliance.ssgCount : (counts.ssg || 0)
      ),
      parentCommsCount: Number(
        compliance && compliance.parentCommsCount != null
          ? compliance.parentCommsCount
          : (counts.parentComms || 0)
      ),
      counts: {
        iep: Number(counts.iep || 0),
        bsp: Number(counts.bsp || 0),
        safetyPlan: Number(counts.safetyPlan || 0),
        ssg: Number(counts.ssg || 0),
        parentComms: Number(counts.parentComms || 0),
      },
    };
  }

  function lookupMasterHistoryRecord(studentOrKey) {
    if (!studentOrKey || !masterStudentHistoryMap || !masterStudentHistoryMap.size) return null;
    if (typeof studentOrKey === "string") {
      return masterStudentHistoryMap.get(studentOrKey)
        || masterStudentHistoryMap.get(normalizeNameForMerge(studentOrKey))
        || null;
    }
    const key = getStudentKey(studentOrKey);
    if (key && masterStudentHistoryMap.has(key)) return masterStudentHistoryMap.get(key);
    const id = String(studentOrKey.studentId || studentOrKey.id || "");
    if (id && masterStudentHistoryMap.has(id)) return masterStudentHistoryMap.get(id);
    const nameKey = normalizeNameForMerge(studentOrKey.name);
    if (nameKey && masterStudentHistoryMap.has(nameKey)) return masterStudentHistoryMap.get(nameKey);
    return null;
  }

  function getUnfilteredBehaviourEntries(student) {
    const history = lookupMasterHistoryRecord(student);
    if (history && Array.isArray(history.behaviourEntries)) return history.behaviourEntries;
    const master = student ? lookupStudentByKey(getStudentKey(student)) : null;
    if (master && Array.isArray(master.behaviourEntries)) return master.behaviourEntries;
    return (student && student.behaviourEntries) || [];
  }

  /** IEP / BSP / Safety / SSG / Parent — always from unfiltered master history. */
  function getGlobalDocumentCompliance(student) {
    const history = lookupMasterHistoryRecord(student);
    if (history && history.documentCompliance) {
      return history.documentCompliance;
    }
    return extractDocumentComplianceFields(
      computeChronicleComplianceFromEntries(getUnfilteredBehaviourEntries(student))
    );
  }

  function applyGlobalDocumentCompliance(student) {
    if (!student) return student;
    const docs = getGlobalDocumentCompliance(student);
    const counts = {
      ...createEmptyTemplateCounts(),
      ...(student.counts || {}),
      iep: docs.counts.iep,
      bsp: docs.counts.bsp,
      safetyPlan: docs.counts.safetyPlan,
      ssg: docs.counts.ssg,
      parentComms: docs.counts.parentComms,
    };
    student.counts = counts;
    student.hasIEP = docs.hasIEP;
    student.hasBSP = docs.hasBSP;
    student.hasSafetyPlan = docs.hasSafetyPlan;
    student.ssgCount = docs.ssgCount;
    student.parentCommsCount = docs.parentCommsCount;
    return student;
  }

  /**
   * Rebuild unfiltered master history after CSV sync.
   * Incident metrics may later be timeframe-sliced; document compliance always reads from here.
   */
  function rebuildMasterGlobalDataset() {
    const dataset = (schoolState.allStudents || []).map((student) => {
      const behaviourEntries = Array.isArray(student.behaviourEntries)
        ? student.behaviourEntries.slice()
        : [];
      const fullCompliance = computeChronicleComplianceFromEntries(behaviourEntries);
      return {
        key: getStudentKey(student),
        name: student.name,
        studentId: student.studentId || student.id || null,
        yearLevel: student.yearLevel || student.year || null,
        classGroup: student.classGroup || student.class || null,
        behaviourEntries,
        documentCompliance: extractDocumentComplianceFields(fullCompliance),
      };
    });

    masterStudentHistoryMap = new Map();
    dataset.forEach((row) => {
      if (row.key) masterStudentHistoryMap.set(row.key, row);
      if (row.studentId) masterStudentHistoryMap.set(String(row.studentId), row);
      const nameKey = normalizeNameForMerge(row.name);
      if (nameKey) masterStudentHistoryMap.set(nameKey, row);
    });

    window.masterGlobalDataset = dataset;
    window.masterStudentHistoryMap = masterStudentHistoryMap;
  }

  function findColumnKey(headers, candidates) {
    const normalized = headers.map((h) => normalizeHeader(h != null ? String(h).trim() : ""));
    for (let i = 0; i < normalized.length; i++) {
      if (candidates.includes(normalized[i])) return headers[i];
    }
    for (let i = 0; i < normalized.length; i++) {
      for (const candidate of candidates) {
        if (normalized[i].includes(candidate)) return headers[i];
      }
    }
    return null;
  }

  function parseYearLevel(value) {
    const raw = String(value || "").trim();
    if (!raw) return null;
    const match = raw.match(/\b(\d{1,2})\b/);
    return match ? match[1] : null;
  }

  function extractStudentMeta(entries, headers) {
    const yearKey = findColumnKey(headers, COMPASS_COLUMN_CANDIDATES.yearLevel);
    const classKey = findColumnKey(headers, COMPASS_COLUMN_CANDIDATES.classGroup);
    const idKey = findColumnKey(headers, COMPASS_COLUMN_CANDIDATES.studentId);
    let yearLevel = null;
    let classGroup = null;
    let studentId = null;
    for (const entry of entries || []) {
      if (!yearLevel && yearKey) yearLevel = parseYearLevel(entry[yearKey]);
      if (!classGroup && classKey) {
        const groupValue = String(entry[classKey] || "").trim();
        if (groupValue) classGroup = groupValue;
      }
      if (!studentId && idKey) {
        const idValue = String(entry[idKey] || "").trim();
        if (idValue) studentId = idValue;
      }
    }
    if (!yearLevel && classGroup) yearLevel = parseYearLevel(classGroup);
    return { yearLevel, classGroup, studentId };
  }

  function mergeStudentMeta(target, source) {
    if (!source) return target;
    if (!target.yearLevel && source.yearLevel) target.yearLevel = source.yearLevel;
    if (!target.classGroup && source.classGroup) target.classGroup = source.classGroup;
    if (!target.studentId && source.studentId) target.studentId = source.studentId;
    return target;
  }

  function normalizeDirectoryStudentKey(row) {
    return String((row && (row.studentId || row.name)) || "").toLowerCase().trim();
  }

  function createDefaultStudentTrackingKeys() {
    return {
      counts: createEmptyTemplateCounts(),
      ssgCount: 0,
      hasIEP: false,
      hasSafetyPlan: false,
      hasBSP: false,
      isModifiedTimetable: false,
      parentCommsCount: 0,
      phoneMisdemeanors: 0,
      suspensionCount: 0,
      suspensionDays: 0,
      externalSuspensionDays: 0,
      lastSuspensionDate: null,
      adjustmentCount: 0,
      disruptions: 0,
      unsafe: 0,
      wandering: 0,
      positives: 0,
      attendanceTier1: 0,
      attendanceTier2: 0,
      attendanceTier3: 0,
      attendanceTier4: 0,
      engagementTier1: 0,
      engagementTier2: 0,
      engagementTier3: 0,
      engagementTier4: 0,
      wanderingTier1: 0,
      wanderingTier2: 0,
      wanderingTier3: 0,
      wanderingTier4: 0,
      wanderingMissingNow: 0,
      wanderingLeftClass: 0,
    };
  }

  function getOperationalTierStateKeys() {
    const keys = [];
    OPERATIONAL_TRACKING_DOMAINS.forEach((domain) => {
      const config = OPERATIONAL_TRACKING_CONFIG[domain];
      if (!config || !config.tierKeyPrefix) return;
      for (let tier = 1; tier <= OPERATIONAL_TIER_COUNT; tier += 1) {
        keys.push(config.tierKeyPrefix + tier);
      }
    });
    return keys;
  }

  function getOperationalStateKeys() {
    return getOperationalTierStateKeys().concat(WANDERING_COMPLIANCE_STATE_KEYS);
  }

  function applyOperationalTierDefaults(student, defaults) {
    getOperationalStateKeys().forEach((key) => {
      student[key] = Number(student[key] != null ? student[key] : defaults[key]);
    });
    return student;
  }

  function createEmptyOperationalStorageMap() {
    return {};
  }

  function readOperationalDataStorage() {
    try {
      const raw = localStorage.getItem(OPERATIONAL_DATA_STORAGE_KEY);
      if (!raw) return createEmptyOperationalStorageMap();
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : createEmptyOperationalStorageMap();
    } catch (err) {
      console.warn("Could not read operational tracking data from localStorage:", err);
      return createEmptyOperationalStorageMap();
    }
  }

  function writeOperationalDataStorage(map) {
    try {
      localStorage.setItem(OPERATIONAL_DATA_STORAGE_KEY, JSON.stringify(map || {}));
    } catch (err) {
      console.warn("Could not save operational tracking data to localStorage:", err);
    }
  }

  function extractOperationalTierCounts(record) {
    const out = {};
    getOperationalStateKeys().forEach((key) => {
      out[key] = Number(record && record[key] != null ? record[key] : 0);
    });
    return out;
  }

  function applyOperationalTierCounts(target, counts) {
    if (!target || !counts) return target;
    getOperationalStateKeys().forEach((key) => {
      target[key] = Math.max(0, Number(counts[key] || 0));
    });
    return target;
  }

  function resolveOperationalStorageKey(studentOrRef) {
    if (!studentOrRef) return "";
    if (typeof studentOrRef === "string") return studentOrRef;
    if (studentOrRef.studentKey) return studentOrRef.studentKey;
    const indexes = masterStudentDirectory.size ? buildMasterDirectoryIndexes() : null;
    const masterKey = indexes ? resolveMasterDirectoryKey(studentOrRef, indexes) : null;
    if (masterKey) return masterKey;
    return normalizeDirectoryStudentKey({
      studentId: studentOrRef.studentId || null,
      name: studentOrRef.name || "",
    });
  }

  function findMasterDirectoryRecord(studentOrRef) {
    const storageKey = resolveOperationalStorageKey(studentOrRef);
    if (storageKey && masterStudentDirectory.has(storageKey)) {
      return masterStudentDirectory.get(storageKey);
    }
    return getMasterStudentRecord(studentOrRef);
  }

  function persistOperationalCountsForStudent(studentOrRef) {
    const key = resolveOperationalStorageKey(studentOrRef);
    if (!key) return;
    const source = typeof studentOrRef === "object" ? studentOrRef : findMasterDirectoryRecord(studentOrRef);
    if (!source || typeof source !== "object") return;
    const storage = readOperationalDataStorage();
    storage[key] = extractOperationalTierCounts(source);
    writeOperationalDataStorage(storage);
  }

  function loadOperationalCountsForStudent(student) {
    if (!student) return student;
    const key = resolveOperationalStorageKey(student);
    const storage = readOperationalDataStorage();
    if (storage[key]) applyOperationalTierCounts(student, storage[key]);
    return student;
  }

  function mergeOperationalCountsIntoMasterDirectory() {
    const storage = readOperationalDataStorage();
    masterStudentDirectory.forEach((record) => {
      const saved = storage[record.studentKey];
      if (saved) applyOperationalTierCounts(record, saved);
    });
    schoolState.allStudents.forEach((student) => {
      const saved = storage[resolveOperationalStorageKey(student)];
      if (saved) applyOperationalTierCounts(student, saved);
    });
  }

  function clearAllOperationalTrackingData() {
    writeOperationalDataStorage(createEmptyOperationalStorageMap());
    const zeroCounts = {};
    getOperationalStateKeys().forEach((key) => { zeroCounts[key] = 0; });
    masterStudentDirectory.forEach((record) => applyOperationalTierCounts(record, zeroCounts));
    schoolState.allStudents.forEach((student) => applyOperationalTierCounts(student, zeroCounts));
    if (selectedStudent) applyOperationalTierCounts(selectedStudent, zeroCounts);
    refreshOperationalTrackingDisplays();
  }

  function resetStudentTrackingKeys(student) {
    if (!student || typeof student !== "object") return student;
    const operational = extractOperationalTierCounts(student);
    Object.assign(student, createDefaultStudentTrackingKeys());
    applyOperationalTierCounts(student, operational);
    return student;
  }

  function resetStudentOperationalTierKeys(student) {
    if (!student || typeof student !== "object") return student;
    getOperationalStateKeys().forEach((key) => { student[key] = 0; });
    return student;
  }

  function normalizeStudentRecord(student) {
    if (!student || typeof student !== "object") {
      return { ...createDefaultStudentTrackingKeys() };
    }
    const defaults = createDefaultStudentTrackingKeys();
    const counts = { ...defaults.counts, ...(student.counts || {}) };
    CHRONICLE_TEMPLATE_COUNT_KEYS.forEach((key) => {
      counts[key] = Number(counts[key] != null ? counts[key] : 0);
    });
    return {
      ...student,
      counts,
      ssgCount: Number(student.ssgCount != null ? student.ssgCount : defaults.ssgCount),
      suspensionCount: Number(student.suspensionCount != null ? student.suspensionCount : defaults.suspensionCount),
      suspensionDays: Number(student.suspensionDays != null ? student.suspensionDays : defaults.suspensionDays),
      externalSuspensionDays: Number(student.externalSuspensionDays != null ? student.externalSuspensionDays : defaults.externalSuspensionDays),
      parentCommsCount: Number(student.parentCommsCount != null ? student.parentCommsCount : defaults.parentCommsCount),
      phoneMisdemeanors: Number(student.phoneMisdemeanors != null ? student.phoneMisdemeanors : defaults.phoneMisdemeanors),
      adjustmentCount: Number(student.adjustmentCount != null ? student.adjustmentCount : defaults.adjustmentCount),
      disruptions: Number(student.disruptions != null ? student.disruptions : defaults.disruptions),
      unsafe: Number(student.unsafe != null ? student.unsafe : defaults.unsafe),
      wandering: Number(student.wandering != null ? student.wandering : defaults.wandering),
      positives: Number(student.positives != null ? student.positives : defaults.positives),
      hasIEP: Boolean(student.hasIEP),
      hasSafetyPlan: Boolean(student.hasSafetyPlan),
      hasBSP: Boolean(student.hasBSP),
      isModifiedTimetable: Boolean(student.isModifiedTimetable),
      lastSuspensionDate: student.lastSuspensionDate || null,
    };
  }

  function normalizeStudentRecordWithOperationalTiers(student) {
    const normalized = normalizeStudentRecord(student);
    return applyOperationalTierDefaults(normalized, createDefaultStudentTrackingKeys());
  }

  function getMasterStudentRecord(studentOrRef) {
    const key = getStudentKey(studentOrRef);
    if (!key || !schoolState.allStudents.length) return null;
    return lookupStudentByKey(key) || null;
  }

  /** Merge master parsed tracking with optional timeframe-scoped behaviour entries for UI views. */
  function buildStudentViewRecord(student) {
    if (!student) return normalizeStudentRecord(null);

    const master = getMasterStudentRecord(student);
    const behaviourEntries = student.behaviourEntries != null
      ? student.behaviourEntries
      : (master && master.behaviourEntries) || [];
    const attendanceEntries = student.attendanceEntries != null
      ? student.attendanceEntries
      : (master && master.attendanceEntries) || [];

    if (!master) {
      return normalizeStudentRecordWithOperationalTiers(
        attachChronicleCompliance(loadOperationalCountsForStudent({
          ...student,
          behaviourEntries,
          attendanceEntries,
        }))
      );
    }

    const merged = normalizeStudentRecord({
      ...master,
      ...student,
      behaviourEntries,
      attendanceEntries,
      suspensionCount: master.suspensionCount,
      suspensionDays: master.suspensionDays,
      externalSuspensionDays: master.externalSuspensionDays,
      lastSuspensionDate: master.lastSuspensionDate,
      phoneMisdemeanors: master.phoneMisdemeanors,
    });
    const liveCompliance = computeChronicleComplianceFromEntries(behaviourEntries);
    Object.assign(merged, liveCompliance);
    applyBehaviourMetricsToStudent(merged);
    applyGlobalDocumentCompliance(merged);
    getOperationalStateKeys().forEach((tierKey) => {
      merged[tierKey] = master[tierKey];
    });
    return normalizeStudentRecordWithOperationalTiers(loadOperationalCountsForStudent(merged));
  }

  function getLegacyMergedStudents() {
    const byKey = new Map();
    function add(student) {
      const key = getStudentMergeKey(student);
      const existing = byKey.get(key);
      if (existing) {
        if (normalizeNameForMerge(existing.name) !== normalizeNameForMerge(student.name)) {
          console.warn("Two different names share a student key — keeping them separate:",
            existing.name, "/", student.name);
          byKey.set(key + "::" + normalizeNameForMerge(student.name), student);
          return;
        }
        if (student.behaviourEntries.length) {
          existing.behaviourEntries = (existing.behaviourEntries || []).concat(student.behaviourEntries);
        }
        if (student.attendanceEntries.length) {
          existing.attendanceEntries = (existing.attendanceEntries || []).concat(student.attendanceEntries);
        }
        existing.name = pickPreferredStudentDisplayName(existing.name, student.name);
        mergeStudentMeta(existing, student);
      } else {
        byKey.set(key, student);
      }
    }
    behaviourData.studentsByName.forEach((s) => {
      add({
        ...createDefaultStudentTrackingKeys(),
        name: s.name,
        behaviourEntries: s.entries || [],
        attendanceEntries: [],
        yearLevel: s.yearLevel || null,
        classGroup: s.classGroup || null,
        studentId: s.studentId || null,
      });
    });
    attendanceData.studentsByName.forEach((s) => {
      add({
        ...createDefaultStudentTrackingKeys(),
        name: s.name,
        behaviourEntries: [],
        attendanceEntries: s.entries || [],
        yearLevel: s.yearLevel || null,
        classGroup: s.classGroup || null,
        studentId: s.studentId || null,
      });
    });
    return Array.from(byKey.values());
  }

  function mapMasterRecordToStudent(record) {
    return {
      name: record.name,
      behaviourEntries: record.behaviourEntries || [],
      attendanceEntries: record.attendanceEntries || [],
      yearLevel: record.yearLevel || null,
      classGroup: record.classGroup || null,
      studentId: record.studentId || null,
      counts: { ...createEmptyTemplateCounts(), ...(record.counts || {}) },
      ssgCount: Number(record.ssgCount || 0),
      hasIEP: Boolean(record.hasIEP),
      hasSafetyPlan: Boolean(record.hasSafetyPlan),
      hasBSP: Boolean(record.hasBSP),
      isModifiedTimetable: Boolean(record.isModifiedTimetable),
      parentCommsCount: Number(record.parentCommsCount || 0),
      phoneMisdemeanors: Number(record.phoneMisdemeanors || 0),
      suspensionDays: Number(record.suspensionDays || 0),
      suspensionCount: Number(record.suspensionCount || 0),
      externalSuspensionDays: Number(record.externalSuspensionDays || 0),
      lastSuspensionDate: record.lastSuspensionDate || null,
      adjustmentCount: Number(record.adjustmentCount || 0),
      disruptions: Number(record.disruptions || 0),
      unsafe: Number(record.unsafe || 0),
      wandering: Number(record.wandering || 0),
      positives: Number(record.positives || 0),
      attendanceTier1: Number(record.attendanceTier1 || 0),
      attendanceTier2: Number(record.attendanceTier2 || 0),
      attendanceTier3: Number(record.attendanceTier3 || 0),
      attendanceTier4: Number(record.attendanceTier4 || 0),
      engagementTier1: Number(record.engagementTier1 || 0),
      engagementTier2: Number(record.engagementTier2 || 0),
      engagementTier3: Number(record.engagementTier3 || 0),
      engagementTier4: Number(record.engagementTier4 || 0),
      wanderingTier1: Number(record.wanderingTier1 || 0),
      wanderingTier2: Number(record.wanderingTier2 || 0),
      wanderingTier3: Number(record.wanderingTier3 || 0),
      wanderingTier4: Number(record.wanderingTier4 || 0),
      wanderingMissingNow: Number(record.wanderingMissingNow || 0),
      wanderingLeftClass: Number(record.wanderingLeftClass || 0),
    };
  }

  function getMergedStudents() {
    if (masterStudentDirectory.size > 0) {
      return Array.from(masterStudentDirectory.values()).map((record) => mapMasterRecordToStudent(record));
    }
    return getLegacyMergedStudents();
  }

  function buildMasterDirectoryIndexes() {
    const byMergeName = new Map();
    const byStudentId = new Map();
    masterStudentDirectory.forEach((record, studentKey) => {
      const mergeName = normalizeNameForMerge(record.name);
      if (mergeName && !byMergeName.has(mergeName)) byMergeName.set(mergeName, studentKey);
      if (record.studentId) {
        const idKey = normalizeStudentMatchKey(record.studentId);
        if (idKey && !byStudentId.has(idKey)) byStudentId.set(idKey, studentKey);
      }
    });
    return { byMergeName, byStudentId };
  }

  function resolveMasterDirectoryKey(behStudent, indexes) {
    const displayName = normalizeHomeroomTextField(stripCodeFromName(behStudent.name));
    const idRaw = behStudent.studentId != null ? String(behStudent.studentId).trim() : "";
    const candidates = [
      normalizeDirectoryStudentKey({ studentId: idRaw, name: displayName }),
      normalizeDirectoryStudentKey({ studentId: idRaw, name: "" }),
      normalizeDirectoryStudentKey({ name: displayName }),
    ];
    for (let i = 0; i < candidates.length; i++) {
      if (candidates[i] && masterStudentDirectory.has(candidates[i])) return candidates[i];
    }
    const mergeName = normalizeNameForMerge(displayName);
    if (mergeName && indexes.byMergeName.has(mergeName)) return indexes.byMergeName.get(mergeName);
    if (idRaw) {
      const idNorm = normalizeStudentMatchKey(idRaw);
      if (idNorm && indexes.byStudentId.has(idNorm)) return indexes.byStudentId.get(idNorm);
    }
    return null;
  }

  /** Attendance CSV → one registry row per student (summary export). */
  function rebuildMasterDirectoryFromAttendance(attData) {
    masterStudentDirectory.clear();
    if (!attData || !attData.studentsByName || !attData.studentsByName.length) return;

    const keyMap = attData.schema ? getAttendanceKeyMap(attData.schema) : null;
    const headers = attData.schema && attData.schema.dataColumns ? attData.schema.dataColumns : [];

    attData.studentsByName.forEach((attStudent) => {
      const displayName = normalizeHomeroomTextField(stripCodeFromName(attStudent.name));
      const entries = attStudent.entries || [];
      const summaryRow = pickAttendanceSummaryRow(entries, keyMap) || entries[0] || null;
      const rowMeta = summaryRow ? extractStudentMeta([summaryRow], headers) : {};

      const studentId = normalizeHomeroomTextField(attStudent.studentId || rowMeta.studentId || "");
      const classGroup = normalizeHomeroomTextField(attStudent.classGroup || rowMeta.classGroup || "");
      let yearLevel = attStudent.yearLevel || rowMeta.yearLevel || null;
      if (!yearLevel && classGroup) yearLevel = parseYearLevel(classGroup);

      const studentKey = normalizeDirectoryStudentKey({
        studentId: studentId || null,
        name: displayName,
      });
      if (!studentKey || masterStudentDirectory.has(studentKey)) return;

      let attendanceRate = null;
      if (summaryRow && keyMap) attendanceRate = deriveAttendanceRateFromRow(summaryRow, keyMap);

      masterStudentDirectory.set(studentKey, {
        studentKey,
        name: displayName,
        studentId: studentId || null,
        yearLevel: yearLevel != null ? String(yearLevel) : null,
        classGroup,
        attendanceEntries: summaryRow ? [summaryRow] : [],
        behaviourEntries: [],
        attendanceRate,
        ...createDefaultStudentTrackingKeys(),
      });
    });
  }

  /** Chronicle CSV → append incidents onto existing directory students only (no new roster rows). */
  function linkBehaviourDataToMasterDirectory(behData) {
    masterStudentDirectory.forEach((record) => {
      record.behaviourEntries = [];
      resetStudentTrackingKeys(record);
    });
    if (!masterStudentDirectory.size || !behData || !behData.studentsByName) return false;

    const indexes = buildMasterDirectoryIndexes();
    let linked = 0;
    let orphaned = 0;

    behData.studentsByName.forEach((behStudent) => {
      const targetKey = resolveMasterDirectoryKey(behStudent, indexes);
      const incoming = behStudent.entries || [];
      if (!targetKey) {
        orphaned += incoming.length ? 1 : 0;
        return;
      }
      const record = masterStudentDirectory.get(targetKey);
      record.behaviourEntries = record.behaviourEntries.concat(incoming);
      linked += 1;
    });

    masterStudentDirectory.forEach((record) => {
      applyChronicleComplianceToRecord(record);
    });

    return { linked, orphaned };
  }

  function syncSchoolState() {
    schoolState.allStudents = getMergedStudents().map((student) => attachChronicleCompliance({
      ...student,
      id: student.studentId || getStudentKey(student),
      studentId: student.studentId || getStudentKey(student),
      year: student.yearLevel || null,
      class: student.classGroup || null,
      formGroup: student.classGroup || null,
    }));
    rebuildStudentIndexes();
    rebuildMasterGlobalDataset();
    populateAllScopeDropdowns();
  }

  function populateAllScopeDropdowns() {
    updateScopeDropdowns();
    populateLandingDropdowns();
  }

  function refreshScopedCohortAverages() {
    let contextualData;
    if (schoolState.currentScope.level === "student") {
      const filters = getActiveScopeFilters();
      contextualData = schoolState.allStudents.filter((s) => studentMatchesScopeFilters(s, filters));
    } else {
      contextualData = getActiveData();
    }
    const studentsForCohort = contextualData.map((s) => ({
      name: s.name,
      entries: s.behaviourEntries || [],
    }));
    cohortAverages = schema && studentsForCohort.length
      ? computeCohortAverages(studentsForCohort, schema)
      : null;
  }

  function toAttendanceTierStudents(contextualData) {
    return contextualData
      .filter((s) => (s.attendanceEntries || []).length)
      .map((s) => ({ name: s.name, entries: s.attendanceEntries }));
  }

  function getActiveScopeFilters() {
    const scope = schoolState.currentScope;
    return {
      year: scope.year || (yearSelect && yearSelect.value) || null,
      class: scope.class || (classSelect && classSelect.value) || null,
    };
  }

  function studentMatchesScopeFilters(student, filters) {
    if (filters.year && String(student.yearLevel || student.year || "") !== String(filters.year)) return false;
    if (filters.class && String(student.classGroup || student.class || student.formGroup || "") !== String(filters.class)) return false;
    return true;
  }

  function getRosterStudents(searchFilter) {
    let list;
    if (schoolState.currentScope.level === "student") {
      const filters = getActiveScopeFilters();
      list = schoolState.allStudents.filter((s) => studentMatchesScopeFilters(s, filters));
    } else {
      list = getActiveData();
    }
    const query = (searchFilter || "").trim().toLowerCase();
    if (query) {
      list = list.filter((s) => s.name.toLowerCase().includes(query));
    }
    return list;
  }

  function getScopedStudent(studentIdOrName, options) {
    const opts = options || {};
    const filters = getActiveScopeFilters();
    const key = String(studentIdOrName || "");
    const candidate = lookupStudentByKey(key);
    if (candidate && studentMatchesScopeFilters(candidate, filters)) return candidate;
    if (opts.allowGlobalFallback && candidate) return candidate;
    // Rare fallback when indexes are stale or key forms differ.
    const nameKey = normalizeNameForMerge(key);
    const scopedMatches = schoolState.allStudents.filter((s) => {
      const matchesId = getStudentKey(s) === key;
      const matchesName = normalizeNameForMerge(s.name) === nameKey;
      if (!matchesId && !matchesName) return false;
      return studentMatchesScopeFilters(s, filters);
    });
    if (scopedMatches.length) return scopedMatches[0];
    if (opts.allowGlobalFallback) {
      return lookupStudentByKey(key) || null;
    }
    return null;
  }

  function getCriticalIncidentCount(student) {
    const m = countGranularBehaviourMetrics(student);
    return m.disruptionCount + m.unsafeCount + m.wanderingCount;
  }

  function getStudentAttendanceRate(student) {
    const entries = student.attendanceEntries || [];
    if (!entries.length || !attendanceData.schema) return null;
    const keyMap = getAttendanceKeyMap(attendanceData.schema);
    if (!keyMap) return null;
    for (let i = entries.length - 1; i >= 0; i--) {
      const rate = deriveAttendanceRateFromRow(entries[i], keyMap);
      if (rate !== null) return rate;
    }
    return null;
  }

  function updateScopeDropdowns() {
    if (!yearSelect || !classSelect) return;
    const years = [...new Set(schoolState.allStudents.map((s) => s.yearLevel).filter(Boolean))]
      .sort((a, b) => Number(a) - Number(b));
    const selectedYear = schoolState.currentScope.year || "";
    yearSelect.innerHTML = '<option value="">All years</option>';
    years.forEach((year) => {
      const opt = document.createElement("option");
      opt.value = year;
      opt.textContent = "Year " + year;
      if (String(year) === String(selectedYear)) opt.selected = true;
      yearSelect.appendChild(opt);
    });

    let classSource = schoolState.allStudents;
    if (selectedYear) {
      classSource = (window.yearGroupMap && window.yearGroupMap[String(selectedYear)])
        || classSource.filter((s) => String(s.yearLevel || "") === String(selectedYear));
    }
    const classes = [...new Set(classSource.map((s) => s.classGroup || s.class || s.formGroup).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
    const selectedClass = schoolState.currentScope.class || "";
    classSelect.innerHTML = '<option value="">All classes</option>';
    classes.forEach((group) => {
      const opt = document.createElement("option");
      opt.value = group;
      opt.textContent = group;
      if (String(group) === String(selectedClass)) opt.selected = true;
      classSelect.appendChild(opt);
    });
  }

  function renderScopeBreadcrumbs() {
    if (!scopeBreadcrumbs) return;
    const scope = schoolState.currentScope;
    const parts = [{ level: "school", label: "Whole School" }];
    if (scope.year) parts.push({ level: "year", label: "Year " + scope.year });
    if (scope.class) parts.push({ level: "class", label: scope.class });
    if (scope.level === "student" && scope.studentId) {
      const student = getScopedStudent(scope.studentId, { allowGlobalFallback: true });
      parts.push({ level: "student", label: student ? student.name : "Student" });
    }

    scopeBreadcrumbs.innerHTML = "";
    parts.forEach((part, index) => {
      if (index > 0) {
        const sep = document.createElement("span");
        sep.className = "separator";
        sep.textContent = "›";
        sep.setAttribute("aria-hidden", "true");
        scopeBreadcrumbs.appendChild(sep);
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "scope-crumb" + (part.level === "school" ? " breadcrumb-home" : "") + (index === parts.length - 1 ? " is-current" : "");
      btn.setAttribute("data-scope-level", part.level);
      btn.textContent = part.label;
      if (part.level === "school") {
        btn.setAttribute("aria-label", "Back to landing hub — Whole School");
        btn.title = "Back to landing hub";
      }
      if (index === parts.length - 1) btn.setAttribute("aria-current", "page");
      scopeBreadcrumbs.appendChild(btn);
    });
  }

  function getMacroDashboardTitle() {
    const scope = schoolState.currentScope;
    if (scope.level === "class" && scope.class) return scope.class + " Snapshot";
    if (scope.year) return "Year " + scope.year + " Snapshot";
    return "Whole School Snapshot";
  }

  function updateKpiCards(students) {
    if (kpiTotalStudents) kpiTotalStudents.textContent = String(students.length);

    const attendanceValues = students
      .map(getStudentAttendanceRate)
      .filter((v) => v !== null);
    if (kpiAttendanceRate) {
      kpiAttendanceRate.textContent = attendanceValues.length
        ? (attendanceValues.reduce((a, b) => a + b, 0) / attendanceValues.length).toFixed(1) + "%"
        : "--";
    }

    const criticalTotal = students.reduce((sum, s) => sum + getCriticalIncidentCount(s), 0);
    if (kpiCriticalIncidents) kpiCriticalIncidents.textContent = String(criticalTotal);
  }

  function updateMacroChart(students) {
    if (!macroChartCanvas || typeof Chart === "undefined") return;
    const byYear = {};
    students.forEach((s) => {
      const key = String(s.yearLevel || "Unknown");
      byYear[key] = (byYear[key] || 0) + 1;
    });
    const labels = Object.keys(byYear).sort((a, b) => {
      if (a === "Unknown") return 1;
      if (b === "Unknown") return -1;
      return Number(a) - Number(b);
    });
    const values = labels.map((label) => byYear[label]);

    macroChartInstance = createChart(macroChartCanvas, {
      type: "bar",
      data: {
        labels,
        datasets: [{
          label: "Students",
          data: values,
          backgroundColor: "#c45c26",
          borderRadius: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0 } },
        },
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Layout workflow — coordinates guide, landing hub, and dashboard panels
  // ---------------------------------------------------------------------------

  function syncGlobalScopeDropdowns(scope) {
    const nextScope = scope || schoolState.currentScope;
    if (yearSelect) yearSelect.value = nextScope.year || "";
    if (classSelect) classSelect.value = nextScope.class || "";
  }

  function hideAllGroupSummaries() {
    if (groupSummaryBehaviourEl) groupSummaryBehaviourEl.classList.add("hidden");
    if (groupSummaryPositiveEl) groupSummaryPositiveEl.classList.add("hidden");
    if (groupSummaryWanderingEl) groupSummaryWanderingEl.classList.add("hidden");
    if (groupSummaryAttendanceEl) groupSummaryAttendanceEl.classList.add("hidden");
    if (groupSummaryPbisEl) groupSummaryPbisEl.classList.add("hidden");
    if (homeroomComparisonView) homeroomComparisonView.classList.add("hidden");
    if (actionCentreView) actionCentreView.classList.add("hidden");
    if (suspensionsHubView) suspensionsHubView.classList.add("hidden");
    if (pbisStrategiesSection) pbisStrategiesSection.classList.add("hidden");
  }

  function destroyMacroChart() {
    if (macroChartInstance) {
      macroChartInstance.destroy();
      macroChartInstance = null;
    }
    destroyForensicCharts();
  }

  /** Phase 1: initial load — upload guidelines only. */
  function showUploadGuide() {
    layoutPhase = "guide";
    rosterBrowseMode = false;
    selectedStudent = null;
    currentView = "dashboard";
    schoolState.currentScope = { level: "school", year: null, class: null, studentId: null };
    syncGlobalScopeDropdowns(schoolState.currentScope);
    hideAllGroupSummaries();
    destroyMacroChart();
    refreshOperationalTrackingDisplays();
    syncUILayout();
    renderScopeBreadcrumbs();
    renderStudentList("");
  }

  /** Phase 2: data loaded — 4-card landing hub; tabs stay hidden. */
  function showLandingHub() {
    layoutPhase = "landing";
    rosterBrowseMode = false;
    selectedStudent = null;
    currentView = "dashboard";
    schoolState.currentScope = { level: "school", year: null, class: null, studentId: null };
    syncGlobalScopeDropdowns(schoolState.currentScope);
    hideAllGroupSummaries();
    destroyMacroChart();
    populateLandingDropdowns();
    syncUILayout();
    renderScopeBreadcrumbs();
    renderStudentList("");
  }

  /** Phase 3: left landing hub — reveal tab bar and scoped dashboard workspace. */
  function activateDashboardWorkspace(scopeUpdate, viewName) {
    layoutPhase = "dashboard";
    rosterBrowseMode = viewName === "individual";
    if (scopeUpdate && scopeUpdate.level !== "student") selectedStudent = null;
    updateDashboardView(scopeUpdate || {});
    switchView(viewName || "dashboard");
  }

  /** Breadcrumb / home reset — fluid return to the 4-card landing hub. */
  function returnToLandingHub() {
    showLandingHub();
  }

  function navigateToSchoolScope() {
    activateDashboardWorkspace(
      { level: "school", year: null, class: null, studentId: null },
      "dashboard"
    );
  }

  function navigateToYearScope(year) {
    if (!year) return false;
    activateDashboardWorkspace(
      { level: "year", year, class: null, studentId: null },
      "dashboard"
    );
    return true;
  }

  function navigateToClassScope(classGroup) {
    if (!classGroup) return false;
    const year = parseYearLevel(classGroup) || schoolState.currentScope.year || null;
    activateDashboardWorkspace(
      { level: "class", year, class: classGroup, studentId: null },
      "dashboard"
    );
    return true;
  }

  function navigateToRosterBrowse() {
    activateDashboardWorkspace(
      { level: "school", year: null, class: null, studentId: null },
      "individual"
    );
    if (searchInput) {
      searchInput.disabled = false;
      searchInput.focus();
    }
  }

  function populateLandingDropdowns() {
    if (!landingYearSelect && !landingClassSelect) return;
    const years = [...new Set(schoolState.allStudents.map((s) => s.yearLevel).filter(Boolean))]
      .sort((a, b) => Number(a) - Number(b));

    if (landingYearSelect) {
      landingYearSelect.innerHTML = '<option value="">Choose a year level…</option>';
      years.forEach((year) => {
        const opt = document.createElement("option");
        opt.value = year;
        opt.textContent = "Year " + year;
        landingYearSelect.appendChild(opt);
      });
    }

    if (landingClassSelect) {
      const classes = [...new Set(schoolState.allStudents.map((s) => s.classGroup || s.class).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
      landingClassSelect.innerHTML = '<option value="">Choose a class…</option>';
      classes.forEach((group) => {
        const opt = document.createElement("option");
        opt.value = group;
        opt.textContent = group;
        landingClassSelect.appendChild(opt);
      });
    }
  }

  /** Single source of truth for which panels are visible in each layout phase. */
  function syncUILayout() {
    const hasData = schoolState.allStudents.length > 0;
    const scope = schoolState.currentScope;
    const isStudentScope = scope.level === "student";
    const onGuide = layoutPhase === "guide" || !hasData;
    const onLanding = layoutPhase === "landing" && hasData;
    const inDashboard = layoutPhase === "dashboard" && hasData;
    const yearLevelActive = isYearLevelScopeActive();
    const showMacro = inDashboard && !isStudentScope && currentView === "dashboard";
    const showActionCentre = inDashboard && !isStudentScope && currentView === "action-centre";
    const showHomeroomComparison = inDashboard && !isStudentScope && currentView === "homeroom-comparison" && yearLevelActive;
    const showSuspensionsHub = inDashboard && !isStudentScope && currentView === "suspensions-hub";

    syncHomeroomTabAvailability();

    if (profilePlaceholder) profilePlaceholder.classList.toggle("hidden", !onGuide);
    if (landingPageView) landingPageView.classList.toggle("hidden", !onLanding);
    if (viewToggle) viewToggle.classList.toggle("hidden", !inDashboard);
    if (navHomeBtn) navHomeBtn.classList.toggle("hidden", !inDashboard);
    if (macroDashboardView) macroDashboardView.classList.toggle("hidden", !showMacro);
    if (actionCentreView) actionCentreView.classList.toggle("hidden", !showActionCentre);
    if (homeroomComparisonView) homeroomComparisonView.classList.toggle("hidden", !showHomeroomComparison);
    if (suspensionsHubView) suspensionsHubView.classList.toggle("hidden", !showSuspensionsHub);
    if (profileCard) profileCard.classList.toggle("hidden", !(inDashboard && isStudentScope && selectedStudent));

    if (onLanding || onGuide) hideAllGroupSummaries();

    if (macroDashboardTitle) macroDashboardTitle.textContent = getMacroDashboardTitle();
    if (viewDashboardBtn) {
      viewDashboardBtn.textContent = isStudentScope ? "Student Overview" : "Dashboard Summary";
    }
    if (viewIndividualBtn) viewIndividualBtn.textContent = "Individual Profiles";
  }

  function updateDashboardView(nextScope) {
    if (nextScope && typeof nextScope === "object") {
      schoolState.currentScope = {
        level: nextScope.level || schoolState.currentScope.level || "school",
        year: nextScope.year !== undefined ? nextScope.year : schoolState.currentScope.year,
        class: nextScope.class !== undefined ? nextScope.class : schoolState.currentScope.class,
        studentId: nextScope.studentId !== undefined ? nextScope.studentId : schoolState.currentScope.studentId,
      };
    }

    updateScopeDropdowns();
    renderScopeBreadcrumbs();
    syncUILayout();
    refreshScopedCohortAverages();
    // Group summary / Action Centre / Snapshot charts: lazy via active-tab branch below or switchView.

    const contextualData = getActiveData();
    if (currentView === "homeroom-comparison" && !isYearLevelScopeActive()) {
      switchView("dashboard");
    }
    if (layoutPhase === "dashboard" && schoolState.currentScope.level !== "student") {
      // Lazy-render: only rebuild the active tab's heavy UI (charts/tables).
      if (currentView === "dashboard") {
        updateKpiCards(contextualData);
        updateMacroChart(contextualData);
        renderSchoolMacroAnalytics(contextualData);
        renderForensicDashboard(contextualData);
      } else if (currentView === "homeroom-comparison" && isYearLevelScopeActive()) {
        renderHomeroomComparison();
      } else if (currentView === "suspensions-hub") {
        renderSuspensionsHub();
      } else if (currentView === "action-centre") {
        renderActionCentreView(contextualData);
      } else if (currentView === "behaviour" || currentView === "positive" || currentView === "wandering" || currentView === "attendance" || currentView === "pbis") {
        // Group summary tabs render via switchView; refresh only when already active.
        renderGroupSummary();
      }
    } else if (layoutPhase === "dashboard" && schoolState.currentScope.level === "student" && selectedStudent) {
      const filteredStudent = lookupStudentByKey(getStudentKey(selectedStudent))
        || contextualData.find((s) => getStudentKey(s) === getStudentKey(selectedStudent));
      if (filteredStudent) {
        selectStudent(filteredStudent, { fromActiveDataSnapshot: true, skipScroll: true });
      } else {
        renderPbisRatioGauge([selectedStudent]);
      }
    }

    renderStudentList(searchInput ? searchInput.value : "");
    syncAttendanceTimelineNotices();
  }

  function wireLandingPageHandlers() {
    if (!landingPageView) return;

    landingPageView.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-landing-action]");
      if (!btn) return;
      event.preventDefault();

      const action = btn.getAttribute("data-landing-action");
      if (action === "school") {
        navigateToSchoolScope();
        return;
      }
      if (action === "year") {
        const year = landingYearSelect ? landingYearSelect.value || null : null;
        if (!year) {
          if (landingYearSelect) landingYearSelect.focus();
          return;
        }
        navigateToYearScope(year);
        return;
      }
      if (action === "class") {
        const classGroup = landingClassSelect ? landingClassSelect.value || null : null;
        if (!classGroup) {
          if (landingClassSelect) landingClassSelect.focus();
          return;
        }
        navigateToClassScope(classGroup);
        return;
      }
      if (action === "student" || action === "roster") {
        navigateToRosterBrowse();
      }
    });

    if (landingYearSelect) {
      landingYearSelect.addEventListener("change", () => {
        const year = landingYearSelect.value || null;
        if (!year) return;
        if (landingClassSelect) {
          const yearStudents = (window.yearGroupMap && window.yearGroupMap[String(year)])
            || schoolState.allStudents.filter((s) => String(s.yearLevel || s.year || "") === String(year));
          const classes = [...new Set(
            yearStudents
              .map((s) => s.classGroup || s.class || s.formGroup)
              .filter(Boolean)
          )].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
          landingClassSelect.innerHTML = '<option value="">Choose a class…</option>';
          classes.forEach((group) => {
            const opt = document.createElement("option");
            opt.value = group;
            opt.textContent = group;
            landingClassSelect.appendChild(opt);
          });
        }
        navigateToYearScope(year);
      });
    }

    if (landingClassSelect) {
      landingClassSelect.addEventListener("change", () => {
        const classGroup = landingClassSelect.value || null;
        if (!classGroup) return;
        navigateToClassScope(classGroup);
      });
    }
  }

  function wireDrilldownHandlers() {
    if (navHomeBtn) {
      navHomeBtn.addEventListener("click", () => returnToLandingHub());
    }

    if (yearSelect) {
      yearSelect.addEventListener("change", () => {
        layoutPhase = "dashboard";
        rosterBrowseMode = false;
        const year = yearSelect.value || null;
        selectedStudent = null;
        updateDashboardView({
          level: year ? "year" : "school",
          year,
          class: null,
          studentId: null,
        });
        switchView("dashboard");
      });
    }

    if (classSelect) {
      classSelect.addEventListener("change", () => {
        layoutPhase = "dashboard";
        rosterBrowseMode = false;
        const year = yearSelect ? yearSelect.value || schoolState.currentScope.year : schoolState.currentScope.year;
        const selectedClass = classSelect.value || null;
        selectedStudent = null;
        updateDashboardView({
          level: selectedClass ? "class" : year ? "year" : "school",
          year,
          class: selectedClass,
          studentId: null,
        });
        switchView("dashboard");
      });
    }

    if (scopeBreadcrumbs) {
      scopeBreadcrumbs.addEventListener("click", (event) => {
        const crumb = event.target.closest("[data-scope-level]");
        if (!crumb) return;

        const level = crumb.getAttribute("data-scope-level") || "school";
        if (level === "school") {
          returnToLandingHub();
          return;
        }

        if (crumb.classList.contains("is-current")) return;

        layoutPhase = "dashboard";
        rosterBrowseMode = false;
        const nextScope = {
          level,
          year: level === "school" ? null : schoolState.currentScope.year,
          class: level === "school" || level === "year" ? null : schoolState.currentScope.class,
          studentId: level === "student" ? schoolState.currentScope.studentId : null,
        };
        if (level !== "student") selectedStudent = null;
        updateDashboardView(nextScope);
        if (level !== "student") switchView("dashboard");
      });
    }

    function syncTimeFrameState() {
      schoolState.timeFrame.term = termSelect ? termSelect.value || "" : "";
      schoolState.timeFrame.week = weekSelect ? weekSelect.value || "" : "";
    }

    function onTimeFrameChange() {
      syncTimeFrameState();
      syncAttendanceTimelineNotices();
      updateDashboardView();
    }
    const debouncedTimeFrameChange = debounce(onTimeFrameChange, 175);

    if (termSelect) {
      termSelect.addEventListener("change", () => {
        if (weekSelect && termSelect.value === "") weekSelect.value = "";
        debouncedTimeFrameChange();
      });
    }

    if (weekSelect) {
      weekSelect.addEventListener("change", debouncedTimeFrameChange);
    }
  }

  let schema = null; // behaviour schema, for behaviour sections

  const CHART_COLORS = [
    "#2e7d32", "#c62828", "#ef6c00", "#6a1b9a", "#1565c0", "#00838f",
    "#558b2f", "#7b1fa2", "#0277bd", "#00695c",
  ];

  const HIDDEN_ENTRY_TYPES = [
    "uniform", "detention room",
    "behaviour support processes and documentation", "academic",
  ];
  function isHiddenEntryType(label) {
    if (label == null) return true;
    const n = String(label).trim().toLowerCase();
    return HIDDEN_ENTRY_TYPES.some((h) => n === h || n.includes(h));
  }
  const CHART_AXIS_LABEL_ALIASES = {
    "behaviour entry": "Behaviour",
    "mobile phone": "Phone Log",
    "positive behaviour entry": "Positives",
    "wanderers": "Wandering",
  };

  function getEntryTypeDisplayLabel(label) {
    if (label == null) return "";
    const n = String(label).trim().toLowerCase();
    if (n === "attendance") return "Class Pass";
    if (CHART_AXIS_LABEL_ALIASES[n]) return CHART_AXIS_LABEL_ALIASES[n];
    return String(label).trim();
  }

  const TREND_FOCUS = [
    { key: "wandering", label: "Wandering", color: "#6a1b9a", match: (v) => /wander/i.test(v) },
    { key: "unsafe", label: "Unsafe", color: "#c62828", match: (v) => /unsafe|suspension|violence|aggress/i.test(v) },
    { key: "disruptive", label: "Disruptive", color: "#ef6c00", match: (v) => /disrupt/i.test(v) },
  ];
  const COHORT_AVG_COLOR = "#5c5c5c";

  // PBIS Strategies mapping (placeholder).
  // Keys should match the disruptive/unsafe keyword keys used by the graphs.
  // When the PBIS World Book is available in a readable format (e.g., PDF),
  // we can populate this map with strategy text.
  const PBIS_STRATEGIES_BY_KEY = {
    // Disruptive graph keys (from DISRUPTIVE_PRIORITY_PHRASES)
    "late": {
      title: "Tardiness",
      text: `Possible Interventions:\n- Acknowledging positive behavior (100)\n- Assign a buddy or partner (120)\n- Assign a classroom job (121)\n- Call parent or note home (82)\n- Card Flip (84)\n- Clear, consistent, and predictable consequences (85)\n- Color coded folders (127)\n- Daily planner (129)\n- Engage student (136)\n- Frequent home contact (140)\n- Logical consequence (89)\n- More structured routine (154)\n- Natural consequences (90)\n- Office referral (91)\n- Reflection sheet (92)\n- Review PBIS expectations and rules (167)\n- Rewards, Simple Reward Systems, & Incentives (112)\n- Speak with student in hallway (173)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Talk to parent (185)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach organizational skills (194)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skills (203)\n- Touch base with student (208)\n- Visual schedule (217)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "bag in class": {
      title: "Lack of Responsibility",
      text: `Possible Interventions:\n- Alternative modes of completing assignments (119)\n- Assign a classroom job (121)\n- Call parent or note home (82)\n- Card Flip (84)\n- Clear, consistent, and predictable consequences (85)\n- Daily planner (129)\n- Do unfinished work during recess or unstructured time (86)\n- Logical consequence (89)\n- Natural consequences (90)\n- Rewards, Simple Reward Systems, & Incentives (112)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Talk to parent (185)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach organizational skills (194)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skills (203)\n- Visual schedule (217)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "missing learning equipment": {
      title: "Lack of Responsibility",
      text: `Possible Interventions:\n- Alternative modes of completing assignments (119)\n- Assign a classroom job (121)\n- Call parent or note home (82)\n- Card Flip (84)\n- Clear, consistent, and predictable consequences (85)\n- Daily planner (129)\n- Do unfinished work during recess or unstructured time (86)\n- Logical consequence (89)\n- Natural consequences (90)\n- Rewards, Simple Reward Systems, & Incentives (112)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Talk to parent (185)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach organizational skills (194)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skills (203)\n- Visual schedule (217)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "no learning equipment": {
      title: "Lack of Responsibility",
      text: `Possible Interventions:\n- Alternative modes of completing assignments (119)\n- Assign a classroom job (121)\n- Call parent or note home (82)\n- Card Flip (84)\n- Clear, consistent, and predictable consequences (85)\n- Daily planner (129)\n- Do unfinished work during recess or unstructured time (86)\n- Logical consequence (89)\n- Natural consequences (90)\n- Rewards, Simple Reward Systems, & Incentives (112)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Talk to parent (185)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach organizational skills (194)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skills (203)\n- Visual schedule (217)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "off-task": {
      title: "Off-Task Disruptive",
      text: `Possible Interventions:\n- Avoid power struggles (80)\n- Call parent or note home (82)\n- Card Flip (84)\n- Clear, consistent, and predictable consequences (85)\n- Explain assignment (138)\n- Explain directions (138)\n- Have student repeat directions back (143)\n- Help student start assignment (147)\n- Ignore (149)\n- Individual work space (151)\n- Logical consequence (89)\n- More structured routine (154)\n- Move to a new location in the classroom (156)\n- Non verbal cues (157)\n- Praise when cooperative and well behaved (105)\n- Praise when good attitude and involvement occur (107)\n- Praise when on task (109)\n- Proximity to students (162)\n- Redirection (164)\n- Review PBIS expectations and rules (167)\n- Rewards, Simple Reward Systems, & Incentives (112)\n- Speak in calm and neutral tone (95)\n- Speak with student in hallway (173)\n- Take a break (73)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skills (203)\n- Turn desk around (211)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "inappropriate language": {
      title: "Inappropriate Language",
      text: `Possible Interventions:\n- Acknowledging positive behavior (100)\n- Avoid power struggles (80)\n- Call parent or note home (82)\n- Card Flip (84)\n- Clear, consistent, and predictable consequences (85)\n- Have student say a nice thing to the student they called a name (88)\n- Logical consequence (89)\n- Model appropriate language (153)\n- Redirection (164)\n- Reflection sheet (92)\n- Review PBIS expectations and rules (167)\n- Speak in calm and neutral tone (95)\n- Speak with student in hallway (173)\n- Start Commands (177)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Talk to parent (185)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skills (203)\n- Teach substitute words (207)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "back chatting": {
      title: "Disrespectful",
      text: `Possible Interventions:\n- Acknowledging positive behavior (100)\n- Avoid power struggles (80)\n- Card Flip (84)\n- Praise when good attitude and involvement occur (107)\n- Reflection sheet (92)\n- Review PBIS expectations and rules (167)\n- Speak with student in hallway (173)\n- Talk one on one with student (182)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach social skills (203)\n- Use calm neutral tone (212)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "refusal to follow instructions": {
      title: "Defiant",
      text: `Possible Interventions:\n- Acknowledging positive behavior (100)\n- Avoid power struggles (80)\n- Clear and concise directions (126)\n- Clear, consistent, and predictable consequences (85)\n- Give choices (142)\n- More structured routine (154)\n- Praise when cooperative and well behaved (105)\n- Praise when good attitude and involvement occur (107)\n- Rewards, Simple Reward Systems, & Incentives (112)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skills (203)\n- Use calm neutral tone (212)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "taking others' belongings": {
      title: "Stealing",
      text: `Possible Interventions:\n- Acknowledging positive behavior (100)\n- Avoid power struggles (80)\n- Call parent or note home (82)\n- Card Flip (84)\n- Clear, consistent, and predictable consequences (85)\n- Frequent home contact (140)\n- Logical consequence (89)\n- Office referral (91)\n- Praise when cooperative and well behaved (105)\n- Praise when good attitude and involvement occur (107)\n- Reflection sheet (92)\n- Remove from room (94)\n- Review PBIS expectations and rules (167)\n- Speak with student in hallway (173)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Talk to parent (185)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skills (203)\n- Use calm neutral tone (212)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "affect": {
      title: "Behaviours that affect others learning",
      text: `Possible Interventions:\n- Acknowledging positive behavior (100)\n- Avoid power struggles (80)\n- Card Flip (84)\n- Frequent home contact (140)\n- Ignore (149)\n- Praise when cooperative and well behaved (105)\n- Praise when on task (109)\n- Redirection (164)\n- Speak with student in hallway (173)\n- Start Commands (177)\n- Take a break (73)\n- Talk to parent (185)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skills (203)\n- Use calm neutral tone (212)\n- To see all Tier 1 Interventions, go to page (71)`,
    },

    // Unsafe graph keys (from UNSAFE_PRIORITY_PHRASES)
    "truant": {
      title: "Unmotivated",
      text: `Possible Interventions:\n- Assign a buddy or partner (120)\n- Assign a classroom job (121)\n- Break down assignment (122)\n- Break down directions (124)\n- Break, moving position in class (74)\n- Call on student frequently (125)\n- Call parent or positive note home (82)\n- Card Flip (84)\n- Draw a picture or write in a journal (133)\n- Encourage interaction with a more self confident student (135)\n- Engage student (136)\n- Explain assignment (138)\n- Explain directions (138)\n- Give choices (142)\n- Have student repeat directions back (143)\n- Have student take frequent breaks, do errand, or active job (75)\n- Ignore (149)\n- Listen to music (152)\n- More structured routine (154)\n- Natural consequences (90)\n- Praise when good attitude and involvement occur (107)\n- Praise when on task (109)\n- Proximity to students (162)\n- Redirection (164)\n- Reflection sheet (92)\n- Reflective listening (166)\n- Review PBIS expectations and rules (167)\n- Rewards, Simple Reward Systems, & Incentives (112)\n- Send student on errand (76)\n- Speak with student in hallway (173)\n- Talk to parent (185)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skills (203)\n- Touch base with student (208)\n- Use timer (215)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "theft": {
      title: "Stealing",
      text: `Possible Interventions:\n- Acknowledging positive behavior (100)\n- Avoid power struggles (80)\n- Call parent or note home (82)\n- Card Flip (84)\n- Clear, consistent, and predictable consequences (85)\n- Frequent home contact (140)\n- Logical consequence (89)\n- Office referral (91)\n- Praise when cooperative and well behaved (105)\n- Praise when good attitude and involvement occur (107)\n- Reflection sheet (92)\n- Remove from room (94)\n- Review PBIS expectations and rules (167)\n- Speak with student in hallway (173)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Talk to parent (185)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skills (203)\n- Use calm neutral tone (212)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "fighting": {
      title: "Aggressive/Bullying",
      text: `Possible Interventions:\n- Call parent or note home (82)\n- Card Flip (84)\n- Move to a new location in the classroom (156)\n- STOP WALK TALK strategy (179)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skill (203)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "physical abuse": {
      title: "Aggressive/Bullying",
      text: `Possible Interventions:\n- Call parent or note home (82)\n- Card Flip (84)\n- Move to a new location in the classroom (156)\n- STOP WALK TALK strategy (179)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skill (203)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "verbal abuse": {
      title: "Aggressive/Bullying",
      text: `Possible Interventions:\n- Call parent or note home (82)\n- Card Flip (84)\n- Move to a new location in the classroom (156)\n- STOP WALK TALK strategy (179)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skill (203)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "damage": {
      title: "Aggressive/Bullying",
      text: `Possible Interventions:\n- Call parent or note home (82)\n- Card Flip (84)\n- Move to a new location in the classroom (156)\n- STOP WALK TALK strategy (179)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skill (203)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "bullying": {
      title: "Aggressive/Bullying",
      text: `Possible Interventions:\n- Call parent or note home (82)\n- Card Flip (84)\n- Move to a new location in the classroom (156)\n- STOP WALK TALK strategy (179)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skill (203)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "substance": {
      title: "Aggressive/Bullying",
      text: `Possible Interventions:\n- Call parent or note home (82)\n- Card Flip (84)\n- Move to a new location in the classroom (156)\n- STOP WALK TALK strategy (179)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skill (203)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "dangerous": {
      title: "Aggressive/Bullying",
      text: `Possible Interventions:\n- Call parent or note home (82)\n- Card Flip (84)\n- Move to a new location in the classroom (156)\n- STOP WALK TALK strategy (179)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skill (203)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "hate": {
      title: "Aggressive/Bullying",
      text: `Possible Interventions:\n- Call parent or note home (82)\n- Card Flip (84)\n- Move to a new location in the classroom (156)\n- STOP WALK TALK strategy (179)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skill (203)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
    "extreme": {
      title: "Aggressive/Bullying",
      text: `Possible Interventions:\n- Call parent or note home (82)\n- Card Flip (84)\n- Move to a new location in the classroom (156)\n- STOP WALK TALK strategy (179)\n- Take away privileges (97)\n- Take away unstructured or free time (98)\n- Talk one on one with student (182)\n- Teach conflict resolution skills (187)\n- Teach coping skills (189)\n- Teach relationship skills (196)\n- Teach relaxation techniques (201)\n- Teach social skill (203)\n- To see all Tier 1 Interventions, go to page (71)`,
    },
  };

  const PBIS_STRATEGY_FALLBACK_TEXT = "Strategy text has not been loaded yet from the PBIS World Book. Please provide a readable version (PDF) and we can extract and populate it.";

  /** Attendance CSV key columns: normalized name patterns -> display label. */
  const ATTENDANCE_KEYS = [
    { patterns: ["run"], label: "Run (classes run)" },
    { patterns: ["prsnt"], label: "Prsnt (present)" },
    { patterns: ["lateunap"], label: "LateUnap (late unapproved)" },
    { patterns: ["totalinclass"], label: "TotalInclass (present + late)" },
    { patterns: ["totaloutclass"], label: "TotalOutClass (missed)" },
    { patterns: ["npunap"], label: "NPUnap (missed not approved)" },
    { patterns: ["schlpercentage", "schl percentage"], label: "SchlPercentage (%)" },
    { patterns: ["attendancepercentage", "attendance percent", "attendancerate", "attendpercent"], label: "Attendance (%)" },
    { patterns: ["daysabsent", "dayabsent", "absentdays", "days absent"], label: "Days Absent" },
    { patterns: ["unexcuseddays", "daysunexcused", "unexcused days"], label: "Unexcused Days" },
    { patterns: ["unexcusedperiods", "periodsunexcused", "missedperiods", "periods missed"], label: "Unexcused Periods" },
    { patterns: ["absences", "approvedunapprovedabsences", "unapprovedabsences", "approvedabsences"], label: "Absences" },
  ];
  /** Standard instructional periods per school day (Compass session exports). */
  const ATTENDANCE_PERIODS_PER_DAY = 6;
  function getAttendanceKeyMap(schema) {
    if (!schema || !schema.dataColumns) return null;
    const keys = schema.dataColumns;
    const map = {};
    ATTENDANCE_KEYS.forEach(({ patterns }) => {
      const key = keys.find((k) => {
        const n = normalizeHeader(k).replace(/\s/g, "");
        return patterns.some((p) => n.includes(p) || p.includes(n));
      });
      map[patterns[0]] = key || null;
    });
    return map;
  }
  function getAttendanceRowValue(row, keyMap, pattern) {
    const key = keyMap && keyMap[pattern];
    if (!key || row[key] == null) return "";
    return String(row[key]).trim();
  }

  function parseAttendanceNumericValue(val) {
    if (val == null || val === "") return null;
    const cleaned = String(val).trim().replace(/,/g, "").replace(/%/g, "").trim();
    if (!cleaned) return null;
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : null;
  }

  /** Explicit % column (e.g. "92%" or 0.92 ratio). */
  function parseAttendancePercentageValue(val) {
    if (val == null || val === "") return null;
    const raw = String(val).trim();
    const hasPercentSymbol = /%/.test(raw);
    const n = parseAttendanceNumericValue(raw);
    if (n === null) return null;
    if (!hasPercentSymbol && n > 0 && n <= 1) return n * 100;
    return n;
  }

  function clampAttendanceRate(pct) {
    if (pct === null || !Number.isFinite(pct)) return null;
    return Math.round(Math.min(100, Math.max(0, pct)) * 10) / 10;
  }

  /**
   * Attendance rate from one CSV row: explicit % first, else (periods attended / total possible) × 100.
   */
  function deriveAttendanceRateFromRow(row, keyMap) {
    if (!row || !keyMap) return null;

    const percentPatterns = ["schlpercentage", "attendancepercentage"];
    for (let i = 0; i < percentPatterns.length; i++) {
      const pctKey = keyMap[percentPatterns[i]];
      if (pctKey && row[pctKey] != null && String(row[pctKey]).trim() !== "") {
        const explicit = parseAttendancePercentageValue(row[pctKey]);
        if (explicit !== null) return clampAttendanceRate(explicit);
      }
    }

    const prsnt = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "prsnt"));
    const totalInClass = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "totalinclass"));
    const totalOutClass = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "totaloutclass"));
    const npUnap = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "npunap"));
    const run = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "run"));

    let attended = prsnt != null ? prsnt : totalInClass;
    let totalPossible = run;

    if (totalPossible == null && attended != null) {
      const missed = (totalOutClass != null ? totalOutClass : 0) + (npUnap != null ? npUnap : 0);
      if (missed > 0 || totalOutClass != null || npUnap != null) {
        totalPossible = attended + missed;
      }
    }

    if (attended == null && totalPossible != null && totalOutClass != null) {
      attended = totalPossible - totalOutClass;
    }

    if (attended != null && totalPossible != null && totalPossible > 0) {
      return clampAttendanceRate((attended / totalPossible) * 100);
    }

    return null;
  }

  /** Pick the cumulative summary row (Compass exports often use one totals row per student). */
  function pickAttendanceSummaryRow(entries, keyMap) {
    if (!entries || !entries.length) return null;
    if (entries.length === 1) return entries[0];
    let best = entries[entries.length - 1];
    let bestScore = -1;
    entries.forEach((row) => {
      const run = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "run")) || 0;
      const np = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "npunap")) || 0;
      const out = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "totaloutclass")) || 0;
      const explicitPeriods = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "unexcusedperiods")) || 0;
      const score = run + np + out + explicitPeriods;
      if (score >= bestScore) {
        bestScore = score;
        best = row;
      }
    });
    return best;
  }

  /** Raw unexcused period count from attendance CSV columns (NPUnap, TotalOutClass, etc.). */
  function parseUnexcusedPeriodsFromRow(row, keyMap) {
    if (!row || !keyMap) return 0;
    const explicit = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "unexcusedperiods"));
    if (explicit != null && explicit > 0) return explicit;
    const npUnap = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "npunap"));
    if (npUnap != null && npUnap > 0) return npUnap;
    const totalOut = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "totaloutclass"));
    if (totalOut != null && totalOut > 0) return totalOut;
    return 0;
  }

  /** Raw absent-day count from dynamically mapped day columns. */
  function parseRawAbsentDaysFromRow(row, keyMap) {
    if (!row || !keyMap) return null;
    const dayPatterns = ["daysabsent", "unexcuseddays", "absences"];
    for (let i = 0; i < dayPatterns.length; i++) {
      const val = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, dayPatterns[i]));
      if (val != null && val >= 0) return val;
    }
    return null;
  }

  function parseTotalPossiblePeriodsFromRow(row, keyMap, unexcusedPeriods) {
    if (!row || !keyMap) return null;
    const run = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "run"));
    if (run != null && run > 0) return run;
    const attended = parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "prsnt"))
      ?? parseAttendanceNumericValue(getAttendanceRowValue(row, keyMap, "totalinclass"));
    if (attended != null && unexcusedPeriods > 0) return attended + unexcusedPeriods;
    return null;
  }

  /**
   * Derive full days missed from period totals when day columns under-report (e.g. raw "1" with 200+ periods).
   * Standard school day = 6 periods.
   */
  function deriveAbsentDaysFromMetrics(rawAbsentDays, unexcusedPeriods, periodsPerDay, attendancePct, totalPossiblePeriods) {
    const perDay = periodsPerDay > 0 ? periodsPerDay : ATTENDANCE_PERIODS_PER_DAY;
    const calculatedDaysAbsent = unexcusedPeriods > 0 ? Math.round(unexcusedPeriods / perDay) : 0;

    let daysFromRate = null;
    if (attendancePct != null && totalPossiblePeriods != null && totalPossiblePeriods > 0) {
      const missedFromRate = totalPossiblePeriods * (1 - attendancePct / 100);
      daysFromRate = Math.max(0, Math.round(missedFromRate / perDay));
    }

    const raw = rawAbsentDays != null && !isNaN(rawAbsentDays) ? rawAbsentDays : null;
    const isHighRisk = attendancePct != null && attendancePct < 85;

    if (raw == null || raw <= 0) {
      if (daysFromRate != null) return Math.max(calculatedDaysAbsent, daysFromRate);
      return calculatedDaysAbsent;
    }

    if (unexcusedPeriods > 0 && (raw <= 1 || calculatedDaysAbsent > raw)) {
      let derived = Math.max(calculatedDaysAbsent, raw);
      if (daysFromRate != null) derived = Math.max(derived, daysFromRate);
      return derived;
    }

    if (isHighRisk && daysFromRate != null && daysFromRate > raw) {
      return Math.max(calculatedDaysAbsent, daysFromRate, raw);
    }

    return Math.max(raw, calculatedDaysAbsent, daysFromRate || 0);
  }

  /** Align absent-day / period totals with attendance % when Compass columns disagree. */
  function reconcileAttendanceEwsMetrics(attendancePct, unexcusedPeriods, absentDays, totalPossiblePeriods, periodsPerDay) {
    const perDay = periodsPerDay > 0 ? periodsPerDay : ATTENDANCE_PERIODS_PER_DAY;
    let periods = unexcusedPeriods;
    const isHighRisk = attendancePct != null && attendancePct < 85;

    if (attendancePct != null && totalPossiblePeriods != null && totalPossiblePeriods > 0) {
      const missedFromRate = totalPossiblePeriods * (1 - attendancePct / 100);

      if (periods <= 0) {
        periods = Math.round(missedFromRate * 10) / 10;
      } else if (isHighRisk && missedFromRate > periods) {
        periods = Math.max(periods, Math.round(missedFromRate * 10) / 10);
      } else if (attendancePct < 50 && missedFromRate > periods * 1.35) {
        periods = Math.round(missedFromRate * 10) / 10;
      }
    }

    const days = deriveAbsentDaysFromMetrics(
      absentDays,
      periods,
      perDay,
      attendancePct,
      totalPossiblePeriods
    );

    return {
      unexcusedPeriods: Math.round(periods * 10) / 10,
      absentDays: Math.max(0, Math.round(days)),
    };
  }

  /** Disruptive behaviour categories: label and keywords to classify detail text. Order matters; first match wins; "Other" is fallback. */
  const DISRUPTIVE_BEHAVIOURS = [
    { label: "Late to class", match: (t) => /late\s+to\s+class|late\s+for\s+class|tardy|lateness|arrived\s+late/i.test(t) },
    { label: "Behaviours that affect others' learning", match: (t) => /affect\s+others|others?\s*learning|disrupt.*learning|disturb.*others|impact.*others/i.test(t) },
    { label: "Bag in class", match: (t) => /bag\s+in\s+class|bag\s+in\s+room|bags?\s+in\s+class|bag\s+out/i.test(t) },
    { label: "Missing equipment", match: (t) => /missing\s+equipment|no\s+equipment|forgot\s+equipment|without\s+equipment|equipment\s+not\s+brought|no\s+pen|no\s+book|no\s+kit/i.test(t) },
    { label: "Off-task", match: (t) => /off[\s-]?task|off task|not\s+on\s+task|offtask/i.test(t) },
    { label: "Inappropriate language", match: (t) => /inappropriate\s+language|swearing|bad\s+language|foul\s+language|profanity|inappropriate\s+words/i.test(t) },
    { label: "Back chatting", match: (t) => /back\s+chat|backchat|backchatting|talking\s+back|answer(ing)?\s+back/i.test(t) },
    { label: "Refusal to follow instructions", match: (t) => /refus(e|al)\s+to\s+follow|refus(e|al)\s+instructions?|won't\s+follow|wouldn't\s+follow|non[\s-]?compliance|refused\s+to\s+comply/i.test(t) },
    { label: "Taking others' belongings", match: (t) => /taking\s+others?|others?\s*belongings?|taking\s+someone|stealing|theft|took\s+.*(pen|book|bag|property)/i.test(t) },
    { label: "Other", match: () => true },
  ];
  const DISRUPTIVE_AFFECT_KEY = "affect";
  const DISRUPTIVE_AFFECT_DISPLAY_LABEL = "Behaviours that affect others learning";

  function getDisruptiveChartLabel(internalLabel) {
    if (internalLabel == null) return internalLabel;
    const v = String(internalLabel).trim();
    if (v.toLowerCase() === DISRUPTIVE_AFFECT_KEY) return DISRUPTIVE_AFFECT_DISPLAY_LABEL;
    return internalLabel;
  }

  function classifyDisruptiveBehaviour(detailText) {
    const t = (detailText != null ? String(detailText) : "").trim();
    if (!t) return "Other";
    const found = DISRUPTIVE_BEHAVIOURS.find((b) => b.label !== "Other" && b.match(t));
    return found ? found.label : "Other";
  }

  function getDisruptiveBehaviourCounts(rows, detailColumnKey) {
    const counts = {};
    DISRUPTIVE_BEHAVIOURS.forEach((b) => { counts[b.label] = 0; });
    if (!detailColumnKey) return Object.entries(counts).map(([k, v]) => [k, v]).sort((a, b) => b[1] - a[1]);
    rows.forEach((e) => {
      const label = classifyDisruptiveBehaviour(e[detailColumnKey]);
      counts[label] = (counts[label] !== undefined ? counts[label] : 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }

  function normalizeHeader(str) {
    if (str == null) return "";
    return String(str).trim().toLowerCase().replace(/\s+/g, " ");
  }

  function looksLikeDate(val) {
    if (!val || typeof val !== "string") return false;
    const v = val.trim();
    return /^\d{4}-\d{2}/.test(v) || /^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/.test(v) || /^\d{2,4}[\/\-]\d{1,2}[\/\-]\d{1,2}/.test(v) || /^\d{4}-\d{2}-\d{2}[T\s]/.test(v);
  }

  function looksLikeNumber(val) {
    if (val == null || val === "") return true;
    return /^-?\d+([.,]\d+)?$/.test(String(val).trim());
  }

  function inferSchema(headers, rows, nameKey) {
    const keys = headers.map((h) => (h != null ? String(h).trim() : "")).filter(Boolean);
    const nameColIndex = nameKey ? headers.indexOf(nameKey) : 0;
    const dataKeys = keys.filter((_, i) => i !== nameColIndex);

    let dateKey = null;
    const timestampFirst = ["recordedtimestamp", "occuredtimestamp", "occurredtimestamp", "recorded timestamp", "occured timestamp", "occurred timestamp"];
    for (const k of dataKeys) {
      const n = normalizeHeader(k).replace(/\s/g, "");
      if (timestampFirst.some((t) => n.includes(t.replace(/\s/g, "")))) {
        dateKey = k;
        break;
      }
    }
    if (!dateKey) {
      const dateLikeHeaders = /date|time|when|recorded|timestamp/i;
      for (const k of dataKeys) {
        const header = normalizeHeader(k);
        if (isDaysSuspendedHeader(header)) continue;
        if (dateLikeHeaders.test(header)) {
          dateKey = k;
          break;
        }
      }
    }
    if (!dateKey) {
      for (const k of dataKeys) {
        const colIndex = headers.indexOf(k);
        let dateCount = 0;
        let sample = 0;
        for (let r = 1; r < Math.min(rows.length, 51); r++) {
          const val = rows[r][colIndex];
          if (val != null && String(val).trim() !== "") {
            sample++;
            if (looksLikeDate(val)) dateCount++;
          }
        }
        if (sample > 0 && dateCount / sample >= 0.5) {
          dateKey = k;
          break;
        }
      }
    }

    const uniqueByCol = {};
    const numericByCol = {};
    for (const k of dataKeys) {
      uniqueByCol[k] = new Set();
      numericByCol[k] = true;
    }
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      dataKeys.forEach((k) => {
        const j = headers.indexOf(k);
        const val = row[j] != null ? String(row[j]).trim() : "";
        if (val) uniqueByCol[k].add(val);
        if (val && !looksLikeNumber(val)) numericByCol[k] = false;
      });
    }

    const columnsToHide = ["gender", "house"];
    const isHidden = (key) => columnsToHide.includes(normalizeHeader(key));

    const categoricalColumns = [];
    const categoryLike = /chronicleitemtype|chronicle|itemtype|type|category|behaviour|behavior|code|kind|classification|outcome|result|status/i;
    for (const k of dataKeys) {
      if (isHidden(k)) continue;
      const n = uniqueByCol[k].size;
      if (n >= 2 && n <= 50 && !numericByCol[k]) categoricalColumns.push({ key: k, uniqueCount: n });
    }
    categoricalColumns.sort((a, b) => a.uniqueCount - b.uniqueCount);
    let primaryCategoryKey = null;
    for (const c of categoricalColumns) {
      const norm = normalizeHeader(c.key).replace(/\s/g, "");
      if (norm.includes("chronicleitemtype") || norm.includes("chronicle") || categoryLike.test(normalizeHeader(c.key))) {
        primaryCategoryKey = c.key;
        break;
      }
    }
    if (!primaryCategoryKey && categoricalColumns.length > 0) primaryCategoryKey = categoricalColumns[0].key;

    let detailColumnKey = dataKeys.find((k) => !isHidden(k) && /details|overview/i.test(normalizeHeader(k)));
    if (!detailColumnKey && categoricalColumns.length > 1) {
      const catKeys = categoricalColumns.map((c) => c.key);
      detailColumnKey = catKeys.find((k) => k !== primaryCategoryKey) || null;
    }

    function isRecordedOnlyColumn(n) {
      const x = n.replace(/\s/g, "");
      return (x.includes("recorded") || x.includes("recording")) && !x.includes("occured") && !x.includes("occurred");
    }
    const occuredTimestampKey = dataKeys.find((k) => {
      const n = normalizeHeader(k).replace(/\s/g, "");
      if (isRecordedOnlyColumn(n)) return false;
      return n.includes("occuredtimestamp") || n.includes("occurredtimestamp")
        || n.includes("timeoccured") || n.includes("timeoccurred")
        || n.includes("occuredtime") || n.includes("occurredtime")
        || (n.includes("occured") && (n.includes("time") || n.includes("date")))
        || (n.includes("occurred") && (n.includes("time") || n.includes("date")));
    }) || dataKeys.find((k) => {
      const n = normalizeHeader(k);
      if (isRecordedOnlyColumn(n.replace(/\s/g, ""))) return false;
      if (!/time|when|date|timestamp/i.test(n)) return false;
      const colIndex = headers.indexOf(k);
      let withTime = 0, sample = 0;
      for (let r = 1; r < Math.min(rows.length, 101); r++) {
        const val = rows[r][colIndex];
        if (val != null && String(val).trim() !== "") {
          sample++;
          if (parseTimestampToDate(val)) withTime++;
        }
      }
      return sample > 0 && withTime / sample >= 0.3;
    }) || null;

    const columnLKey = resolveChronicleColumnLKey(headers, dataKeys);
    return {
      nameKey: nameKey || keys[0],
      nameColIndex,
      dateKey,
      occuredTimestampKey,
      dataColumns: dataKeys.filter((k) => !isHidden(k)),
      categoricalColumns: categoricalColumns.map((c) => c.key),
      primaryCategoryKey,
      detailColumnKey: detailColumnKey || null,
      columnLKey: columnLKey || null,
    };
  }

  function resolveChronicleColumnLKey(headers, dataKeys) {
    const templateHeader = (dataKeys || []).find((key) => {
      const normalized = normalizeHeader(key).replace(/\s/g, "");
      return normalized.includes("chronicleitemtype")
        || normalized.includes("chronicletype")
        || normalized.includes("itemtype")
        || normalized.includes("entrytype")
        || /template|chronicle/.test(normalizeHeader(key));
    });
    if (templateHeader) return templateHeader;
    return headers.length > 11 && headers[11] != null ? String(headers[11]).trim() : null;
  }

  function findNameKey(headers) {
    const keys = headers.map((h) => (h != null ? String(h).trim() : ""));
    const normal = keys.map(normalizeHeader);
    // Each alternative is anchored. The previous pattern left "student" unanchored, so a
    // "Student Id" column ahead of "Student Name" was chosen as the student's name.
    const namePattern = /^((student|learner|pupil)\s*)?(full\s*)?name$|^(student|learner|pupil)$/;
    for (let i = 0; i < keys.length; i++) {
      if (keys[i] && namePattern.test(normal[i])) return keys[i];
    }
    return keys[0] || null;
  }

  /**
   * Parse a whole CSV document into rows of fields.
   * Quote state is tracked across newlines, so a quoted field may contain line
   * breaks — which Chronicle "Details" and "Overview" notes routinely do.
   * Input must already have \r\n and \r normalised to \n.
   */
  function parseCSVRows(text) {
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else inQuotes = false;
        } else field += c;
      } else if (c === '"') {
        inQuotes = true;
      } else if (c === ",") {
        row.push(field.trim());
        field = "";
      } else if (c === "\n") {
        row.push(field.trim());
        field = "";
        rows.push(row);
        row = [];
      } else field += c;
    }
    row.push(field.trim());
    rows.push(row);
    // Drop rows that are entirely empty (trailing newline, blank separator lines).
    return rows.filter((r) => r.length > 1 || r[0] !== "");
  }

  function parseCSVFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const text = (e.target.result || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
          const rows = parseCSVRows(text);
          if (!rows.length) {
            resolve({ studentsByName: [], schema: null });
            return;
          }
          const headers = rows[0];
          const nameKey = findNameKey(headers);
          const nameColIndex = nameKey ? headers.indexOf(nameKey) : 0;

          let skippedRows = 0;
          const grouped = new Map();
          const keys = headers.map((h) => (h != null ? String(h).trim() : ""));
          for (let i = 1; i < rows.length; i++) {
            try {
              const row = rows[i];
              if (!row || !row.length) continue;
              const rawName = row[nameColIndex] != null ? String(row[nameColIndex]).trim() : "";
              if (!rawName) { skippedRows += 1; continue; }
              const mergeKey = normalizeNameForMerge(rawName);
              const entry = {};
              keys.forEach((k, j) => {
                if (!k) return;
                try {
                  entry[k] = row[j] != null ? String(row[j]).trim() : "";
                } catch (cellErr) {
                  entry[k] = "";
                }
              });
              if (!grouped.has(mergeKey)) {
                grouped.set(mergeKey, { displayName: rawName, entries: [] });
              } else {
                const bucket = grouped.get(mergeKey);
                bucket.displayName = pickPreferredStudentDisplayName(bucket.displayName, rawName);
              }
              grouped.get(mergeKey).entries.push(entry);
            } catch (rowErr) {
              skippedRows += 1;
              console.warn("Skipping malformed Chronicle CSV row at index", i, rowErr);
            }
          }

          const studentsByName = Array.from(grouped.values()).map((bucket) => {
            const meta = extractStudentMeta(bucket.entries, keys);
            return {
              name: bucket.displayName,
              entries: bucket.entries,
              yearLevel: meta.yearLevel,
              classGroup: meta.classGroup,
              studentId: meta.studentId,
            };
          });
          const schema = inferSchema(headers, rows, nameKey);

          resolve({ studentsByName, schema, skippedRows });
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsText(file, "UTF-8");
    });
  }

  function mean(arr) {
    if (!arr.length) return 0;
    const sum = arr.reduce((a, b) => a + b, 0);
    return sum / arr.length;
  }

  function computeCohortAverages(students, sch) {
    if (!sch || !students || !students.length) return null;
    const n = students.length;
    const { primaryCategoryKey, detailColumnKey, dateKey, occuredTimestampKey } = sch;
    const primaryCategoryLists = {};
    const trendLists = {};
    let heatmapLists = null;
    const sectionDetailsLists = {};

    // Primary category: one value per student per label (0 if none). Mean over all students.
    if (primaryCategoryKey) {
      const allLabels = new Set();
      students.forEach(({ entries }) => {
        getCountsByValue(entries, primaryCategoryKey).forEach(([label]) => allLabels.add(label));
      });
      allLabels.forEach((label) => { primaryCategoryLists[label] = []; });
      students.forEach(({ entries }) => {
        const countByLabel = {};
        getCountsByValue(entries, primaryCategoryKey).forEach(([label, count]) => { countByLabel[label] = count; });
        allLabels.forEach((label) => primaryCategoryLists[label].push(countByLabel[label] || 0));
      });
    }
    // Trend: one value per student per period (0 if none). Mean over all students.
    if (dateKey) {
      const allPeriods = new Set();
      students.forEach(({ entries }) => {
        getTrendData(entries, dateKey).forEach(([period]) => allPeriods.add(period));
      });
      allPeriods.forEach((p) => { trendLists[p] = []; });
      students.forEach(({ entries }) => {
        const countByPeriod = {};
        getTrendData(entries, dateKey).forEach(([period, count]) => { countByPeriod[period] = count; });
        allPeriods.forEach((p) => trendLists[p].push(countByPeriod[p] || 0));
      });
    }
    // Heatmap: one value per student per (day, period). Mean over all students.
    students.forEach(({ entries }) => {
      if (occuredTimestampKey) {
        const matrix = getHeatmapMatrix(entries, occuredTimestampKey);
        if (!heatmapLists) heatmapLists = {};
        for (let d = 1; d <= 5; d++) {
          if (!heatmapLists[d]) heatmapLists[d] = {};
          for (let p = 0; p < HEATMAP_PERIODS.length; p++) {
            if (!heatmapLists[d][p]) heatmapLists[d][p] = [];
            heatmapLists[d][p].push(matrix[d][p] || 0);
          }
        }
      }
    });
    // Section details: one value per student per (catVal, detailVal) (0 if none). Mean over all students.
    if (primaryCategoryKey && detailColumnKey) {
      const allPairs = new Map();
      students.forEach(({ entries }) => {
        const byValue = getEntriesByValue(entries, primaryCategoryKey);
        Object.entries(byValue).forEach(([catVal, rows]) => {
          getCountsByValue(rows, detailColumnKey).forEach(([detailVal]) => {
            const key = catVal + "\0" + detailVal;
            if (!allPairs.has(key)) allPairs.set(key, { catVal, detailVal });
          });
        });
      });
      allPairs.forEach((val) => {
        const { catVal, detailVal } = val;
        if (!sectionDetailsLists[catVal]) sectionDetailsLists[catVal] = {};
        sectionDetailsLists[catVal][detailVal] = [];
      });
      students.forEach(({ entries }) => {
        const byValue = getEntriesByValue(entries, primaryCategoryKey);
        const countByPair = {};
        Object.entries(byValue).forEach(([catVal, rows]) => {
          getCountsByValue(rows, detailColumnKey).forEach(([detailVal, count]) => {
            const key = catVal + "\0" + detailVal;
            countByPair[key] = (countByPair[key] || 0) + count;
          });
        });
        allPairs.forEach((val, key) => {
          const { catVal, detailVal } = val;
          sectionDetailsLists[catVal][detailVal].push(countByPair[key] || 0);
        });
      });
    }

    const primaryCategory = {};
    Object.keys(primaryCategoryLists).forEach((k) => { primaryCategory[k] = Math.round(mean(primaryCategoryLists[k]) * 100) / 100; });
    const trend = {};
    Object.keys(trendLists).forEach((k) => { trend[k] = Math.round(mean(trendLists[k]) * 100) / 100; });
    let heatmap = null;
    if (heatmapLists) {
      heatmap = {};
      for (let d = 1; d <= 5; d++) {
        heatmap[d] = {};
        for (let p = 0; p < HEATMAP_PERIODS.length; p++) heatmap[d][p] = Math.round(mean(heatmapLists[d][p]) * 100) / 100;
      }
    }
    const sectionDetails = {};
    Object.keys(sectionDetailsLists).forEach((catVal) => {
      sectionDetails[catVal] = {};
      Object.keys(sectionDetailsLists[catVal]).forEach((detailVal) => {
        sectionDetails[catVal][detailVal] = Math.round(mean(sectionDetailsLists[catVal][detailVal]) * 100) / 100;
      });
    });
    return { primaryCategory, trend, heatmap, sectionDetails, n };
  }

  function stdDev(arr) {
    if (!arr.length) return 0;
    const m = mean(arr);
    const sq = arr.reduce((a, x) => a + (x - m) * (x - m), 0);
    return Math.sqrt(sq / arr.length);
  }

  /** Assign students to Tier 1 (below avg), Tier 2 (around avg), Tier 3 (above avg), Tier 4 (highest need — up to ten students, all with a non-zero count). getCount(student) returns the metric count for that student. */
  function computeTiers(studentsByName, getCount) {
    const withCount = studentsByName.map((s) => ({ name: s.name, count: getCount(s) }));
    const counts = withCount.map((x) => x.count);
    const avg = mean(counts);
    const sd = stdDev(counts);
    const band = Math.max(sd * 0.25, 0.5);
    const sorted = [...withCount].sort((a, b) => b.count - a.count);
    // Tier 4 is the most-intensive-support band. A student with no recorded incidents
    // must never appear in it — previously the top ten by rank were taken unconditionally,
    // so in any cohort of ten or fewer every student landed here.
    const tier4 = sorted.filter((x) => x.count > 0).slice(0, 10);
    const inTier4 = new Set(tier4);
    const rest = sorted.filter((x) => !inTier4.has(x));
    const tier1 = rest.filter((x) => x.count < avg - band);
    const tier2 = rest.filter((x) => x.count >= avg - band && x.count <= avg + band);
    const tier3 = rest.filter((x) => x.count > avg + band);
    return { tier1, tier2, tier3, tier4, mean: avg };
  }

  /** Students with Run (Classes Run) < 10 — not enrolled in classes. Returns array of { name, run } */
  function getAttendanceLowRunStudents(studentsByName, keyMap) {
    const runKey = keyMap && keyMap.run;
    if (!runKey) return [];
    return studentsByName.filter((s) => {
      const row = s.entries.length ? s.entries[s.entries.length - 1] : null;
      if (!row || row[runKey] == null) return false;
      const n = parseFloat(String(row[runKey]).replace(/,/g, "").trim());
      return !isNaN(n) && n < 10;
    }).map((s) => {
      const row = s.entries.length ? s.entries[s.entries.length - 1] : null;
      const runVal = row && row[runKey] != null ? String(row[runKey]).trim() : "";
      return { name: s.name, run: runVal };
    });
  }

  /** Attendance tiers by SchlPercentage: Tier 1 >80%, Tier 2 >60%, Tier 3 >40%, Tier 4 ≤40%. Returns { tier1, tier2, tier3, tier4 } (each array of { name, pct }). */
  function computeAttendanceTiersByPercentage(studentsByName, keyMap) {
    const withPct = studentsByName.map((s) => {
      let pct = null;
      if (keyMap && s.entries && s.entries.length) {
        for (let i = s.entries.length - 1; i >= 0; i--) {
          pct = deriveAttendanceRateFromRow(s.entries[i], keyMap);
          if (pct !== null) break;
        }
      }
      return { name: s.name, pct };
    }).filter((x) => x.pct != null);
    const tier1 = withPct.filter((x) => x.pct > 80);
    const tier2 = withPct.filter((x) => x.pct > 60 && x.pct <= 80);
    const tier3 = withPct.filter((x) => x.pct > 40 && x.pct <= 60);
    const tier4 = withPct.filter((x) => x.pct <= 40);
    return { tier1, tier2, tier3, tier4 };
  }

  function refreshAfterDataLoad() {
    schema = behaviourData.schema;
    syncSchoolState();
    mergeOperationalCountsIntoMasterDirectory();
    refreshScopedCohortAverages();
    searchInput.disabled = schoolState.allStudents.length === 0;
    if (schoolState.allStudents.length > 0) {
      showLandingHub();
      // Do not eagerly render Action Centre / Behaviour / Snapshot tabs on upload —
      // those heavy views hydrate only when their tab is selected (switchView).
    } else {
      showUploadGuide();
      if (groupSummaryBehaviourEl) groupSummaryBehaviourEl.classList.add("hidden");
      if (groupSummaryAttendanceEl) groupSummaryAttendanceEl.classList.add("hidden");
    }
    updateDashboardView();
    if (selectedStudent && layoutPhase === "dashboard" && schoolState.currentScope.level === "student") {
      const freshStudent = lookupStudentByKey(getStudentKey(selectedStudent));
      if (freshStudent) {
        selectedStudent = buildStudentViewRecord(freshStudent);
        renderStudentInterventionMatrix(selectedStudent);
      }
    }
  }

  function setBehaviourResult(result) {
    behaviourData = { studentsByName: result.studentsByName || [], schema: result.schema || null };
    let statusDetail = "";
    if (masterStudentDirectory.size > 0) {
      const linkResult = linkBehaviourDataToMasterDirectory(behaviourData);
      if (linkResult && linkResult.orphaned > 0) {
        statusDetail = ` Linked to attendance roster; ${linkResult.orphaned} Chronicle name(s) had no attendance match.`;
      } else if (linkResult) {
        statusDetail = " Linked to attendance master directory.";
      }
    }
    uploadStatusBehaviour.textContent = result.studentsByName.length
      ? `Loaded ${result.studentsByName.length} student(s) from behaviour data.${statusDetail}`
      : "No students found. Use a file with headers; first column or a column named like 'Name' is used for the student.";
    uploadStatusBehaviour.className = "upload-status " + (result.studentsByName.length ? "success" : "warning");
    if (result.studentsByName.length) {
      // "template" is included because inferSchema itself accepts /template|chronicle/,
      // so omitting it would false-warn on a legitimate export whose category column is
      // named "Template".
      const categoryKey = result.schema && result.schema.primaryCategoryKey;
      const looksLikeChronicle = categoryKey
        && /chronicle|behaviour|behavior|template|type|category/i.test(String(categoryKey));
      if (!looksLikeChronicle) {
        uploadStatusBehaviour.textContent +=
          " This does not look like a Chronicle behaviour export — no behaviour category column was found. Check you selected the right file.";
        uploadStatusBehaviour.className = "upload-status warning";
      }
      if (result.skippedRows > 0) {
        uploadStatusBehaviour.textContent += ` ${result.skippedRows} row(s) could not be read and were skipped.`;
        uploadStatusBehaviour.className = "upload-status warning";
      }
    }
    refreshAfterDataLoad();
    // Audit: raw Chronicle template hits from the uploaded CSV (schema already applied).
    const templateCounts = computeParsedChronicleTemplateCounts(behaviourData);
    schoolChronicleTemplateCounts = templateCounts;
  }

  function setAttendanceResult(result) {
    const raw = result.studentsByName || [];
    const byKey = new Map();
    raw.forEach((s) => {
      const cleanName = stripCodeFromName(s.name);
      if (!cleanName) return;
      const mergeKey = getStudentMergeKey({
        name: cleanName,
        studentId: s.studentId || null,
      });
      if (!byKey.has(mergeKey)) {
        byKey.set(mergeKey, {
          name: cleanName,
          entries: [],
          yearLevel: s.yearLevel || null,
          classGroup: s.classGroup || null,
          studentId: s.studentId || null,
        });
      } else {
        const bucket = byKey.get(mergeKey);
        bucket.name = pickPreferredStudentDisplayName(bucket.name, cleanName);
        if (!bucket.studentId && s.studentId) bucket.studentId = s.studentId;
        if (!bucket.yearLevel && s.yearLevel) bucket.yearLevel = s.yearLevel;
        if (!bucket.classGroup && s.classGroup) bucket.classGroup = s.classGroup;
      }
      const bucket = byKey.get(mergeKey);
      const incoming = s.entries || [];
      if (incoming.length) {
        const attKeyMap = result.schema ? getAttendanceKeyMap(result.schema) : null;
        const combined = bucket.entries.length ? bucket.entries.concat(incoming) : incoming;
        const summaryRow = pickAttendanceSummaryRow(combined, attKeyMap) || combined[combined.length - 1];
        bucket.entries = summaryRow ? [summaryRow] : [];
      }
    });
    const studentsByName = Array.from(byKey.values());
    attendanceData = { studentsByName, schema: result.schema || null };
    rebuildMasterDirectoryFromAttendance(attendanceData);
    if (behaviourData.studentsByName.length) {
      linkBehaviourDataToMasterDirectory(behaviourData);
    }
    uploadStatusAttendance.textContent = studentsByName.length
      ? `Loaded ${studentsByName.length} unique student(s) into master directory from attendance.`
      : "No students found. Use a file with headers; first column or a column named like 'Name' is used for the student.";
    uploadStatusAttendance.className = "upload-status " + (studentsByName.length ? "success" : "warning");
    if (studentsByName.length) {
      const keyMap = getAttendanceKeyMap(attendanceData.schema);
      const hasAttendanceColumns = keyMap && (keyMap.prsnt || keyMap.run || keyMap.schlpercentage);
      if (!hasAttendanceColumns) {
        uploadStatusAttendance.textContent +=
          " This does not look like an attendance export — no attendance columns were found. Check you selected the right file.";
        uploadStatusAttendance.className = "upload-status warning";
      }
      if (result.skippedRows > 0) {
        uploadStatusAttendance.textContent += ` ${result.skippedRows} row(s) could not be read and were skipped.`;
        uploadStatusAttendance.className = "upload-status warning";
      }
    }
    refreshAfterDataLoad();
  }

  if (fileInputBehaviour) {
    fileInputBehaviour.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      uploadStatusBehaviour.textContent = "Loading…";
      uploadStatusBehaviour.className = "upload-status";
      parseCSVFile(file)
        .then(setBehaviourResult)
        .catch((err) => {
          uploadStatusBehaviour.textContent = "Error: " + (err.message || "Could not read file.");
          uploadStatusBehaviour.className = "upload-status error";
        });
      fileInputBehaviour.value = "";
    });
  }
  if (fileInputAttendance) {
    fileInputAttendance.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      uploadStatusAttendance.textContent = "Loading…";
      uploadStatusAttendance.className = "upload-status";
      parseCSVFile(file)
        .then(setAttendanceResult)
        .catch((err) => {
          uploadStatusAttendance.textContent = "Error: " + (err.message || "Could not read file.");
          uploadStatusAttendance.className = "upload-status error";
        });
      fileInputAttendance.value = "";
    });
  }
  function getInitials(name) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }

  /**
   * Escape a value for insertion into HTML — text or attribute.
   * The previous DOM-based version did not escape quotes, which is fine in text but
   * lets a quote in a Chronicle category break out of a title="…" attribute.
   * Safe for every call site: this output is only ever interpolated into markup,
   * never assigned to textContent, .value or setAttribute.
   */
  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderStudentList(filter) {
    if (schoolState.allStudents.length === 0) {
      studentListEl.innerHTML = '<div class="list-placeholder">Select a behaviour and/or attendance data file to see students.</div>';
      return;
    }

    const list = getRosterStudents(filter);
    const scope = schoolState.currentScope;
    studentListEl.innerHTML = "";

    if (list.length === 0) {
      const el = document.createElement("div");
      el.className = "no-results";
      el.textContent = scope.level === "year"
        ? "No students in Year " + scope.year + " match your search."
        : scope.level === "class"
          ? "No students in " + scope.class + " match your search."
          : "No students match your search.";
      studentListEl.appendChild(el);
      return;
    }

    list.forEach((student) => {
      const li = document.createElement("li");
      li.className = "student-item";
      const parts = [];
      if (student.behaviourEntries.length) parts.push(student.behaviourEntries.length + " behaviour");
      if (student.attendanceEntries.length) parts.push(student.attendanceEntries.length + " attendance");
      const sub = parts.length ? parts.join(" · ") : "0 records";
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("data-student-id", getStudentKey(student));
      if (student.classGroup || student.class) {
        button.setAttribute("data-student-class", student.classGroup || student.class);
      }
      button.innerHTML = `<span class="student-item-name">${escapeHtml(student.name)}</span><span class="student-item-entries">${escapeHtml(sub)}</span>`;
      button.addEventListener("click", () => selectStudent(student));
      if (selectedStudent && getStudentKey(selectedStudent) === getStudentKey(student)) {
        button.setAttribute("aria-current", "true");
      }
      li.appendChild(button);
      studentListEl.appendChild(li);
    });
  }

  function getCountsByValue(entries, columnKey) {
    if (!columnKey) return [];
    const counts = {};
    entries.forEach((e) => {
      const v = e[columnKey] != null ? String(e[columnKey]).trim() : "";
      const label = v || "(blank)";
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }

  const STOP_WORDS = new Set([
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "have", "in", "is", "it", "its",
    "of", "on", "or", "that", "the", "this", "to", "was", "were", "will", "with", "the", "but", "not", "you",
    "all", "can", "had", "her", "his", "they", "we", "been", "being", "did", "do", "does", "into", "more",
    "than", "them", "then", "when", "which", "who", "your",
  ]);

  function tokenizeDetailText(text) {
    const t = (text != null ? String(text) : "").toLowerCase();
    return t.replace(/[^\w\s']/g, " ").split(/\s+/).filter(Boolean);
  }

  function hasNonStopWord(words) {
    return words.some((w) => w.length >= 2 && !STOP_WORDS.has(w));
  }

  /** Common phrases (2–3 word groups) in details, e.g. "late to class". */
  function getCommonPhrases(rows, detailColumnKey, limit) {
    if (!detailColumnKey || !rows.length) return [];
    const count = {};
    rows.forEach((e) => {
      const words = tokenizeDetailText(e[detailColumnKey]);
      for (let n = 2; n <= 3; n++) {
        for (let i = 0; i <= words.length - n; i++) {
          const phraseWords = words.slice(i, i + n);
          if (!hasNonStopWord(phraseWords)) continue;
          const phrase = phraseWords.join(" ");
          if (phrase.length < 4) continue;
          count[phrase] = (count[phrase] || 0) + 1;
        }
      }
    });
    return Object.entries(count)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit || 15);
  }

  /** Disruptive keywords for whole-document search and for Disruptive-entries breakdown. */
  const DISRUPTIVE_PRIORITY_PHRASES = [
    "late", "bag in class", "missing learning equipment", "no learning equipment",
    "off-task", "inappropriate language", "back chatting",
    "refusal to follow instructions", "taking others' belongings", "affect",
  ];

  /** For Unsafe entries, always look for and count these keywords/phrases in the details. */
  const UNSAFE_PRIORITY_PHRASES = [
    "truant", "theft", "fighting", "physical abuse", "verbal abuse", "damage",
    "bullying", "substance", "dangerous", "hate", "extreme",
  ];

  function normalizedTextForMatch(str) {
    return (str != null ? String(str) : "").toLowerCase().replace(/'/g, "").trim();
  }

  function detailContainsPhrase(detailText, phrase) {
    const text = normalizedTextForMatch(detailText);
    const normalizedPhrase = normalizedTextForMatch(phrase);
    return normalizedPhrase.length > 0 && text.includes(normalizedPhrase);
  }

  /** Count how many times each disruptive keyword appears in the whole document (all entries, all text). */
  function getDisruptiveKeywordCountsWholeDocument(entries, schema) {
    if (!schema || !entries.length) return [];
    const keywords = DISRUPTIVE_PRIORITY_PHRASES.slice();
    const counts = {};
    keywords.forEach((k) => { counts[k] = 0; });
    const keysToSearch = schema.dataColumns && schema.dataColumns.length > 0
      ? schema.dataColumns
      : (schema.detailColumnKey ? [schema.detailColumnKey] : []);
    entries.forEach((row) => {
      const text = keysToSearch.map((k) => (row[k] != null ? String(row[k]) : "")).join(" ");
      keywords.forEach((keyword) => {
        const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp("\\b" + escaped + "\\b", "gi");
        const matches = text.match(regex);
        if (matches) counts[keyword] += matches.length;
      });
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }

  /** Count how many times each unsafe keyword appears in the whole document (all entries, all text). Searches every column so one big string of text is fully searched. */
  function getUnsafeKeywordCountsWholeDocument(entries, schema) {
    if (!schema || !entries.length) return [];
    const keywords = UNSAFE_PRIORITY_PHRASES.slice();
    const counts = {};
    keywords.forEach((k) => { counts[k] = 0; });
    const keysToSearch = schema.dataColumns && schema.dataColumns.length > 0
      ? schema.dataColumns
      : (schema.detailColumnKey ? [schema.detailColumnKey] : []);
    entries.forEach((row) => {
      const text = keysToSearch.map((k) => (row[k] != null ? String(row[k]) : "")).join(" ");
      keywords.forEach((keyword) => {
        const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp("\\b" + escaped + "\\b", "gi");
        const matches = text.match(regex);
        if (matches) counts[keyword] += matches.length;
      });
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }

  /**
   * Discover key information from the details column: get top phrases, assign each row to the
   * first matching phrase (by frequency order), count by that. Rows matching none go to "Other".
   * For Disruptive, priorityPhrases (e.g. "Behaviours that affect others learning") are checked first.
   */
  function getDiscoveredKeyCounts(rows, detailColumnKey, phraseLimit, priorityPhrases) {
    if (!detailColumnKey || !rows.length) return [];
    const phraseList = getCommonPhrases(rows, detailColumnKey, phraseLimit || 25);
    const phrasesByFreq = phraseList.map((p) => p[0]);
    if (priorityPhrases && priorityPhrases.length > 0) {
      priorityPhrases.forEach((p) => {
        if (p && !phrasesByFreq.includes(p)) phrasesByFreq.unshift(p);
      });
    }
    if (phrasesByFreq.length === 0) return [];
    const counts = {};
    phraseList.forEach(([p]) => { counts[p] = 0; });
    (priorityPhrases || []).forEach((p) => { if (p) counts[p] = 0; });
    counts["Other"] = 0;
    rows.forEach((e) => {
      const rawText = e[detailColumnKey] != null ? String(e[detailColumnKey]) : "";
      const text = rawText.toLowerCase();
      let assigned = false;
      for (let i = 0; i < phrasesByFreq.length; i++) {
        const phrase = phrasesByFreq[i];
        const isPriority = priorityPhrases && priorityPhrases.includes(phrase);
        const matches = isPriority
          ? detailContainsPhrase(rawText, phrase)
          : text.includes(phrase.toLowerCase());
        if (matches) {
          counts[phrase] = (counts[phrase] || 0) + 1;
          assigned = true;
          break;
        }
      }
      if (!assigned) counts["Other"] += 1;
    });
    return Object.entries(counts)
      .filter(([, c]) => c > 0)
      .sort((a, b) => b[1] - a[1]);
  }

  function getTrendData(entries, dateKey) {
    if (!dateKey) return [];
    const byPeriod = {};
    entries.forEach((e) => {
      let raw = e[dateKey] || "";
      let period = raw;
      if (raw.length >= 7) period = raw.substring(0, 7);
      else if (raw.length >= 4) period = raw.substring(0, 4);
      if (period) byPeriod[period] = (byPeriod[period] || 0) + 1;
    });
    return Object.entries(byPeriod).sort((a, b) => String(a[0]).localeCompare(b[0]));
  }

  function getPeriodFromEntry(e, dateKey) {
    const raw = e[dateKey] || "";
    if (raw.length >= 7) return raw.substring(0, 7);
    if (raw.length >= 4) return raw.substring(0, 4);
    return raw || null;
  }

  function getTrendDataForFocusTypes(entries, dateKey, categoryKey) {
    if (!dateKey || !categoryKey) return { periods: [], series: [] };
    const periodSet = new Set();
    entries.forEach((e) => {
      const p = getPeriodFromEntry(e, dateKey);
      if (p) periodSet.add(p);
    });
    const periods = Array.from(periodSet).sort((a, b) => String(a).localeCompare(b));
    const series = TREND_FOCUS.map((focus) => {
      const byPeriod = {};
      periods.forEach((p) => { byPeriod[p] = 0; });
      entries.forEach((e) => {
        const p = getPeriodFromEntry(e, dateKey);
        if (!p) return;
        const catVal = (e[categoryKey] || "").trim();
        if (focus.match(catVal)) byPeriod[p] = (byPeriod[p] || 0) + 1;
      });
      return { label: focus.label, color: focus.color, data: periods.map((p) => byPeriod[p] || 0) };
    });
    return { periods, series };
  }

  function getEntriesByValue(entries, columnKey) {
    if (!columnKey) return { "(all)": entries };
    const byValue = {};
    entries.forEach((e) => {
      const v = e[columnKey] != null ? String(e[columnKey]).trim() : "";
      const label = v || "(blank)";
      if (!byValue[label]) byValue[label] = [];
      byValue[label].push(e);
    });
    return byValue;
  }

  function isYearLevelScopeActive() {
    const scope = schoolState.currentScope;
    return scope.level === "year" && scope.year != null && String(scope.year).trim() !== "";
  }

  function getOperationalTierKey(domain, tier) {
    const config = OPERATIONAL_TRACKING_CONFIG[domain];
    if (!config) return null;
    return config.tierKeyPrefix + tier;
  }

  function getWanderingComplianceCounts(student) {
    const source = student || selectedStudent || {};
    let parsedMissing = 0;
    let parsedLeft = 0;
    if (source.behaviourEntries && source.behaviourEntries.length) {
      const metrics = countGranularBehaviourMetrics({ behaviourEntries: source.behaviourEntries });
      parsedMissing = Math.max(0, Number(metrics.wanderingMissingNow || 0));
      parsedLeft = Math.max(0, Number(metrics.wanderingLeftClass || 0));
    }
    const storedMissing = Math.max(0, Number(source.wanderingMissingNow || 0));
    const storedLeft = Math.max(0, Number(source.wanderingLeftClass || 0));
    return {
      wanderingMissingNow: Math.max(parsedMissing, storedMissing),
      wanderingLeftClass: Math.max(parsedLeft, storedLeft),
    };
  }

  function findWanderingSummaryMetricByChartLabel(chartLabel) {
    return WANDERING_SUMMARY_CHART_METRICS.find((m) => m.chartLabel === chartLabel) || null;
  }

  function resolveWanderingSummaryChartLabelIndex(chart, metric) {
    if (!chart || !metric) return -1;
    const labels = chart.data.labels || [];
    let idx = labels.indexOf(metric.chartLabel);
    if (idx >= 0) return idx;
    idx = labels.indexOf(metric.tooltipLabel);
    if (idx >= 0) {
      labels[idx] = metric.chartLabel;
      return idx;
    }
    return -1;
  }

  function resolveSummaryDashboardBucket(rawLabel) {
    const raw = String(rawLabel || "").trim();
    if (!raw || isHiddenEntryType(raw)) return null;
    const normalized = raw.toLowerCase();
    const display = getEntryTypeDisplayLabel(raw);
    const displayNorm = display.toLowerCase();
    const combined = normalized + " " + displayNorm;

    if (normalized === "attendance" || displayNorm === "class pass") {
      return { side: "support", label: "Class Pass" };
    }
    if (normalized === "mobile phone" || displayNorm === "phone log") {
      return { side: "support", label: "Phone Log" };
    }
    if (/carer|student communication|parent communication|parent contact|contact home|\bparent\b/.test(combined)) {
      return { side: "support", label: "Carer / Student Communication" };
    }
    if (/positive behaviour entry|positive behavior entry/.test(normalized) || displayNorm === "positives") {
      return { side: "support", label: "Positives" };
    }
    if (normalized === "behaviour entry" || displayNorm === "behaviour") {
      return { side: "behavior", label: "Behaviour" };
    }
    if (/behaviour support|behavior support/.test(combined)) {
      return { side: "behavior", label: "Behaviour Support" };
    }
    if (normalized === "wanderers" || displayNorm === "wandering" || /^wandering$/i.test(normalized)) {
      return { side: "behavior", label: "Wandering (Total)" };
    }
    return null;
  }

  function buildSummaryDashboardChartData(side, entries, fixedLabels) {
    const primaryCategoryKey = schema ? schema.primaryCategoryKey : null;
    const studentCounts = primaryCategoryKey ? getCountsByValue(entries, primaryCategoryKey) : [];
    const studentByLabel = {};
    const medianByLabel = {};
    fixedLabels.forEach((label) => {
      studentByLabel[label] = 0;
      medianByLabel[label] = 0;
    });

    studentCounts.forEach(([rawLabel, count]) => {
      const bucket = resolveSummaryDashboardBucket(rawLabel);
      if (bucket && bucket.side === side) {
        studentByLabel[bucket.label] += Number(count || 0);
      }
    });

    if (cohortAverages && cohortAverages.primaryCategory) {
      Object.entries(cohortAverages.primaryCategory).forEach(([rawLabel, avg]) => {
        const bucket = resolveSummaryDashboardBucket(rawLabel);
        if (bucket && bucket.side === side) {
          medianByLabel[bucket.label] += Number(avg || 0);
        }
      });
    }

    if (side === "behavior") {
      const wanderCounts = getWanderingComplianceCounts(selectedStudent);
      studentByLabel["Wandering (Prev Class)"] = Number(wanderCounts.wanderingMissingNow || 0);
      studentByLabel["Wandering (No Perm)"] = Number(wanderCounts.wanderingLeftClass || 0);
      const wanderingAvgs = getWanderingSummaryCohortAverages();
      medianByLabel["Wandering (Prev Class)"] = Number(wanderingAvgs.wanderingMissingNow || 0);
      medianByLabel["Wandering (No Perm)"] = Number(wanderingAvgs.wanderingLeftClass || 0);
    }

    return {
      labels: fixedLabels.slice(),
      studentData: fixedLabels.map((label) => studentByLabel[label]),
      medianData: fixedLabels.map((label) => medianByLabel[label]),
    };
  }

  function summaryDashboardHasRenderableData(entries) {
    const supportData = buildSummaryDashboardChartData("support", entries, SUMMARY_SUPPORT_CHART_LABELS);
    const behaviorData = buildSummaryDashboardChartData("behavior", entries, SUMMARY_BEHAVIOR_CHART_LABELS);
    const hasStudentValues = supportData.studentData.concat(behaviorData.studentData).some((v) => Number(v) > 0);
    const hasCohort = cohortAverages && cohortAverages.primaryCategory && Object.keys(cohortAverages.primaryCategory).length > 0;
    return hasStudentValues || hasCohort;
  }

  function renderSummaryDashboardBarChart(canvasEl, chartData, options) {
    if (!canvasEl) return null;
    const opts = options || {};
    const isBehaviorChart = !!opts.behaviorTheme;
    const labels = chartData.labels || [];
    const safeStudentData = (chartData.studentData || []).map((value) => Number(value || 0));
    const safeMedianData = (chartData.medianData || []).map((value) => Number(value || 0));
    const showAverage = cohortAverages && cohortAverages.primaryCategory;
    const studentBarColor = isBehaviorChart
      ? BEHAVIOR_SUMMARY_STUDENT_BAR_COLOR
      : OVERALL_SUMMARY_STUDENT_BAR_COLOR;
    const studentLabelColor = isBehaviorChart
      ? BEHAVIOR_SUMMARY_STUDENT_LABEL_COLOR
      : OVERALL_SUMMARY_STUDENT_LABEL_COLOR;
    const colors = labels.map(() => studentBarColor);
    const datasets = [
      {
        label: "Student",
        data: safeStudentData,
        backgroundColor: colors,
        borderColor: isBehaviorChart ? BEHAVIOR_SUMMARY_STUDENT_BORDER_COLOR : studentBarColor,
        borderWidth: 1,
        borderRadius: 6,
      },
    ];
    if (showAverage) {
      datasets.push({
        label: "Average",
        data: safeMedianData,
        backgroundColor: "rgba(92, 92, 92, 0.5)",
        borderRadius: 6,
        borderColor: COHORT_AVG_COLOR,
        borderWidth: 1,
      });
    }
    const chart = createChart(canvasEl, {
      type: "bar",
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
          padding: { top: 32, bottom: 36, left: 6, right: 6 },
        },
        plugins: {
          legend: { display: datasets.length > 1 },
          tooltip: {
            callbacks: buildOverallSummaryChartTooltipCallbacks(true),
            titleColor: "#ffffff",
            bodyColor: "#f7fafc",
            backgroundColor: isBehaviorChart ? "rgba(116, 42, 42, 0.94)" : "rgba(30, 45, 58, 0.92)",
            borderColor: isBehaviorChart ? BEHAVIOR_SUMMARY_STUDENT_BORDER_COLOR : "rgba(30, 45, 58, 0.2)",
            borderWidth: 1,
          },
          overallSummaryBarLabels: {
            studentColor: studentLabelColor,
            averageColor: OVERALL_SUMMARY_AVERAGE_LABEL_COLOR,
            boldStudent: !!opts.emphasis,
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { display: false },
            ticks: {
              maxRotation: opts.emphasis ? 50 : 45,
              minRotation: opts.emphasis ? 50 : 45,
              autoSkip: false,
              font: {
                size: opts.emphasis ? 11 : 10,
                weight: opts.emphasis ? "600" : "500",
                family: "'DM Sans', sans-serif",
              },
            },
          },
          y: {
            beginAtZero: true,
            grace: "14%",
            grid: { display: true },
            ticks: { stepSize: 1 },
          },
        },
      },
      plugins: [createOverallSummaryBarLabelsPlugin()],
    });
    chartInstances.push(chart);
    return chart;
  }

  function buildOverallSummaryChartTooltipCallbacks(isOverall) {
    const countLabel = (raw) => (
      Number.isInteger(raw) ? String(raw) : Number(raw).toFixed(2)
    ) + " record(s)";
    if (!isOverall) {
      return {
        label: (context) => context.dataset.label + ": " + countLabel(context.raw),
      };
    }
    return {
      title: (items) => {
        const axisLabel = items[0] && items[0].label != null ? String(items[0].label) : "";
        if (axisLabel === "Wandering (Total)") return "Wandering (total incidents)";
        const metric = findWanderingSummaryMetricByChartLabel(axisLabel);
        return metric ? metric.tooltipLabel : axisLabel;
      },
      label: (context) => context.dataset.label + ": " + countLabel(context.raw),
    };
  }

  function getWanderingSummaryCohortAverages() {
    const averages = {};
    WANDERING_SUMMARY_CHART_METRICS.forEach((metric) => {
      averages[metric.key] = 0;
    });
    let contextualData;
    if (schoolState.currentScope.level === "student") {
      const filters = getActiveScopeFilters();
      contextualData = schoolState.allStudents.filter((s) => studentMatchesScopeFilters(s, filters));
    } else {
      contextualData = getActiveData();
    }
    if (!contextualData || contextualData.length === 0) {
      return averages;
    }
    WANDERING_SUMMARY_CHART_METRICS.forEach((metric) => {
      const values = contextualData.map((student) => {
        const counts = getWanderingComplianceCounts(student);
        return Number(counts[metric.key] || 0);
      });
      averages[metric.key] = Math.round(mean(values) * 100) / 100;
    });
    return averages;
  }

  function appendWanderingMetricsToSummarySeries(labels, studentData, medianData, colors, student) {
    const counts = getWanderingComplianceCounts(student);
    const wanderingAverages = getWanderingSummaryCohortAverages();
    WANDERING_SUMMARY_CHART_METRICS.forEach((metric) => {
      labels.push(metric.chartLabel);
      studentData.push(Number(counts[metric.key] || 0));
      if (medianData) {
        medianData.push(Number(wanderingAverages[metric.key] || 0));
      }
      if (colors) colors.push(OVERALL_SUMMARY_STUDENT_BAR_COLOR);
    });
    return { labels, studentData, medianData, colors };
  }

  function createOverallSummaryBarLabelsPlugin() {
    return {
      id: "overallSummaryBarLabels",
      afterDatasetsDraw(chart) {
        const opts = chart.options.plugins && chart.options.plugins.overallSummaryBarLabels;
        if (!opts) return;
        const ctx = chart.ctx;
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        chart.data.datasets.forEach((dataset, datasetIndex) => {
          const meta = chart.getDatasetMeta(datasetIndex);
          if (!meta || meta.hidden) return;
          const isAverage = datasetIndex === 1;
          const boldStudent = opts.boldStudent && !isAverage;
          ctx.font = isAverage
            ? "600 11px DM Sans, system-ui, sans-serif"
            : (boldStudent
              ? "800 12px DM Sans, system-ui, sans-serif"
              : "700 11px DM Sans, system-ui, sans-serif");
          ctx.fillStyle = isAverage
            ? (opts.averageColor || OVERALL_SUMMARY_AVERAGE_LABEL_COLOR)
            : (opts.studentColor || OVERALL_SUMMARY_STUDENT_LABEL_COLOR);
          meta.data.forEach((bar, i) => {
            const val = Number(dataset.data[i] || 0);
            const text = Number.isInteger(val) ? String(val) : Number(val).toFixed(2);
            const x = bar.x;
            const y = Math.min(bar.y, bar.base) - 5;
            ctx.fillText(text, x, y);
          });
        });
        ctx.restore();
      },
    };
  }

  function refreshOverallSummaryChart() {
    if (!selectedStudent) return;

    const counts = getWanderingComplianceCounts(selectedStudent);
    if (behaviorMetricsChartInstance) {
      const chart = behaviorMetricsChartInstance;
      const dataset = chart.data.datasets[0];
      WANDERING_SUMMARY_CHART_METRICS.forEach((metric) => {
        const labelIndex = resolveWanderingSummaryChartLabelIndex(chart, metric);
        if (labelIndex >= 0) {
          dataset.data[labelIndex] = Number(counts[metric.key] || 0);
        }
      });
      chart.update();
      return;
    }

    if (selectedStudent.behaviourEntries && selectedStudent.behaviourEntries.length && schema) {
      renderChartsFromCSV(selectedStudent.behaviourEntries);
    }
  }

  function renderOperationalTierMatrix(domain, containerEl) {
    if (!containerEl) return;
    const config = OPERATIONAL_TRACKING_CONFIG[domain];
    if (!config) {
      containerEl.innerHTML = "";
      return;
    }
    if (domain === "wandering" && config.metrics && config.metrics.length) {
      if (containerEl.id === "wandering-tier-matrix" && containerEl.children.length) return;
      operationalTierMatricesRendered = true;
      return;
    }
    if (!config.tiers || !config.tiers.length) {
      containerEl.innerHTML = "";
      return;
    }
    containerEl.innerHTML = config.tiers.map((tierDef) => (
      `<div class="tracking-tier-row tier-band tier-${tierDef.tier}" data-tier="${tierDef.tier}">`
      + `<div class="tracking-tier-info">`
      + `<span class="tracking-tier-label">Tier ${tierDef.tier}</span>`
      + `<p class="tracking-tier-desc">${escapeHtml(tierDef.desc)}</p>`
      + `</div>`
      + `<div class="tracking-tier-counter">`
      + `<button type="button" class="tracking-counter-btn" data-tracking-action="decrement" data-tracking-domain="${escapeHtml(domain)}" data-tier="${tierDef.tier}" aria-label="Decrease ${escapeHtml(config.label)} Tier ${tierDef.tier}">−</button>`
      + `<span class="tracking-counter-value" data-tracking-display="${escapeHtml(domain)}" data-tier="${tierDef.tier}">0</span>`
      + `<button type="button" class="tracking-counter-btn" data-tracking-action="increment" data-tracking-domain="${escapeHtml(domain)}" data-tier="${tierDef.tier}" aria-label="Increase ${escapeHtml(config.label)} Tier ${tierDef.tier}">+</button>`
      + `</div>`
      + `</div>`
    )).join("");
  }

  function ensureOperationalTierMatricesRendered() {
    if (operationalTierMatricesRendered) return;
    renderOperationalTierMatrix("attendance", attendanceTierMatrixEl);
    renderOperationalTierMatrix("engagement", engagementTierMatrixEl);
    renderOperationalTierMatrix("wandering", wanderingTierMatrixEl);
    operationalTierMatricesRendered = true;
  }

  function switchOperationalTrackingTab(domain) {
    if (!OPERATIONAL_TRACKING_CONFIG[domain]) return;
    activeOperationalTab = domain;
    if (operationalDataTablist) {
      operationalDataTablist.querySelectorAll(".operational-tab-btn").forEach((btn) => {
        const isActive = btn.getAttribute("data-operational-tab") === domain;
        btn.setAttribute("aria-selected", isActive ? "true" : "false");
      });
    }
    if (operationalTabPanels) {
      operationalTabPanels.querySelectorAll(".operational-tab-panel").forEach((panel) => {
        const isActive = panel.getAttribute("data-operational-panel") === domain;
        panel.classList.toggle("hidden", !isActive);
        panel.hidden = !isActive;
      });
    }
  }

  function refreshOperationalTrackingDisplays(student) {
    ensureOperationalTierMatricesRendered();
    const viewStudent = normalizeStudentRecordWithOperationalTiers(
      loadOperationalCountsForStudent(student || selectedStudent || {})
    );
    if (operationalDataSection) {
      operationalDataSection.classList.toggle("hidden", currentView !== "wandering" || !selectedStudent);
    }
    if (!selectedStudent) return;
    OPERATIONAL_TRACKING_DOMAINS.forEach((domain) => {
      const config = OPERATIONAL_TRACKING_CONFIG[domain];
      if (config.metrics && config.metrics.length) {
        config.metrics.forEach((metricDef) => {
          const value = Math.max(0, Number(viewStudent[metricDef.key] || 0));
          const displayEl = operationalDataSection
            ? operationalDataSection.querySelector(`[data-tracking-display-metric="${metricDef.key}"]`)
            : null;
          if (displayEl) displayEl.textContent = String(value);
        });
      }
      if (!config.tierKeyPrefix) return;
      for (let tier = 1; tier <= OPERATIONAL_TIER_COUNT; tier += 1) {
        const tierKey = config.tierKeyPrefix + tier;
        const value = Math.max(0, Number(viewStudent[tierKey] || 0));
        const displayEl = operationalDataSection
          ? operationalDataSection.querySelector(`[data-tracking-display="${domain}"][data-tier="${tier}"]`)
          : null;
        if (displayEl) displayEl.textContent = String(value);
      }
    });
    switchOperationalTrackingTab(activeOperationalTab);
  }

  function applyOperationalCountDelta(stateKey, delta) {
    if (!selectedStudent || !stateKey) return;

    const master = findMasterDirectoryRecord(selectedStudent);
    const target = master || selectedStudent;
    const nextValue = Math.max(0, Number(target[stateKey] || 0) + delta);
    target[stateKey] = nextValue;
    selectedStudent[stateKey] = nextValue;

    if (master && master !== selectedStudent) {
      master[stateKey] = nextValue;
    }

    const schoolStudent = schoolState.allStudents.find(
      (s) => resolveOperationalStorageKey(s) === resolveOperationalStorageKey(selectedStudent)
    );
    if (schoolStudent) schoolStudent[stateKey] = nextValue;

    persistOperationalCountsForStudent(target);
    refreshOperationalTrackingDisplays(selectedStudent);
    refreshOverallSummaryChart();
  }

  function adjustOperationalMetricCount(metricKey, delta) {
    if (!WANDERING_COMPLIANCE_STATE_KEYS.includes(metricKey)) return;
    applyOperationalCountDelta(metricKey, delta);
  }

  function adjustOperationalTierCount(domain, tier, delta) {
    if (!selectedStudent || !OPERATIONAL_TRACKING_CONFIG[domain]) return;
    const tierKey = getOperationalTierKey(domain, tier);
    if (!tierKey) return;
    applyOperationalCountDelta(tierKey, delta);
  }

  function wireOperationalTrackingHandlers() {
    ensureOperationalTierMatricesRendered();
    switchOperationalTrackingTab(activeOperationalTab);

    if (operationalDataTablist) {
      operationalDataTablist.querySelectorAll(".operational-tab-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const domain = btn.getAttribute("data-operational-tab");
          if (domain) switchOperationalTrackingTab(domain);
        });
      });
    }

    const wanderingTrackingPanel = document.getElementById("operational-panel-wandering");
    if (operationalTabPanels) {
      operationalTabPanels.addEventListener("click", (event) => {
        const btn = event.target.closest(".tracking-counter-btn");
        if (!btn || !operationalTabPanels.contains(btn)) return;
        const hostPanel = btn.closest(".operational-tab-panel");
        if (!hostPanel || hostPanel.hidden || hostPanel.classList.contains("hidden")) return;

        const domain = btn.getAttribute("data-tracking-domain");
        const metricKey = btn.getAttribute("data-tracking-metric");
        const tier = Number(btn.getAttribute("data-tier"));
        const action = btn.getAttribute("data-tracking-action");
        const delta = action === "increment" ? 1 : -1;

        if (metricKey) {
          if (!wanderingTrackingPanel || !wanderingTrackingPanel.contains(btn)) return;
          adjustOperationalMetricCount(metricKey, delta);
          return;
        }
        if (!domain || !Number.isFinite(tier) || !action) return;
        if (hostPanel.getAttribute("data-operational-panel") !== domain) return;
        adjustOperationalTierCount(domain, tier, delta);
      });
    }

    if (btnOperationalStartOver) {
      btnOperationalStartOver.addEventListener("click", () => {
        const confirmed = window.confirm("Reset all operational tracking counters for every student in this browser?");
        if (!confirmed) return;
        clearAllOperationalTrackingData();
      });
    }

    // The button above sits behind three gates — a file must be loaded, the Wandering
    // Tiers view must be open, and a student must be selected — so somebody clearing a
    // shared computer could not reach it at all. This one is always visible.
    if (btnClearTrackingData) {
      btnClearTrackingData.addEventListener("click", () => {
        const confirmed = window.confirm("Clear all saved tracking counters from this browser?");
        if (!confirmed) return;
        clearAllOperationalTrackingData();
        btnClearTrackingData.textContent = "Saved tracking data cleared";
        window.setTimeout(() => {
          btnClearTrackingData.textContent = "Clear saved tracking data";
        }, 2500);
      });
    }
  }

  function syncHomeroomTabAvailability() {
    if (!viewHomeroomComparisonBtn) return;
    const enabled = isYearLevelScopeActive();
    viewHomeroomComparisonBtn.disabled = !enabled;
    viewHomeroomComparisonBtn.setAttribute("aria-disabled", enabled ? "false" : "true");
    viewHomeroomComparisonBtn.classList.toggle("is-disabled", !enabled);
    if (!enabled) {
      viewHomeroomComparisonBtn.setAttribute("aria-selected", "false");
    }
  }

  function switchView(view) {
    if (view === "homeroom-comparison" && !isYearLevelScopeActive()) {
      view = "dashboard";
    }
    currentView = view;
    if (viewDashboardBtn) viewDashboardBtn.setAttribute("aria-selected", view === "dashboard" ? "true" : "false");
    if (viewActionCentreBtn) viewActionCentreBtn.setAttribute("aria-selected", view === "action-centre" ? "true" : "false");
    if (viewIndividualBtn) viewIndividualBtn.setAttribute("aria-selected", view === "individual" ? "true" : "false");
    if (viewBehaviourBtn) viewBehaviourBtn.setAttribute("aria-selected", view === "behaviour" ? "true" : "false");
    if (viewPositiveBtn) viewPositiveBtn.setAttribute("aria-selected", view === "positive" ? "true" : "false");
    if (viewWanderingBtn) viewWanderingBtn.setAttribute("aria-selected", view === "wandering" ? "true" : "false");
    if (viewAttendanceBtn) viewAttendanceBtn.setAttribute("aria-selected", view === "attendance" ? "true" : "false");
    if (viewPbisBtn) viewPbisBtn.setAttribute("aria-selected", view === "pbis" ? "true" : "false");
    if (viewHomeroomComparisonBtn) {
      viewHomeroomComparisonBtn.setAttribute("aria-selected", view === "homeroom-comparison" ? "true" : "false");
    }
    if (viewSuspensionsHubBtn) {
      viewSuspensionsHubBtn.setAttribute("aria-selected", view === "suspensions-hub" ? "true" : "false");
    }
    if (view === "dashboard" || view === "individual") {
      if (groupSummaryBehaviourEl) groupSummaryBehaviourEl.classList.add("hidden");
      if (groupSummaryPositiveEl) groupSummaryPositiveEl.classList.add("hidden");
      if (groupSummaryWanderingEl) groupSummaryWanderingEl.classList.add("hidden");
      if (groupSummaryAttendanceEl) groupSummaryAttendanceEl.classList.add("hidden");
      if (groupSummaryPbisEl) groupSummaryPbisEl.classList.add("hidden");
      if (homeroomComparisonView) homeroomComparisonView.classList.add("hidden");
      if (actionCentreView) actionCentreView.classList.add("hidden");
      if (suspensionsHubView) suspensionsHubView.classList.add("hidden");
      if (pbisStrategiesSection) pbisStrategiesSection.classList.add("hidden");
      destroyHomeroomCharts();
      destroySuspensionsCharts();
      syncUILayout();
      renderStudentList(searchInput ? searchInput.value : "");
    } else if (view === "action-centre") {
      if (groupSummaryBehaviourEl) groupSummaryBehaviourEl.classList.add("hidden");
      if (groupSummaryPositiveEl) groupSummaryPositiveEl.classList.add("hidden");
      if (groupSummaryWanderingEl) groupSummaryWanderingEl.classList.add("hidden");
      if (groupSummaryAttendanceEl) groupSummaryAttendanceEl.classList.add("hidden");
      if (groupSummaryPbisEl) groupSummaryPbisEl.classList.add("hidden");
      if (profilePlaceholder) profilePlaceholder.classList.add("hidden");
      if (profileCard) profileCard.classList.add("hidden");
      if (macroDashboardView) macroDashboardView.classList.add("hidden");
      if (actionCentreView) actionCentreView.classList.add("hidden");
      if (homeroomComparisonView) homeroomComparisonView.classList.add("hidden");
      if (suspensionsHubView) suspensionsHubView.classList.add("hidden");
      if (pbisStrategiesSection) pbisStrategiesSection.classList.add("hidden");
      destroyHomeroomCharts();
      destroySuspensionsCharts();
      syncUILayout();
      renderActionCentreView(getActiveData());
      renderStudentList(searchInput ? searchInput.value : "");
    } else if (view === "homeroom-comparison") {
      if (groupSummaryBehaviourEl) groupSummaryBehaviourEl.classList.add("hidden");
      if (groupSummaryPositiveEl) groupSummaryPositiveEl.classList.add("hidden");
      if (groupSummaryWanderingEl) groupSummaryWanderingEl.classList.add("hidden");
      if (groupSummaryAttendanceEl) groupSummaryAttendanceEl.classList.add("hidden");
      if (groupSummaryPbisEl) groupSummaryPbisEl.classList.add("hidden");
      if (profilePlaceholder) profilePlaceholder.classList.add("hidden");
      if (profileCard) profileCard.classList.add("hidden");
      if (macroDashboardView) macroDashboardView.classList.add("hidden");
      if (actionCentreView) actionCentreView.classList.add("hidden");
      if (pbisStrategiesSection) pbisStrategiesSection.classList.add("hidden");
      destroyHomeroomCharts();
      destroySuspensionsCharts();
      if (homeroomComparisonView) homeroomComparisonView.classList.remove("hidden");
      syncUILayout();
      renderHomeroomComparison();
      renderStudentList(searchInput ? searchInput.value : "");
    } else if (view === "suspensions-hub") {
      if (groupSummaryBehaviourEl) groupSummaryBehaviourEl.classList.add("hidden");
      if (groupSummaryPositiveEl) groupSummaryPositiveEl.classList.add("hidden");
      if (groupSummaryWanderingEl) groupSummaryWanderingEl.classList.add("hidden");
      if (groupSummaryAttendanceEl) groupSummaryAttendanceEl.classList.add("hidden");
      if (groupSummaryPbisEl) groupSummaryPbisEl.classList.add("hidden");
      if (profilePlaceholder) profilePlaceholder.classList.add("hidden");
      if (profileCard) profileCard.classList.add("hidden");
      if (macroDashboardView) macroDashboardView.classList.add("hidden");
      if (actionCentreView) actionCentreView.classList.add("hidden");
      if (homeroomComparisonView) homeroomComparisonView.classList.add("hidden");
      if (pbisStrategiesSection) pbisStrategiesSection.classList.add("hidden");
      destroyHomeroomCharts();
      destroySuspensionsCharts();
      if (suspensionsHubView) suspensionsHubView.classList.remove("hidden");
      syncUILayout();
      renderSuspensionsHub();
      renderStudentList(searchInput ? searchInput.value : "");
    } else if (view === "pbis") {
      if (groupSummaryBehaviourEl) groupSummaryBehaviourEl.classList.add("hidden");
      if (groupSummaryPositiveEl) groupSummaryPositiveEl.classList.add("hidden");
      if (groupSummaryWanderingEl) groupSummaryWanderingEl.classList.add("hidden");
      if (groupSummaryAttendanceEl) groupSummaryAttendanceEl.classList.add("hidden");
      if (profilePlaceholder) profilePlaceholder.classList.add("hidden");
      if (profileCard) profileCard.classList.add("hidden");
      if (macroDashboardView) macroDashboardView.classList.add("hidden");
      if (actionCentreView) actionCentreView.classList.add("hidden");
      if (homeroomComparisonView) homeroomComparisonView.classList.add("hidden");
      if (suspensionsHubView) suspensionsHubView.classList.add("hidden");
      if (groupSummaryPbisEl) groupSummaryPbisEl.classList.remove("hidden");
      destroyHomeroomCharts();
      destroySuspensionsCharts();
      renderPbisStrategiesTabAllBehaviourData();
    } else {
      profilePlaceholder.classList.add("hidden");
      profileCard.classList.add("hidden");
      if (macroDashboardView) macroDashboardView.classList.add("hidden");
      if (actionCentreView) actionCentreView.classList.add("hidden");
      if (homeroomComparisonView) homeroomComparisonView.classList.add("hidden");
      if (suspensionsHubView) suspensionsHubView.classList.add("hidden");
      destroyHomeroomCharts();
      destroySuspensionsCharts();
      if (groupSummaryBehaviourEl) groupSummaryBehaviourEl.classList.add("hidden");
      if (groupSummaryPositiveEl) groupSummaryPositiveEl.classList.add("hidden");
      if (groupSummaryWanderingEl) groupSummaryWanderingEl.classList.add("hidden");
      if (groupSummaryAttendanceEl) groupSummaryAttendanceEl.classList.add("hidden");
      if (groupSummaryPbisEl) groupSummaryPbisEl.classList.add("hidden");
      if (pbisStrategiesSection) pbisStrategiesSection.classList.add("hidden");
      renderGroupSummary();
      if (view === "behaviour" && groupSummaryBehaviourEl) groupSummaryBehaviourEl.classList.remove("hidden");
      if (view === "positive" && groupSummaryPositiveEl) groupSummaryPositiveEl.classList.remove("hidden");
      if (view === "wandering" && groupSummaryWanderingEl) groupSummaryWanderingEl.classList.remove("hidden");
      if (view === "attendance" && groupSummaryAttendanceEl) groupSummaryAttendanceEl.classList.remove("hidden");
      if (view === "wandering") refreshOperationalTrackingDisplays();
    }
  }

  function selectStudent(studentOrRef, options) {
    const filters = getActiveScopeFilters();
    let student = null;

    if (options && options.fromActiveDataSnapshot && studentOrRef && typeof studentOrRef === "object") {
      student = studentOrRef;
    } else if (studentOrRef && typeof studentOrRef === "object") {
      student = getScopedStudent(getStudentKey(studentOrRef), { allowGlobalFallback: !filters.class })
        || getScopedStudent(studentOrRef.name, { allowGlobalFallback: !filters.class })
        || studentOrRef;
    } else {
      student = getScopedStudent(studentOrRef, { allowGlobalFallback: !filters.class });
    }

    if (!student) return;

    layoutPhase = "dashboard";
    rosterBrowseMode = false;

    schoolState.currentScope = {
      level: "student",
      year: student.yearLevel || filters.year || null,
      class: filters.class || student.classGroup || student.class || null,
      studentId: getStudentKey(student),
    };

    selectedStudent = buildStudentViewRecord(student);
    const profileStudent = selectedStudent;
    switchView("individual");
    syncUILayout();
    renderScopeBreadcrumbs();
    renderStudentList(searchInput ? searchInput.value : "");

    profileAvatar.textContent = getInitials(profileStudent.name);
    profileName.textContent = profileStudent.name;
    const subParts = [];
    if (profileStudent.behaviourEntries && profileStudent.behaviourEntries.length) {
      subParts.push(profileStudent.behaviourEntries.length + " behaviour");
    }
    if (profileStudent.attendanceEntries && profileStudent.attendanceEntries.length) {
      subParts.push(profileStudent.attendanceEntries.length + " attendance");
    }
    if (Number(profileStudent.disruptions || 0) > 0) {
      subParts.push((profileStudent.disruptions || 0) + " disruptions");
    }
    if (Number(profileStudent.wandering || 0) > 0) {
      subParts.push((profileStudent.wandering || 0) + " wandering");
    }
    profileSubtitle.textContent = subParts.length ? subParts.join(" · ") + " · profile from student data" : "No data loaded";

    renderStudentInterventionMatrix(profileStudent);

    destroyCharts();
    if (profileStudent.behaviourEntries && profileStudent.behaviourEntries.length && schema) {
      if (noBehaviourMsg) noBehaviourMsg.classList.add("hidden");
      if (behaviourSummarySection) behaviourSummarySection.classList.remove("hidden");
      if (chartsContainer && chartsContainer.closest(".profile-section")) chartsContainer.closest(".profile-section").classList.remove("hidden");
      heatmapSection.classList.remove("hidden");
      disruptiveSection.classList.remove("hidden");
      unsafeSection.classList.remove("hidden");
      renderChartsFromCSV(profileStudent.behaviourEntries);
      renderDisruptive(profileStudent.behaviourEntries);
      renderUnsafe(profileStudent.behaviourEntries);
      renderStudentPbisStrategies(profileStudent.behaviourEntries, schema);
      renderHeatmap(profileStudent.behaviourEntries);
    } else {
      if (noBehaviourMsg) noBehaviourMsg.classList.remove("hidden");
      if (behaviourSummarySection) behaviourSummarySection.classList.remove("hidden");
      if (chartsContainer && chartsContainer.closest(".profile-section")) chartsContainer.closest(".profile-section").classList.remove("hidden");
      heatmapSection.classList.add("hidden");
      disruptiveSection.classList.add("hidden");
      unsafeSection.classList.add("hidden");
      if (studentPbisSection) studentPbisSection.classList.add("hidden");
      if (studentPbisContainer) studentPbisContainer.innerHTML = "";
    }
    if (profileStudent.attendanceEntries && profileStudent.attendanceEntries.length && attendanceData.schema) {
      attendanceSection.classList.remove("hidden");
      renderAttendance(profileStudent.attendanceEntries, attendanceData.schema);
    } else {
      attendanceSection.classList.add("hidden");
    }
    syncAttendanceTimelineNotices();

    const wanderN = Number(profileStudent.wandering || 0)
      || (profileStudent.behaviourEntries && schema ? countWanderingIncidents(profileStudent.behaviourEntries) : 0);
    const hasWandering = wanderN > 0;
    if (wanderingSection) {
      wanderingSection.classList.toggle("hidden", !hasWandering);
      if (hasWandering && wanderingContainer) {
        wanderingContainer.innerHTML = "<p class=\"section-desc\">" + wanderN + " wandering / left-class incident(s) recorded in Chronicle.</p>";
      } else if (wanderingContainer) wanderingContainer.innerHTML = "";
    }

    if (profileStudent.behaviourEntries?.length || profileStudent.attendanceEntries?.length) {
      renderPbisRatioGauge([profileStudent]);
      renderStudentAbsenceDowChart(profileStudent);
      if (hasWandering) renderStudentWanderingTimeline(profileStudent);
    }

    if (studentListEl) {
      studentListEl.querySelectorAll("button").forEach((btn) => {
        btn.setAttribute(
          "aria-current",
          btn.getAttribute("data-student-id") === getStudentKey(student) ? "true" : "false"
        );
      });
    }
    const scrollToAttendance = options && options.scrollToAttendance && attendanceSection && !attendanceSection.classList.contains("hidden");
    if (scrollToAttendance && attendanceSection.scrollIntoView) {
      requestAnimationFrame(() => {
        attendanceSection.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } else if (!options || !options.skipScroll) {
      if (profileCard.scrollIntoView) {
        profileCard.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  function destroyCharts() {
    destroyAll(chartInstances);
    chartInstances = [];
    supportMetricsChartInstance = null;
    behaviorMetricsChartInstance = null;
    destroyForensicCharts();
  }

  function extractTier1InterventionsFromPbisText(text) {
    return String(text || "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith("- "))
      .map((line) => line.slice(2).trim());
  }

  function renderStudentPbisStrategies(entries, schemaForStudent) {
    if (!studentPbisSection || !studentPbisContainer) return;
    if (!schemaForStudent || !Array.isArray(entries) || entries.length === 0) {
      studentPbisSection.classList.add("hidden");
      studentPbisContainer.innerHTML = "";
      return;
    }

    const disruptiveCounts = getDisruptiveKeywordCountsWholeDocument(entries, schemaForStudent);
    const top3 = disruptiveCounts.filter(([, c]) => c > 0).slice(0, 3);

    if (!top3.length) {
      studentPbisSection.classList.add("hidden");
      studentPbisContainer.innerHTML = "";
      return;
    }

    const keywordDisplay = {
      "late": "Late to class",
      "bag in class": "Bag in class",
      "missing learning equipment": "Missing equipment",
      "no learning equipment": "Missing equipment",
      "off-task": "Off-task",
      "inappropriate language": "Inappropriate language",
      "back chatting": "Back chatting",
      "refusal to follow instructions": "Refusal to follow instructions",
      "taking others' belongings": "Taking others' belongings",
      "affect": DISRUPTIVE_AFFECT_DISPLAY_LABEL,
    };
    function displayForKey(k) {
      const key = String(k || "").trim().toLowerCase();
      return keywordDisplay[key] || getDisruptiveChartLabel(k);
    }

    studentPbisSection.classList.remove("hidden");
    studentPbisContainer.innerHTML = top3.map(([rawKey, count]) => {
      const key = String(rawKey || "").trim().toLowerCase();
      const title = displayForKey(key);
      const pbis = PBIS_STRATEGIES_BY_KEY[key];
      const interventions = pbis && pbis.text ? extractTier1InterventionsFromPbisText(pbis.text) : [];
      const five = interventions.slice(0, 5);

      return `
        <div class="pbis-behaviour-card">
          <div class="pbis-behaviour-card-title">${escapeHtml(title)} <span class="pbis-top3-count">(${escapeHtml(String(count))}x)</span></div>
          <div class="pbis-behaviour-subtitle">5 strategy recommendations</div>
          <ol class="pbis-recommended-list">
            ${five.length ? five.map((s) => `<li>${escapeHtml(s)}</li>`).join("") : `<li>${escapeHtml(PBIS_STRATEGY_FALLBACK_TEXT)}</li>`}
          </ol>
        </div>`;
    }).join("");
  }

  /**
   * PBIS Strategies tab (separate from student profile):
   * - top 3 disruptive behaviours across all uploaded behaviour data
   * - then 5 recommended Tier 1 interventions (deduped)
   * - optionally show all referenced Tier 1 interventions (capped)
   */
  function renderPbisStrategiesTabAllBehaviourData() {
    if (!groupSummaryPbisEl) return;

    const contextualData = getActiveData();
    const allBehaviourEntries = contextualData.reduce((sum, s) => sum.concat(s.behaviourEntries || []), []);

    if (!schema || !allBehaviourEntries.length) {
      if (pbisTop3El) pbisTop3El.innerHTML = `<p class="section-desc">Upload a behaviour CSV to generate PBIS strategies.</p>`;
      if (pbisStrategiesByBehaviourEl) pbisStrategiesByBehaviourEl.innerHTML = "";
      return;
    }

    const disruptiveCounts = getDisruptiveKeywordCountsWholeDocument(allBehaviourEntries, schema);
    const top3 = disruptiveCounts
      .filter(([, c]) => c > 0)
      .slice(0, 3);

    const keywordDisplay = {
      "late": "Late to class",
      "bag in class": "Bag in class",
      "missing learning equipment": "Missing equipment",
      "no learning equipment": "Missing equipment",
      "off-task": "Off-task",
      "inappropriate language": "Inappropriate language",
      "back chatting": "Back chatting",
      "refusal to follow instructions": "Refusal to follow instructions",
      "taking others' belongings": "Taking others' belongings",
      "affect": DISRUPTIVE_AFFECT_DISPLAY_LABEL,
    };

    function getDisplayForKeyword(key) {
      const k = String(key || "").trim().toLowerCase();
      return keywordDisplay[k] || getDisruptiveChartLabel(key);
    }

    if (pbisTop3El) {
      if (!top3.length) {
        pbisTop3El.innerHTML = `<p class="section-desc">No disruptive behaviours detected in the uploaded data.</p>`;
      } else {
        pbisTop3El.innerHTML = top3.map(([k, count]) => {
          const label = getDisplayForKeyword(k);
          return `
            <div class="pbis-top3-item">
              <div class="pbis-top3-label">${escapeHtml(label)}</div>
              <div class="pbis-top3-count">(${escapeHtml(String(count))})</div>
            </div>`;
        }).join("");
      }
    }

    const PBIS_TIER2_EXAMPLES = [
      "Behavior Intervention Plan (BIP)",
      "Check In Check Out (CICO)",
      "Response to Intervention (RTI)",
    ];

    const PBIS_TIER3_EXAMPLES = [
      "Alternatives to Suspension",
      "Behavior Meetings",
      "Collaboration With Student’s Physician And/Or Mental Health Provider",
    ];

    if (pbisStrategiesByBehaviourEl) {
      if (!top3.length) {
        pbisStrategiesByBehaviourEl.innerHTML = `<p class="section-desc">No disruptive behaviours detected in the uploaded data.</p>`;
        return;
      }

      const cards = top3.map(([key, count]) => {
        const k = String(key || "").trim().toLowerCase();
        const label = getDisplayForKeyword(k);
        const strategy = PBIS_STRATEGIES_BY_KEY[k];
        const interventions = strategy && strategy.text ? extractTier1InterventionsFromPbisText(strategy.text) : [];

        const strategies5 = interventions.slice(0, 5);
        const tier1Examples = interventions.slice(0, 3);

        const tier2Examples = PBIS_TIER2_EXAMPLES.slice(0, 3);
        const tier3Examples = PBIS_TIER3_EXAMPLES.slice(0, 3);

        return `
          <div class="pbis-behaviour-card">
            <div class="pbis-behaviour-card-title">${escapeHtml(label)} <span class="pbis-top3-count">(${escapeHtml(String(count))}x)</span></div>
            <div class="pbis-behaviour-subtitle">5 strategy recommendations</div>
            <ul class="pbis-recommended-list">
              ${strategies5.length ? strategies5.map((s) => `<li>${escapeHtml(s)}</li>`).join("") : `<li>${escapeHtml(PBIS_STRATEGY_FALLBACK_TEXT)}</li>`}
            </ul>
            <div style="height: 0.75rem;"></div>
            <div class="pbis-behaviour-subtitle">Tier examples</div>
            <div class="pbis-tier-examples-grid">
              <div class="pbis-tier-example">
                <div class="pbis-tier-example-title">Tier 1 examples</div>
                <div>${tier1Examples.length ? tier1Examples.map((iv) => `<span class="pbis-tier1-chip">${escapeHtml(iv)}</span>`).join(" ") : `<span class="pbis-tier1-chip">${escapeHtml(PBIS_STRATEGY_FALLBACK_TEXT)}</span>`}</div>
              </div>
              <div class="pbis-tier-example">
                <div class="pbis-tier-example-title pbis-tier2-title">Tier 2 examples</div>
                <div>${tier2Examples.map((iv) => `<span class="pbis-tier1-chip">${escapeHtml(iv)}</span>`).join(" ")}</div>
              </div>
              <div class="pbis-tier-example">
                <div class="pbis-tier-example-title pbis-tier3-title">Tier 3 examples</div>
                <div>${tier3Examples.map((iv) => `<span class="pbis-tier1-chip">${escapeHtml(iv)}</span>`).join(" ")}</div>
              </div>
            </div>
          </div>`;
      }).join("");

      pbisStrategiesByBehaviourEl.innerHTML = cards;
    }
  }

  /**
   * PBIS Strategies view: highlights disruptive + unsafe categories and shows the corresponding strategy text.
   * Strategy text is currently a placeholder until the PBIS World Book is available in a readable format.
   */
  function renderPbisStrategies(entries, schemaForPbis) {
    if (!pbisStrategiesContainer) return;

    const hasEntries = Array.isArray(entries) && entries.length > 0;
    if (!hasEntries || !schemaForPbis) {
      pbisStrategiesContainer.innerHTML = `<p class="section-desc">No disruptive/unsafe behaviour data available to generate PBIS strategies.</p>`;
      return;
    }

    // Disruptive graph (whole document) counts use DISRUPTIVE_PRIORITY_PHRASES keywords.
    const disruptiveWholeDoc = getDisruptiveKeywordCountsWholeDocument(entries, schemaForPbis);
    const unsafeWholeDoc = getUnsafeKeywordCountsWholeDocument(entries, schemaForPbis);

    const topDisruptive = disruptiveWholeDoc
      .filter(([, c]) => c > 0)
      .slice(0, 6);
    const topUnsafe = unsafeWholeDoc
      .filter(([, c]) => c > 0)
      .slice(0, 6);

    const hasAny = topDisruptive.length > 0 || topUnsafe.length > 0;
    if (!hasAny) {
      pbisStrategiesContainer.innerHTML = `<p class="section-desc">No disruptive or unsafe categories found for this student.</p>`;
      return;
    }

    const mapHasStrategies = Object.keys(PBIS_STRATEGIES_BY_KEY).length > 0;
    const missingText = PBIS_STRATEGY_FALLBACK_TEXT;
    if (pbisStrategiesNote) pbisStrategiesNote.style.display = mapHasStrategies ? "none" : "";

    function getStrategyForKey(strategyKey) {
      const k = String(strategyKey || "").trim().toLowerCase();
      return PBIS_STRATEGIES_BY_KEY[k] || null;
    }

    function renderCategoryCards(title, items, getDisplayLabel, getStrategyKey) {
      if (!items.length) return "";
      const cards = items.map(([rawKey, count]) => {
        const displayLabel = getDisplayLabel(rawKey);
        const strategyKey = getStrategyKey(rawKey);
        const strategy = getStrategyForKey(strategyKey);
        const text = strategy
          ? (strategy.text || strategy.strategies || strategy.strategy || "")
          : missingText;

        return `
          <div class="pbis-strategy-group">
            <div class="pbis-strategy-group-title">${escapeHtml(displayLabel)}</div>
            <div class="pbis-strategy-group-meta">Shown ${count} time(s) in the graphs</div>
            <p class="pbis-strategy-text">${escapeHtml(String(text).trim() || missingText)}</p>
          </div>`;
      }).join("");

      return `
        <div class="pbis-section-group">
          <div class="pbis-section-group-title">${escapeHtml(title)}</div>
          <div class="pbis-section-group-cards">${cards}</div>
        </div>`;
    }

    const html = `
      ${renderCategoryCards(
        "Disruptive categories (from the Disruptive graph)",
        topDisruptive,
        (k) => getDisruptiveChartLabel(k),
        (k) => String(k).trim().toLowerCase()
      )}
      ${renderCategoryCards(
        "Unsafe categories (from the Unsafe graph)",
        topUnsafe,
        (k) => k,
        (k) => String(k).trim().toLowerCase()
      )}
    `;

    pbisStrategiesContainer.innerHTML = html;
  }

  function renderChartsFromCSV(entries) {
    if (!chartsContainer || !schema) return;
    refreshScopedCohortAverages();
    const { primaryCategoryKey } = schema;
    if (!primaryCategoryKey) {
      chartsContainer.innerHTML = "";
      return;
    }
    if (!summaryDashboardHasRenderableData(entries)) {
      chartsContainer.innerHTML = "";
      supportMetricsChartInstance = null;
      behaviorMetricsChartInstance = null;
      return;
    }

    const supportData = buildSummaryDashboardChartData("support", entries, SUMMARY_SUPPORT_CHART_LABELS);
    const behaviorData = buildSummaryDashboardChartData("behavior", entries, SUMMARY_BEHAVIOR_CHART_LABELS);

    chartsContainer.innerHTML = `
      <div class="chart-block chart-block-overall chart-block-dashboard">
        <div class="dashboard-charts" style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px; width: 100%;">
          <article class="dashboard-chart-panel">
            <h4 class="chart-block-title dashboard-chart-title">Support &amp; Engagement Metrics</h4>
            <div class="chart-wrap dashboard-chart-wrap" style="height: 400px; width: 100%;">
              <canvas id="supportMetricsChart" aria-label="Support and engagement metrics summary"></canvas>
            </div>
          </article>
          <article class="dashboard-chart-panel dashboard-chart-panel--behavior" style="border-left: 4px solid #c62828; padding-left: 16px; background: rgba(198, 40, 40, 0.04); border-radius: 8px;">
            <h4 class="chart-block-title dashboard-chart-title" style="color: #b71c1c;">Behavior &amp; Incident Breakdown</h4>
            <div class="chart-wrap dashboard-chart-wrap" style="height: 400px; width: 100%;">
              <canvas id="behaviorMetricsChart" aria-label="Behavior and incident breakdown summary"></canvas>
            </div>
          </article>
        </div>
      </div>`;

    supportMetricsChartInstance = renderSummaryDashboardBarChart(
      document.getElementById("supportMetricsChart"),
      supportData,
      { emphasis: false }
    );
    behaviorMetricsChartInstance = renderSummaryDashboardBarChart(
      document.getElementById("behaviorMetricsChart"),
      behaviorData,
      { emphasis: true, behaviorTheme: true }
    );
  }

  function renderDisruptive(entries) {
    if (!disruptiveSection || !disruptiveContainer || !schema) return;
    const { primaryCategoryKey, detailColumnKey, dataColumns } = schema;
    const hasColumnsToSearch = (dataColumns && dataColumns.length > 0) || detailColumnKey;
    if (!hasColumnsToSearch) {
      disruptiveSection.classList.add("hidden");
      return;
    }
    disruptiveSection.classList.remove("hidden");

    const keywordCountsWholeDoc = getDisruptiveKeywordCountsWholeDocument(entries, schema);
    const rows = primaryCategoryKey && detailColumnKey
      ? entries.filter((e) => /disrupt/i.test((e[primaryCategoryKey] != null ? String(e[primaryCategoryKey]) : "").trim()))
      : [];

    const wholeDocChartHtml =
      `<div class="behaviour-card-chart-wrap"><h4 class="behaviour-card-chart-title">Disruptive keywords across all entries (whole document)</h4><canvas id="disruptive-whole-doc-chart" aria-label="Disruptive keyword counts in whole document"></canvas></div>`;

    let cardHtml = "";
    if (rows.length > 0 && detailColumnKey) {
      const keyCounts = getDiscoveredKeyCounts(rows, detailColumnKey, 25, DISRUPTIVE_PRIORITY_PHRASES);
      const commonPhrasesList = getCommonPhrases(rows, detailColumnKey, 15);
      let listHtml = "";
      if (keyCounts.length > 0) {
        const listItems = keyCounts.map(([label, count]) => {
          const lab = getDisruptiveChartLabel(label);
          const displayLabel = lab.length > 60 ? lab.slice(0, 57) + "…" : lab;
          return `<li><span class="behaviour-breakdown-label">${escapeHtml(displayLabel)}</span> <span class="behaviour-breakdown-count">(${count})</span></li>`;
        }).join("");
        listHtml = `<div class="behaviour-breakdown"><h4 class="behaviour-breakdown-title">Details and keywords (Disruptive entries only)</h4><ul class="behaviour-breakdown-list">${listItems}</ul></div>`;
      }
      const keyChartHtml = keyCounts.length > 0
        ? `<div class="behaviour-card-chart-wrap"><h4 class="behaviour-card-chart-title">Types of details (Disruptive entries only)</h4><canvas id="disruptive-key-chart" aria-label="Disruptive key information"></canvas></div>`
        : "";
      const phrasesChartHtml = commonPhrasesList.length > 0
        ? `<div class="behaviour-card-chart-wrap"><h4 class="behaviour-card-chart-title">Common phrases in details</h4><canvas id="disruptive-phrases-chart" aria-label="Disruptive common phrases"></canvas></div>`
        : "";
      cardHtml = `
      <div class="behaviour-card" style="--card-color:${CHART_COLORS[0]}">
        <div class="behaviour-card-header">
          <span class="behaviour-card-title">Disruptive entries only</span>
          <span class="behaviour-card-count">${rows.length}</span>
        </div>
        <div class="behaviour-card-body">
          ${keyChartHtml}
          ${phrasesChartHtml}
          ${listHtml}
        </div>
      </div>`;
    }

    disruptiveContainer.innerHTML = wholeDocChartHtml + (cardHtml || "");

    const wholeDocCtx = document.getElementById("disruptive-whole-doc-chart");
    if (wholeDocCtx) {
      const labels = keywordCountsWholeDoc.map((d) => getDisruptiveChartLabel(d[0]));
      const data = keywordCountsWholeDoc.map((d) => d[1]);
      const colors = labels.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]);
      const chart = createChart(wholeDocCtx, {
        type: "bar",
        data: {
          labels,
          datasets: [{ label: "Count", data, backgroundColor: colors, borderRadius: 6 }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          indexAxis: "y",
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => c.raw + " occurrence(s)" } } },
          scales: { x: { beginAtZero: true }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } },
        },
      });
      chartInstances.push(chart);
    }

    if (rows.length > 0 && detailColumnKey) {
      const keyCounts = getDiscoveredKeyCounts(rows, detailColumnKey, 25, DISRUPTIVE_PRIORITY_PHRASES);
      const commonPhrasesList = getCommonPhrases(rows, detailColumnKey, 15);
      const keyCtx = document.getElementById("disruptive-key-chart");
      if (keyCtx && keyCounts.length > 0) {
        const colors = keyCounts.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]);
        const chart = createChart(keyCtx, {
          type: "bar",
          data: {
            labels: keyCounts.map((d) => {
              const lab = getDisruptiveChartLabel(d[0]);
              return lab.length > 30 ? lab.slice(0, 27) + "…" : lab;
            }),
            datasets: [{ label: "Count", data: keyCounts.map((d) => d[1]), backgroundColor: colors, borderRadius: 6 }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: true,
            indexAxis: "y",
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => c.raw + " record(s)" } } },
            scales: { x: { beginAtZero: true }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } },
          },
        });
        chartInstances.push(chart);
      }
      const phrasesCtx = document.getElementById("disruptive-phrases-chart");
      if (phrasesCtx && commonPhrasesList.length > 0) {
        const colors = commonPhrasesList.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]);
        const chart = createChart(phrasesCtx, {
          type: "bar",
          data: {
            labels: commonPhrasesList.map((d) => d[0].length > 30 ? d[0].slice(0, 27) + "…" : d[0]),
            datasets: [{ label: "Count", data: commonPhrasesList.map((d) => d[1]), backgroundColor: colors, borderRadius: 6 }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: true,
            indexAxis: "y",
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => c.raw + " time(s)" } } },
            scales: { x: { beginAtZero: true }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } },
          },
        });
        chartInstances.push(chart);
      }
    }
  }

  function renderUnsafe(entries) {
    if (!unsafeSection || !unsafeContainer || !schema) return;
    const { primaryCategoryKey, detailColumnKey, dataColumns } = schema;
    const hasColumnsToSearch = (dataColumns && dataColumns.length > 0) || detailColumnKey;
    if (!hasColumnsToSearch) {
      unsafeSection.classList.add("hidden");
      return;
    }
    unsafeSection.classList.remove("hidden");

    const keywordCountsWholeDoc = getUnsafeKeywordCountsWholeDocument(entries, schema);
    const rows = primaryCategoryKey && detailColumnKey
      ? entries.filter((e) => /unsafe/i.test((e[primaryCategoryKey] != null ? String(e[primaryCategoryKey]) : "").trim()))
      : [];

    const wholeDocChartHtml =
      `<div class="behaviour-card-chart-wrap"><h4 class="behaviour-card-chart-title">Unsafe keywords across all entries (whole document)</h4><canvas id="unsafe-whole-doc-chart" aria-label="Unsafe keyword counts in whole document"></canvas></div>`;

    let cardHtml = "";
    if (rows.length > 0 && detailColumnKey) {
      const keyCounts = getDiscoveredKeyCounts(rows, detailColumnKey, 25, UNSAFE_PRIORITY_PHRASES);
      const commonPhrasesList = getCommonPhrases(rows, detailColumnKey, 15);
      let listHtml = "";
      if (keyCounts.length > 0) {
        const listItems = keyCounts.map(([label, count]) => {
          const displayLabel = label.length > 60 ? label.slice(0, 57) + "…" : label;
          return `<li><span class="behaviour-breakdown-label">${escapeHtml(displayLabel)}</span> <span class="behaviour-breakdown-count">(${count})</span></li>`;
        }).join("");
        listHtml = `<div class="behaviour-breakdown"><h4 class="behaviour-breakdown-title">Details and keywords (Unsafe entries only)</h4><ul class="behaviour-breakdown-list">${listItems}</ul></div>`;
      }
      const keyChartHtml = keyCounts.length > 0
        ? `<div class="behaviour-card-chart-wrap"><h4 class="behaviour-card-chart-title">Types of details (Unsafe entries only)</h4><canvas id="unsafe-key-chart" aria-label="Unsafe key information"></canvas></div>`
        : "";
      const phrasesChartHtml = commonPhrasesList.length > 0
        ? `<div class="behaviour-card-chart-wrap"><h4 class="behaviour-card-chart-title">Common phrases in details</h4><canvas id="unsafe-phrases-chart" aria-label="Unsafe common phrases"></canvas></div>`
        : "";
      cardHtml = `
      <div class="behaviour-card" style="--card-color:${CHART_COLORS[1]}">
        <div class="behaviour-card-header">
          <span class="behaviour-card-title">Unsafe entries only</span>
          <span class="behaviour-card-count">${rows.length}</span>
        </div>
        <div class="behaviour-card-body">
          ${keyChartHtml}
          ${phrasesChartHtml}
          ${listHtml}
        </div>
      </div>`;
    }

    unsafeContainer.innerHTML = wholeDocChartHtml + (cardHtml || "");

    const wholeDocCtx = document.getElementById("unsafe-whole-doc-chart");
    if (wholeDocCtx) {
      const labels = keywordCountsWholeDoc.map((d) => d[0]);
      const data = keywordCountsWholeDoc.map((d) => d[1]);
      const colors = labels.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]);
      const chart = createChart(wholeDocCtx, {
        type: "bar",
        data: {
          labels,
          datasets: [{ label: "Count", data, backgroundColor: colors, borderRadius: 6 }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          indexAxis: "y",
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => c.raw + " occurrence(s)" } } },
          scales: { x: { beginAtZero: true }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } },
        },
      });
      chartInstances.push(chart);
    }

    if (rows.length > 0 && detailColumnKey) {
      const keyCounts = getDiscoveredKeyCounts(rows, detailColumnKey, 25, UNSAFE_PRIORITY_PHRASES);
      const commonPhrasesList = getCommonPhrases(rows, detailColumnKey, 15);
      const keyCtx = document.getElementById("unsafe-key-chart");
      if (keyCtx && keyCounts.length > 0) {
        const colors = keyCounts.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]);
        const chart = createChart(keyCtx, {
          type: "bar",
          data: {
            labels: keyCounts.map((d) => d[0].length > 30 ? d[0].slice(0, 27) + "…" : d[0]),
            datasets: [{ label: "Count", data: keyCounts.map((d) => d[1]), backgroundColor: colors, borderRadius: 6 }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: true,
            indexAxis: "y",
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => c.raw + " record(s)" } } },
            scales: { x: { beginAtZero: true }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } },
          },
        });
        chartInstances.push(chart);
      }
      const phrasesCtx = document.getElementById("unsafe-phrases-chart");
      if (phrasesCtx && commonPhrasesList.length > 0) {
        const colors = commonPhrasesList.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]);
        const chart = createChart(phrasesCtx, {
          type: "bar",
          data: {
            labels: commonPhrasesList.map((d) => d[0].length > 30 ? d[0].slice(0, 27) + "…" : d[0]),
            datasets: [{ label: "Count", data: commonPhrasesList.map((d) => d[1]), backgroundColor: colors, borderRadius: 6 }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: true,
            indexAxis: "y",
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => c.raw + " time(s)" } } },
            scales: { x: { beginAtZero: true }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } },
          },
        });
        chartInstances.push(chart);
      }
    }
  }

  const HEATMAP_PERIODS = [
    { label: "Session 1", start: 9 * 60 + 0, end: 10 * 60 + 0 },
    { label: "Session 2", start: 10 * 60 + 0, end: 10 * 60 + 52 },
    { label: "Homeroom", start: 10 * 60 + 52, end: 11 * 60 + 12 },
    { label: "Lunch", start: 11 * 60 + 12, end: 12 * 60 + 0 },
    { label: "Session 3", start: 12 * 60 + 0, end: 13 * 60 + 0 },
    { label: "Session 4", start: 13 * 60 + 0, end: 14 * 60 + 0 },
    { label: "Recess", start: 14 * 60 + 0, end: 14 * 60 + 30 },
    { label: "Session 5", start: 14 * 60 + 30, end: 15 * 60 + 30 },
  ];

  /** Extract hour and minute from a time string (e.g. "13:30", "1:30 PM", "13:30:00"). Returns { hour, minute } or null. */
  function parseTimePart(str) {
    if (!str || typeof str !== "string") return null;
    const t = str.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i);
    if (!t) return null;
    let hour = parseInt(t[1], 10);
    let minute = parseInt(t[2], 10);
    if ((t[4] || "").toLowerCase() === "pm" && hour < 12) hour += 12;
    if ((t[4] || "").toLowerCase() === "am" && hour === 12) hour = 0;
    return { hour, minute };
  }

  /** Parse CSV timestamp into Date. Tries Excel serial, ISO, DD/MM/YYYY HH:mm or ...T..., MM/DD/YYYY, then new Date(). */
  function parseTimestampToDate(val) {
    if (val == null) return null;
    const s = String(val).trim();
    if (s === "") return null;
    const num = Number(s);
    if (!isNaN(num) && num > 10000) {
      const excelEpoch = new Date(1899, 11, 30);
      const d = new Date(excelEpoch.getTime() + num * 86400 * 1000);
      if (!isNaN(d.getTime())) return d;
    }
    if (/^\d{4}-\d{2}-\d{2}[T\s]/.test(s) || /^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const d = new Date(s);
      if (!isNaN(d.getTime())) return d;
    }
    const partsBySpace = s.split(/\s+/);
    let datePart = partsBySpace[0] || "";
    let timePart = partsBySpace[1] || "";
    if (partsBySpace.length >= 3 && /^(am|pm)$/i.test(partsBySpace[2])) timePart = timePart + " " + partsBySpace[2];
    // Excel's en-AU short format writes "12/03/2026, 9:15" — the trailing comma used to
    // defeat the anchored day-first pattern below and sent the value to the US-biased
    // Date parser, filing a March incident in December. Dots are also a common separator.
    datePart = datePart.replace(/,$/, "").replace(/\./g, "/");
    if (!timePart && datePart.indexOf("T") >= 0) {
      const byT = datePart.split("T");
      datePart = byT[0] || "";
      timePart = byT[1] || "";
    }
    if (!timePart && s.match(/\d{1,2}:\d{2}/)) {
      const timeMatch = s.match(/(\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?)/i);
      if (timeMatch) timePart = timeMatch[1];
      if (!datePart && timeMatch) datePart = s.replace(timeMatch[0], "").trim();
    }
    const matchDMY = datePart.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
    if (matchDMY) {
      const dd = parseInt(matchDMY[1], 10);
      const mm = parseInt(matchDMY[2], 10) - 1;
      const yyyy = parseInt(matchDMY[3], 10);
      const year = yyyy < 100 ? 2000 + yyyy : yyyy;
      let hour = 9, minute = 0;
      const tp = parseTimePart(timePart);
      if (tp) { hour = tp.hour; minute = tp.minute; }
      // Reject impossible dates outright rather than letting them roll over into
      // another month or year (e.g. 15/13/2026 silently became January 2027).
      if (mm >= 0 && mm <= 11 && dd >= 1 && dd <= 31) {
        const d = new Date(year, mm, dd, hour, minute, 0, 0);
        if (!isNaN(d.getTime()) && d.getDate() === dd && d.getMonth() === mm) return d;
      }
    }
    const matchMDY = datePart.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
    if (matchMDY) {
      const mm = parseInt(matchMDY[1], 10) - 1;
      const dd = parseInt(matchMDY[2], 10);
      const yyyy = parseInt(matchMDY[3], 10);
      const year = yyyy < 100 ? 2000 + yyyy : yyyy;
      let hour = 9, minute = 0;
      const tp = parseTimePart(timePart);
      if (tp) { hour = tp.hour; minute = tp.minute; }
      // Same range guard as the day-first branch above. Without it an impossible
      // day-first date simply fell through to here and rolled over into another year.
      if (mm >= 0 && mm <= 11 && dd >= 1 && dd <= 31) {
        const d = new Date(year, mm, dd, hour, minute, 0, 0);
        if (!isNaN(d.getTime()) && d.getDate() === dd && d.getMonth() === mm) return d;
      }
    }
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  /**
   * Did this timestamp actually carry a time, or only a date?
   * parseTimestampToDate defaults a missing time to 09:00, which put every date-only
   * entry into the first session of the day and created a false Session 1 spike.
   */
  function timestampHasTimeComponent(val) {
    if (val == null) return false;
    const s = String(val).trim();
    if (s === "") return false;
    return /\d{1,2}:\d{2}/.test(s);
  }

  // ---------------------------------------------------------------------------
  // School calendar & time-frame filtering (2026)
  // ---------------------------------------------------------------------------

  const SCHOOL_CALENDAR_2026 = {
    year: 2026,
    terms: {
      "1": { label: "Term 1", start: "2026-01-28", end: "2026-04-03" },
      "2": { label: "Term 2", start: "2026-04-14", end: "2026-06-26" },
      "3": { label: "Term 3", start: "2026-07-13", end: "2026-09-18" },
      "4": { label: "Term 4", start: "2026-10-05", end: "2026-12-18" },
    },
  };

  /** Convert Compass date text (DD/MM/YYYY, ISO, timestamps) into a Date. */
  function getIncidentDate(dateString) {
    return parseTimestampToDate(dateString);
  }

  function parseCalendarDay(isoDate) {
    const parts = String(isoDate || "").split("-");
    if (parts.length !== 3) return null;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const d = new Date(year, month, day, 0, 0, 0, 0);
    return isNaN(d.getTime()) ? null : d;
  }

  function getMondayOnOrBefore(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    const day = d.getDay();
    const offset = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + offset);
    return d;
  }

  function getTermSchoolWeekRange(termKey, weekNumber) {
    const termDef = SCHOOL_CALENDAR_2026.terms[String(termKey || "")];
    if (!termDef || !weekNumber || weekNumber < 1) return null;
    const termStart = parseCalendarDay(termDef.start);
    if (!termStart) return null;
    const firstMonday = getMondayOnOrBefore(termStart);
    const weekStart = new Date(firstMonday);
    weekStart.setDate(weekStart.getDate() + (weekNumber - 1) * 7);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);
    return { start: weekStart, end: weekEnd };
  }

  function isIncidentInTimeframe(incidentDate, termSelection, weekSelection) {
    const term = String(termSelection || "").trim();
    const week = String(weekSelection || "").trim();
    if (!term && !week) return true;
    if (!incidentDate || !(incidentDate instanceof Date) || isNaN(incidentDate.getTime())) return false;

    const termDef = SCHOOL_CALENDAR_2026.terms[term];
    if (!termDef) return true;

    const termStart = parseCalendarDay(termDef.start);
    const termEnd = parseCalendarDay(termDef.end);
    if (!termStart || !termEnd) return true;
    termStart.setHours(0, 0, 0, 0);
    termEnd.setHours(23, 59, 59, 999);

    if (!week) {
      return incidentDate >= termStart && incidentDate <= termEnd;
    }

    const weekNum = parseInt(week, 10);
    const weekRange = getTermSchoolWeekRange(term, weekNum);
    if (!weekRange) return false;

    const rangeStart = new Date(Math.max(weekRange.start.getTime(), termStart.getTime()));
    const rangeEnd = new Date(Math.min(weekRange.end.getTime(), termEnd.getTime()));
    return incidentDate >= rangeStart && incidentDate <= rangeEnd;
  }

  function getActiveTimeFrameSelection() {
    return {
      term: termSelect ? termSelect.value || schoolState.timeFrame.term || "" : schoolState.timeFrame.term || "",
      week: weekSelect ? weekSelect.value || schoolState.timeFrame.week || "" : schoolState.timeFrame.week || "",
    };
  }

  /** True when term/week selectors are narrowed (not All Year + All Weeks). */
  function isTimeFrameFilterActive() {
    const { term, week } = getActiveTimeFrameSelection();
    return term !== "" || week !== "";
  }

  function getIncidentDateFromEntry(entry, source) {
    if (!entry) return null;
    if (source === "behaviour" && schema) {
      if (schema.occuredTimestampKey && entry[schema.occuredTimestampKey] != null) {
        const d = getIncidentDate(entry[schema.occuredTimestampKey]);
        if (d) return d;
      }
      if (schema.dataColumns) {
        for (let i = 0; i < schema.dataColumns.length; i++) {
          const key = schema.dataColumns[i];
          const n = normalizeHeader(key);
          if (/date|time|occured|occurred|timestamp/i.test(n) && entry[key] != null) {
            const d = getIncidentDate(entry[key]);
            if (d) return d;
          }
        }
      }
    }
    if (source === "attendance" && attendanceData.schema) {
      const attSchema = attendanceData.schema;
      if (attSchema.dateKey && entry[attSchema.dateKey] != null) {
        const d = getIncidentDate(entry[attSchema.dateKey]);
        if (d) return d;
      }
      if (attSchema.dataColumns) {
        for (let i = 0; i < attSchema.dataColumns.length; i++) {
          const key = attSchema.dataColumns[i];
          if (/date|time/i.test(normalizeHeader(key)) && entry[key] != null) {
            const d = getIncidentDate(entry[key]);
            if (d) return d;
          }
        }
      }
    }
    return null;
  }

  function entryMatchesTimeFrame(entry, source, term, week) {
    if (!term && !week) return true;
    const incidentDate = getIncidentDateFromEntry(entry, source);
    return isIncidentInTimeframe(incidentDate, term, week);
  }

  /**
   * Timeframe slicing applies to incident selection only (behaviour / wandering / suspensions).
   * Document compliance (IEP/BSP/Safety/SSG/Parent) always reads from masterStudentHistoryMap.
   */
  function applyTimeframeFilterToStudents(students) {
    const { term, week } = getActiveTimeFrameSelection();
    if (!term && !week) {
      return (students || []).map((student) => applyGlobalDocumentCompliance(normalizeStudentRecord(student)));
    }

    return (students || []).map((student, index) => {
      try {
        const normalized = normalizeStudentRecord(student);
        const filteredEntries = (student.behaviourEntries || []).filter((entry) =>
          entryMatchesTimeFrame(entry, "behaviour", term, week)
        );
        return applyGlobalDocumentCompliance(normalizeStudentRecord({
          ...normalized,
          behaviourEntries: filteredEntries,
          attendanceEntries: normalized.attendanceEntries || [],
        }));
      } catch (err) {
        console.warn("Timeframe filter failed for student at index", index, err);
        return applyGlobalDocumentCompliance(normalizeStudentRecord(student));
      }
    });
  }

  function parseOccuredToDayAndPeriod(val) {
    // A date with no time used to be defaulted to 09:00 and bucketed into the first
    // session, producing a Session 1 spike that was purely an artefact of missing data.
    if (!timestampHasTimeComponent(val)) return null;
    const d = parseTimestampToDate(val);
    if (!d) return null;
    const day = d.getDay();
    if (day === 0 || day === 6) return null;
    const minOfDay = d.getHours() * 60 + d.getMinutes();
    for (let p = 0; p < HEATMAP_PERIODS.length; p++) {
      if (minOfDay >= HEATMAP_PERIODS[p].start && minOfDay < HEATMAP_PERIODS[p].end) return { day, period: p };
    }
    if (minOfDay < HEATMAP_PERIODS[0].start) return { day, period: 0 };
    return { day, period: HEATMAP_PERIODS.length - 1 };
  }

  // ---------------------------------------------------------------------------
  // Forensic analytics — day-of-week, wandering spikes, PBIS ratio, EWS matrix
  // ---------------------------------------------------------------------------
  const WEEKDAY_LABELS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

  function getWeekdayIndex(date) {
    if (!date || isNaN(date.getTime())) return null;
    const day = date.getDay();
    if (day >= 1 && day <= 5) return day - 1;
    return null;
  }

  function getBehaviourFieldKeys() {
    if (!schema) return { primaryCategoryKey: null, detailColumnKey: null, occuredTimestampKey: null };
    return {
      primaryCategoryKey: schema.primaryCategoryKey,
      detailColumnKey: schema.detailColumnKey,
      occuredTimestampKey: schema.occuredTimestampKey,
    };
  }

  function entryCategoryText(e, primaryCategoryKey, detailColumnKey) {
    const cat = (e[primaryCategoryKey] != null ? String(e[primaryCategoryKey]) : "").trim();
    const detail = (detailColumnKey && e[detailColumnKey] != null ? String(e[detailColumnKey]) : "").trim();
    return (cat + " " + detail).trim();
  }

  function getChronicleCategoryLabel(e, primaryCategoryKey) {
    return (e[primaryCategoryKey] != null ? String(e[primaryCategoryKey]) : "").trim();
  }

  function normalizeChronicleCategory(cat) {
    return String(cat || "").replace(/\s+/g, " ").trim();
  }

  function chronicleTextForMatch(text) {
    return normalizeChronicleCategory(text).toLowerCase();
  }

  function getChronicleTemplateText(e, keys) {
    const cat = keys.primaryCategoryKey
      ? getChronicleCategoryLabel(e, keys.primaryCategoryKey)
      : "";
    const detail = keys.detailColumnKey && e[keys.detailColumnKey] != null
      ? String(e[keys.detailColumnKey])
      : "";
    return (cat + " " + detail).trim();
  }

  /** Full searchable text for a Chronicle row — template, detail, L column, and comment fields. */
  function getChronicleEntryFullText(entry, keys) {
    if (!entry) return "";
    const parts = [];
    const templateText = getChronicleTemplateText(entry, keys);
    if (templateText) parts.push(templateText);
    if (schema && schema.columnLKey && entry[schema.columnLKey] != null) {
      parts.push(String(entry[schema.columnLKey]));
    }
    if (schema && schema.dataColumns) {
      schema.dataColumns.forEach((columnKey) => {
        if (columnKey === keys.primaryCategoryKey || columnKey === keys.detailColumnKey) return;
        if (entry[columnKey] == null) return;
        const value = String(entry[columnKey]).trim();
        if (value) parts.push(value);
      });
    }
    return parts.join(" ").trim();
  }

  function normalizeChronicleTemplateText(text) {
    return String(text == null ? "" : text)
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\u00a0/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeChronicleTemplateKey(text) {
    return normalizeChronicleTemplateText(text).toLowerCase();
  }

  function readChronicleRowFieldRaw(row, aliases) {
    if (!row || typeof row !== "object") return "";
    for (let i = 0; i < aliases.length; i++) {
      const alias = aliases[i];
      try {
        if (row[alias] != null && String(row[alias]).trim() !== "") {
          return normalizeChronicleTemplateText(row[alias]);
        }
      } catch (err) {
        /* skip unreadable alias */
      }
    }
    const rowKeys = Object.keys(row);
    for (let i = 0; i < aliases.length; i++) {
      const aliasKey = normalizeChronicleTemplateKey(aliases[i]);
      for (let j = 0; j < rowKeys.length; j++) {
        const headerKey = normalizeChronicleTemplateKey(rowKeys[j]);
        if (headerKey === aliasKey) {
          const value = row[rowKeys[j]];
          if (value != null && String(value).trim() !== "") {
            return normalizeChronicleTemplateText(value);
          }
        }
      }
    }
    return "";
  }

  function getChronicleEntryTemplateTexts(entry, keys) {
    if (!entry) return [];
    const fieldKeys = keys || getBehaviourFieldKeys();
    const texts = [];
    const seen = new Set();

    function addText(value) {
      const normalized = normalizeChronicleTemplateText(value);
      if (!normalized) return;
      const key = normalizeChronicleTemplateKey(normalized);
      if (seen.has(key)) return;
      seen.add(key);
      texts.push(normalized);
    }

    addText(readChronicleRowFieldRaw(entry, ["template", "category", "chronicleType", "Chronicle Template"]));

    if (schema && schema.columnLKey) addText(entry[schema.columnLKey]);
    if (fieldKeys.primaryCategoryKey) addText(entry[fieldKeys.primaryCategoryKey]);
    if (fieldKeys.detailColumnKey) addText(entry[fieldKeys.detailColumnKey]);

    if (schema && schema.categoricalColumns) {
      schema.categoricalColumns.forEach((columnKey) => {
        const header = normalizeHeader(columnKey);
        if (/chronicle template|chronicle item type|item type|template|category|chronicle type|chronicle/i.test(header)) {
          addText(entry[columnKey]);
        }
      });
    }

    if (!texts.length) {
      addText(getChronicleTemplateText(entry, fieldKeys));
    }

    return texts;
  }

  function chronicleEntryMatchesExactTemplates(entry, keys, templates) {
    const allowed = (templates || []).map(normalizeChronicleTemplateKey);
    return getChronicleEntryTemplateTexts(entry, keys).some((text) => (
      allowed.includes(normalizeChronicleTemplateKey(text))
    ));
  }

  function chronicleEntryMatchesIncludesTemplates(entry, keys, needles) {
    const normalizedNeedles = (needles || []).map(normalizeChronicleTemplateKey).filter(Boolean);
    return getChronicleEntryTemplateTexts(entry, keys).some((text) => {
      const key = normalizeChronicleTemplateKey(text);
      return normalizedNeedles.some((needle) => key.includes(needle));
    });
  }

  /** Exact Chronicle titles OR case-insensitive fallback substrings from CHRONICLE_TEMPLATE_CATEGORY_RULES. */
  function chronicleEntryMatchesCategoryRule(entry, keys, rule) {
    if (!rule) return false;
    if (rule.exact && rule.exact.length && chronicleEntryMatchesExactTemplates(entry, keys, rule.exact)) {
      return true;
    }
    if (rule.contains && rule.contains.length && chronicleEntryMatchesIncludesTemplates(entry, keys, rule.contains)) {
      return true;
    }
    return false;
  }

  function chronicleEntryMatchesCategory(entry, keys, categoryKey) {
    return chronicleEntryMatchesCategoryRule(entry, keys, CHRONICLE_TEMPLATE_CATEGORY_RULES[categoryKey]);
  }

  /** Keep legacy flat fields in sync with student.counts[category]. */
  function syncLegacyTrackingFieldsFromCounts(compliance) {
    if (!compliance) return compliance;
    if (!compliance.counts) compliance.counts = createEmptyTemplateCounts();
    const counts = compliance.counts;
    compliance.hasIEP = Number(counts.iep || 0) > 0;
    compliance.hasBSP = Number(counts.bsp || 0) > 0;
    compliance.hasSafetyPlan = Number(counts.safetyPlan || 0) > 0;
    compliance.isModifiedTimetable = Number(counts.modifiedTimetable || 0) > 0;
    compliance.ssgCount = Number(counts.ssg || 0);
    compliance.parentCommsCount = Number(counts.parentComms || 0);
    compliance.phoneMisdemeanors = Number(counts.phoneMisdemeanor || 0);
    compliance.suspensionCount = Number(counts.externalSuspension || 0) + Number(counts.internalSuspension || 0);
    compliance.adjustmentCount = Number(counts.adjustment || 0);
    return compliance;
  }

  function incrementStudentTemplateCategory(compliance, categoryKey) {
    if (!compliance.counts) compliance.counts = createEmptyTemplateCounts();
    compliance.counts[categoryKey] = Number(compliance.counts[categoryKey] || 0) + 1;
    syncLegacyTrackingFieldsFromCounts(compliance);
  }

  function createEmptyChronicleCompliance() {
    return createDefaultStudentTrackingKeys();
  }

  function safeChronicleString(value) {
    try {
      return String(value == null ? "" : value).toLowerCase().trim();
    } catch (err) {
      return "";
    }
  }

  function readChronicleRowField(row, aliases) {
    if (!row || typeof row !== "object") return "";
    for (let i = 0; i < aliases.length; i++) {
      const alias = aliases[i];
      try {
        if (row[alias] != null && String(row[alias]).trim() !== "") {
          return safeChronicleString(row[alias]);
        }
      } catch (err) {
        /* skip unreadable alias */
      }
    }
    return "";
  }

  /** Safe template name extraction — mirrors row.template / category / Chronicle Template columns. */
  function getSafeChronicleTemplateName(entry, keys) {
    if (!entry) return "";
    const fieldKeys = keys || getBehaviourFieldKeys();
    const templateParts = [];

    function addTemplatePart(value) {
      const text = safeChronicleString(value);
      if (text && !templateParts.includes(text)) templateParts.push(text);
    }

    addTemplatePart(readChronicleRowField(entry, ["template", "category", "chronicleType", "Chronicle Template"]));

    try {
      if (schema && schema.columnLKey) addTemplatePart(entry[schema.columnLKey]);
      if (fieldKeys.primaryCategoryKey) addTemplatePart(entry[fieldKeys.primaryCategoryKey]);
      if (schema && schema.categoricalColumns) {
        schema.categoricalColumns.forEach((columnKey) => {
          const header = normalizeHeader(columnKey);
          if (/chronicle template|chronicle item type|item type|template|category|chronicle type|chronicle/i.test(header)) {
            addTemplatePart(entry[columnKey]);
          }
        });
      }
      if (!templateParts.length) {
        addTemplatePart(getChronicleTemplateText(entry, fieldKeys));
      }
    } catch (err) {
      console.warn("Chronicle template read failed:", err);
    }

    return templateParts.join(" ").trim();
  }

  /** Safe description / comment extraction for suspension day parsing. */
  function getSafeChronicleDescriptionText(entry, keys) {
    if (!entry) return "";
    const fieldKeys = keys || getBehaviourFieldKeys();
    const descriptionParts = [];

    function addDescriptionPart(value) {
      const text = safeChronicleString(value);
      if (text && !descriptionParts.includes(text)) descriptionParts.push(text);
    }

    addDescriptionPart(readChronicleRowField(entry, ["description", "comment", "notes", "Details"]));

    try {
      if (fieldKeys.detailColumnKey) addDescriptionPart(entry[fieldKeys.detailColumnKey]);
      if (schema && schema.dataColumns) {
        schema.dataColumns.forEach((columnKey) => {
          if (columnKey === fieldKeys.primaryCategoryKey || columnKey === fieldKeys.detailColumnKey) return;
          if (schema.columnLKey && columnKey === schema.columnLKey) return;
          const header = normalizeHeader(columnKey);
          if (/comment|description|detail|sub.?category|notes|reason|summary|text|entry|overview/i.test(header)) {
            addDescriptionPart(entry[columnKey]);
          }
        });
      }
    } catch (err) {
      console.warn("Chronicle description read failed:", err);
    }

    return descriptionParts.join(" ").trim();
  }

  function applyBehaviourMetricsToStudent(student) {
    if (!student || typeof student !== "object") return student;
    try {
      const metrics = countGranularBehaviourMetrics({
        behaviourEntries: student.behaviourEntries || [],
      });
      student.disruptions = Number(metrics.disruptionCount || 0);
      student.unsafe = Number(metrics.unsafeCount || 0);
      student.wandering = Number(metrics.wanderingCount || 0);
      student.wanderingMissingNow = Number(metrics.wanderingMissingNow || 0);
      student.wanderingLeftClass = Number(metrics.wanderingLeftClass || 0);
      student.positives = Number(metrics.positivePoints || 0);
    } catch (err) {
      student.disruptions = 0;
      student.unsafe = 0;
      student.wandering = 0;
      student.wanderingMissingNow = 0;
      student.wanderingLeftClass = 0;
      student.positives = 0;
      console.warn("Behaviour metric calculation failed:", err);
    }
    return student;
  }

  function parseDaysSuspendedNumber(raw) {
    if (raw == null) return null;
    const text = String(raw).trim();
    if (!text) return null;

    // Plain numeric Chronicle field value (e.g. "3").
    if (/^\d+(?:\.\d+)?$/.test(text)) {
      const days = parseFloat(text);
      return Number.isFinite(days) && days > 0 ? Math.round(days) : null;
    }

    // Labeled section inside entry text: "Days Suspended" + number.
    const labeled = text.match(/days\s*suspended\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i);
    if (labeled) {
      const days = parseFloat(labeled[1]);
      return Number.isFinite(days) && days > 0 ? Math.round(days) : null;
    }

    return null;
  }

  function isDaysSuspendedHeader(headerText) {
    const key = normalizeChronicleTemplateKey(headerText).replace(/[_-]+/g, " ");
    return key === "days suspended"
      || key === "day suspended"
      || key === "dayssuspended"
      || /\bdays?\s+suspended\b/.test(key);
  }

  /**
   * External Suspension Chronicle section: "Days Suspended" + number.
   * Reads that field only — no loose description guesses.
   */
  function extractSuspensionDaysFromEntry(entry) {
    if (!entry || typeof entry !== "object") return 1;

    // 1) Exact CSV / Chronicle column named "Days Suspended".
    const directField = readChronicleRowFieldRaw(entry, [
      "Days Suspended",
      "days suspended",
      "DaysSuspended",
      "Day Suspended",
    ]);
    const fromDirect = parseDaysSuspendedNumber(directField);
    if (fromDirect != null) return fromDirect;

    // 2) Any entry key whose header normalizes to "Days Suspended".
    const rowKeys = Object.keys(entry);
    for (let i = 0; i < rowKeys.length; i += 1) {
      const columnKey = rowKeys[i];
      if (!isDaysSuspendedHeader(columnKey)) continue;
      const fromColumn = parseDaysSuspendedNumber(entry[columnKey]);
      if (fromColumn != null) return fromColumn;
    }

    // 3) Embedded section text anywhere on the row (Details / Overview dumps).
    for (let i = 0; i < rowKeys.length; i += 1) {
      const raw = entry[rowKeys[i]];
      if (raw == null || String(raw).trim() === "") continue;
      const fromEmbedded = parseDaysSuspendedNumber(String(raw));
      // Only accept when the label is present (avoid plain numbers from other columns).
      if (/days\s*suspended/i.test(String(raw)) && fromEmbedded != null) return fromEmbedded;
    }

    return 1;
  }

  /** @deprecated Prefer extractSuspensionDaysFromEntry — kept for callers expecting description parsing. */
  function parseSuspensionDaysFromDescription(descriptionText) {
    return parseDaysSuspendedNumber(descriptionText);
  }

  /** Template label columns only — never match comments/details (prevents false suspension rows). */
  function getChronicleTemplateLabelText(entry, keys) {
    if (!entry) return "";
    const parts = [];
    if (keys.primaryCategoryKey && entry[keys.primaryCategoryKey] != null) {
      parts.push(String(entry[keys.primaryCategoryKey]).trim());
    }
    if (schema && schema.columnLKey && entry[schema.columnLKey] != null) {
      const lValue = String(entry[schema.columnLKey]).trim();
      if (!keys.primaryCategoryKey) {
        parts.push(lValue);
      } else if (lValue !== String(entry[keys.primaryCategoryKey]).trim()) {
        parts.push(lValue);
      }
    }
    return parts.join(" ").trim();
  }

  function isExternalSuspensionTemplateEntry(entry, keys) {
    try {
      return chronicleEntryMatchesCategory(entry, keys, "externalSuspension");
    } catch (err) {
      return false;
    }
  }

  /** Description, comment, and sub-category fields only — used for day extraction. */
  function getSuspensionDescriptionText(entry, keys) {
    if (!entry) return "";
    const fieldKeys = keys || getBehaviourFieldKeys();
    const parts = [];

    if (fieldKeys.detailColumnKey && entry[fieldKeys.detailColumnKey] != null) {
      parts.push(String(entry[fieldKeys.detailColumnKey]).trim());
    }

    if (schema && schema.dataColumns) {
      schema.dataColumns.forEach((columnKey) => {
        if (columnKey === fieldKeys.primaryCategoryKey || columnKey === fieldKeys.detailColumnKey) return;
        if (schema.columnLKey && columnKey === schema.columnLKey) return;
        const header = normalizeHeader(columnKey);
        if (!/comment|description|detail|sub.?category|notes|reason|summary|text|entry/i.test(header)) return;
        if (entry[columnKey] == null) return;
        const value = String(entry[columnKey]).trim();
        if (value) parts.push(value);
      });
    }

    return parts.join(" ").trim();
  }

  function getExternalSuspensionEntryKey(entry, keys) {
    const fieldKeys = keys || getBehaviourFieldKeys();
    const timestamp = fieldKeys.occuredTimestampKey && entry[fieldKeys.occuredTimestampKey] != null
      ? String(entry[fieldKeys.occuredTimestampKey]).trim()
      : "";
    const template = getChronicleTemplateLabelText(entry, fieldKeys);
    const description = getSuspensionDescriptionText(entry, fieldKeys);
    return [timestamp, template, description].join("::").toLowerCase();
  }

  function getChronicleTemplateNameCandidates(entry, keys) {
    return getChronicleEntryTemplateTexts(entry, keys).map(normalizeChronicleTemplateKey);
  }

  function getChronicleEntryTemplateName(entry, keys) {
    const candidates = getChronicleTemplateNameCandidates(entry, keys);
    return candidates.join(" ");
  }

  function accumulateChronicleComplianceFromEntry(compliance, entry, keys, seenSuspensionKeys) {
    try {
      if (!entry || !compliance) return;
      if (!compliance.counts) compliance.counts = createEmptyTemplateCounts();

      const descriptionText = getSafeChronicleDescriptionText(entry, keys);

      if (chronicleEntryMatchesCategory(entry, keys, "ssg")) {
        incrementStudentTemplateCategory(compliance, "ssg");
      }

      if (chronicleEntryMatchesCategory(entry, keys, "iep")) {
        incrementStudentTemplateCategory(compliance, "iep");
      }

      if (chronicleEntryMatchesCategory(entry, keys, "bsp")) {
        incrementStudentTemplateCategory(compliance, "bsp");
      }

      if (chronicleEntryMatchesCategory(entry, keys, "safetyPlan")) {
        incrementStudentTemplateCategory(compliance, "safetyPlan");
      }

      if (chronicleEntryMatchesCategory(entry, keys, "modifiedTimetable")) {
        incrementStudentTemplateCategory(compliance, "modifiedTimetable");
      }

      if (chronicleEntryMatchesCategory(entry, keys, "parentComms")) {
        incrementStudentTemplateCategory(compliance, "parentComms");
      }

      if (chronicleEntryMatchesCategory(entry, keys, "adjustment")) {
        incrementStudentTemplateCategory(compliance, "adjustment");
      }

      if (chronicleEntryMatchesCategory(entry, keys, "phoneMisdemeanor")) {
        incrementStudentTemplateCategory(compliance, "phoneMisdemeanor");
      }

      if (chronicleEntryMatchesCategory(entry, keys, "internalSuspension")) {
        const dedupeKey = "internal::" + (getExternalSuspensionEntryKey(entry, keys)
          || `${getChronicleEntryTemplateName(entry, keys)}::${descriptionText}`);
        if (!seenSuspensionKeys.has(dedupeKey)) {
          seenSuspensionKeys.add(dedupeKey);
          incrementStudentTemplateCategory(compliance, "internalSuspension");
          compliance.suspensionDays = (compliance.suspensionDays || 0) + extractSuspensionDaysFromEntry(entry);
          try {
            const incidentDate = getIncidentDateFromEntry(entry, "behaviour");
            if (incidentDate && (!compliance.lastSuspensionDate || incidentDate > compliance.lastSuspensionDate)) {
              compliance.lastSuspensionDate = incidentDate;
            }
          } catch (dateErr) {
            /* keep processing without last suspension date */
          }
        }
      }

      if (chronicleEntryMatchesCategory(entry, keys, "externalSuspension")) {
        const dedupeKey = "external::" + (getExternalSuspensionEntryKey(entry, keys)
          || `${getChronicleEntryTemplateName(entry, keys)}::${descriptionText}`);
        if (!seenSuspensionKeys.has(dedupeKey)) {
          seenSuspensionKeys.add(dedupeKey);
          incrementStudentTemplateCategory(compliance, "externalSuspension");
          const days = extractSuspensionDaysFromEntry(entry);
          compliance.suspensionDays = (compliance.suspensionDays || 0) + days;
          compliance.externalSuspensionDays = (compliance.externalSuspensionDays || 0) + days;
          try {
            const incidentDate = getIncidentDateFromEntry(entry, "behaviour");
            if (incidentDate && (!compliance.lastSuspensionDate || incidentDate > compliance.lastSuspensionDate)) {
              compliance.lastSuspensionDate = incidentDate;
            }
          } catch (dateErr) {
            /* keep processing without last suspension date */
          }
        }
      }

      syncLegacyTrackingFieldsFromCounts(compliance);
    } catch (err) {
      console.warn("Chronicle compliance row skipped:", err);
    }
  }

  /** Central Chronicle compliance parser — scans behaviour entries once per student. */
  function computeChronicleComplianceFromEntries(entries) {
    const compliance = createDefaultStudentTrackingKeys();
    const keys = getBehaviourFieldKeys();
    if (!entries || !entries.length) return compliance;

    const seenSuspensionKeys = new Set();
    entries.forEach((entry) => {
      accumulateChronicleComplianceFromEntry(compliance, entry, keys, seenSuspensionKeys);
    });

    return syncLegacyTrackingFieldsFromCounts(compliance);
  }

  /** Hard counts of matching Chronicle template rows across an uploaded CSV (or student list). */
  function computeParsedChronicleTemplateCounts(behDataOrStudents) {
    const templateCounts = createEmptyTemplateCounts();
    const keys = getBehaviourFieldKeys();

    const studentBuckets = Array.isArray(behDataOrStudents)
      ? behDataOrStudents
      : ((behDataOrStudents && behDataOrStudents.studentsByName) || []);

    studentBuckets.forEach((bucket) => {
      const entries = bucket.entries || bucket.behaviourEntries || [];
      const compliance = createDefaultStudentTrackingKeys();
      const seenSuspensionKeys = new Set();
      entries.forEach((entry) => {
        accumulateChronicleComplianceFromEntry(compliance, entry, keys, seenSuspensionKeys);
      });
      CHRONICLE_TEMPLATE_COUNT_KEYS.forEach((key) => {
        templateCounts[key] += Number((compliance.counts && compliance.counts[key]) || 0);
      });
    });

    return templateCounts;
  }

  function sumStudentTemplateCounts(students) {
    const templateCounts = createEmptyTemplateCounts();
    (students || []).forEach((student) => {
      const counts = (student && student.counts) || createEmptyTemplateCounts();
      CHRONICLE_TEMPLATE_COUNT_KEYS.forEach((key) => {
        templateCounts[key] += Number(counts[key] || 0);
      });
    });
    return templateCounts;
  }

  function applyChronicleComplianceToRecord(record) {
    if (!record) return record;
    try {
      resetStudentTrackingKeys(record);
      const compliance = computeChronicleComplianceFromEntries(record.behaviourEntries || []);
      Object.assign(record, compliance);
      if (compliance.counts) {
        record.counts = { ...createEmptyTemplateCounts(), ...compliance.counts };
      }
      applyBehaviourMetricsToStudent(record);
    } catch (err) {
      console.warn("Compliance processing failed for a student record:", err);
      resetStudentTrackingKeys(record);
    }
    return record;
  }

  function attachChronicleCompliance(student) {
    if (!student) return createDefaultStudentTrackingKeys();
    try {
      // Incident / suspension / behaviour metrics come from the (possibly timeframe-filtered) entries.
      const compliance = computeChronicleComplianceFromEntries(student.behaviourEntries || []);
      const merged = { ...createDefaultStudentTrackingKeys(), ...student, ...compliance };
      if (compliance.counts) {
        merged.counts = { ...createEmptyTemplateCounts(), ...compliance.counts };
      }
      applyBehaviourMetricsToStudent(merged);
      // Document checklist always overlays unfiltered master history (all terms).
      return applyGlobalDocumentCompliance(merged);
    } catch (err) {
      console.warn("attachChronicleCompliance failed:", err);
      return applyGlobalDocumentCompliance({ ...createDefaultStudentTrackingKeys(), ...student });
    }
  }

  function isExternalSuspensionEntry(entry, keys) {
    return isExternalSuspensionTemplateEntry(entry, keys);
  }

  /** Chronicle templates counted as positive only — checked before any negative rule. */
  function isPositiveCelebrationCategory(text) {
    const t = chronicleTextForMatch(text);
    return /celebration/.test(t) || (/positive/.test(t) && /celebration/.test(t));
  }

  function isPositiveRecognitionCategory(text) {
    const t = chronicleTextForMatch(text);
    if (/celebration/.test(t)) return false;
    return /recognition/.test(t) || (/positive/.test(t) && !/disrupt|unsafe|wander|danger|fight|conduct|interruption/.test(t));
  }

  function isExplicitPositiveCategory(text) {
    return isPositiveCelebrationCategory(text) || isPositiveRecognitionCategory(text);
  }

  /** Chronicle templates counted as negative incidents — positive templates are never negative. */
  function isExplicitNegativeCategory(text) {
    const t = chronicleTextForMatch(text);
    if (!t || matchesPositiveTemplate(t)) return false;
    return matchesDisruptionTemplate(t) || matchesUnsafeTemplate(t) || matchesWanderingTemplate(t);
  }

  function matchesPositiveTemplate(text) {
    const t = chronicleTextForMatch(text);
    return /positive|recognition|celebration/.test(t);
  }

  function computeStudentBehaviourScores(student) {
    const m = countGranularBehaviourMetrics(student);
    return {
      positivePoints: m.positivePoints,
      negativeIncidentsCount: m.disruptionCount + m.unsafeCount + m.wanderingCount,
    };
  }

  function isPositiveBehaviourEntry(e, primaryCategoryKey, detailColumnKey) {
    const cat = getChronicleCategoryLabel(e, primaryCategoryKey);
    const detail = detailColumnKey && e[detailColumnKey] != null ? String(e[detailColumnKey]) : "";
    return isExplicitPositiveCategory(cat + " " + detail);
  }

  function isNegativeBehaviourEntry(e, primaryCategoryKey, detailColumnKey) {
    if (isPositiveBehaviourEntry(e, primaryCategoryKey, detailColumnKey)) return false;
    const cat = getChronicleCategoryLabel(e, primaryCategoryKey);
    const detail = detailColumnKey && e[detailColumnKey] != null ? String(e[detailColumnKey]) : "";
    const combined = (cat + " " + detail).trim();
    return matchesDisruptionTemplate(combined) || matchesUnsafeTemplate(combined) || matchesWanderingTemplate(combined);
  }

  function isWanderingBehaviourEntry(e, primaryCategoryKey, detailColumnKey) {
    const keys = getBehaviourFieldKeys();
    return isWanderingRecord(e, {
      primaryCategoryKey: primaryCategoryKey || keys.primaryCategoryKey,
      detailColumnKey: detailColumnKey || keys.detailColumnKey,
      occuredTimestampKey: keys.occuredTimestampKey,
    });
  }

  function isAbsenceBehaviourEntry(e, primaryCategoryKey, detailColumnKey) {
    const combined = entryCategoryText(e, primaryCategoryKey, detailColumnKey).toLowerCase();
    return /absen|unexcused|missed\s+class|not\s+present|out\s+of\s+class|npunap|truancy|unapproved\s+absence/i.test(combined);
  }

  function countWanderingIncidents(entries) {
    const keys = getBehaviourFieldKeys();
    if (!keys.occuredTimestampKey) return 0;
    return (entries || []).filter((e) => isWanderingBehaviourEntry(e, keys.primaryCategoryKey, keys.detailColumnKey)).length;
  }

  function countNegativeIncidentsForStudent(student) {
    return computeStudentBehaviourScores(student).negativeIncidentsCount;
  }

  function createEmptyWeekdayCounts() {
    return [0, 0, 0, 0, 0];
  }

  function addToWeekdayBucket(counts, date) {
    const idx = getWeekdayIndex(date);
    if (idx !== null) counts[idx] += 1;
  }

  /** Aggregate unexcused absences from behaviour Chronicle + dated attendance rows. */
  function aggregateAbsencesByWeekday(students) {
    const counts = createEmptyWeekdayCounts();
    const keys = getBehaviourFieldKeys();
    students.forEach((student) => {
      (student.behaviourEntries || []).forEach((e) => {
        if (!keys.occuredTimestampKey) return;
        if (!isAbsenceBehaviourEntry(e, keys.primaryCategoryKey, keys.detailColumnKey)) return;
        const d = parseTimestampToDate(e[keys.occuredTimestampKey]);
        if (d) addToWeekdayBucket(counts, d);
      });
      if (!attendanceData.schema) return;
      const attSchema = attendanceData.schema;
      const dateKey = attSchema.dateKey;
      const keyMap = getAttendanceKeyMap(attSchema);
      (student.attendanceEntries || []).forEach((row) => {
        let d = dateKey ? parseTimestampToDate(row[dateKey]) : null;
        if (!d && attSchema.dataColumns) {
          for (const col of attSchema.dataColumns) {
            d = parseTimestampToDate(row[col]);
            if (d) break;
          }
        }
        if (!d) return;
        const npVal = keyMap ? getAttendanceRowValue(row, keyMap, "npunap") : "";
        const outVal = keyMap ? getAttendanceRowValue(row, keyMap, "totaloutclass") : "";
        const np = parseFloat(String(npVal || "").replace(/,/g, ""));
        const out = parseFloat(String(outVal || "").replace(/,/g, ""));
        if ((Number.isFinite(np) && np > 0) || (Number.isFinite(out) && out > 0)) {
          addToWeekdayBucket(counts, d);
        }
      });
    });
    return counts;
  }

  function aggregateWanderingByWeekday(students) {
    const counts = createEmptyWeekdayCounts();
    const keys = getBehaviourFieldKeys();
    if (!keys.occuredTimestampKey) return counts;
    students.forEach((student) => {
      (student.behaviourEntries || []).forEach((e) => {
        if (!isWanderingBehaviourEntry(e, keys.primaryCategoryKey, keys.detailColumnKey)) return;
        const d = parseTimestampToDate(e[keys.occuredTimestampKey]);
        if (d) addToWeekdayBucket(counts, d);
      });
    });
    return counts;
  }

  function aggregateWanderingBySchoolPeriod(students) {
    const counts = HEATMAP_PERIODS.map(() => 0);
    const keys = getBehaviourFieldKeys();
    if (!keys.occuredTimestampKey) return counts;
    students.forEach((student) => {
      (student.behaviourEntries || []).forEach((e) => {
        if (!isWanderingBehaviourEntry(e, keys.primaryCategoryKey, keys.detailColumnKey)) return;
        const parsed = parseOccuredToDayAndPeriod(e[keys.occuredTimestampKey]);
        if (parsed) counts[parsed.period] += 1;
      });
    });
    return counts;
  }

  function computeScopePbisRatio(students) {
    const keys = getBehaviourFieldKeys();
    let positive = 0;
    let negative = 0;
    let positivePoints = 0;
    students.forEach((student) => {
      const scores = computeStudentBehaviourScores(student);
      positivePoints += scores.positivePoints;
      (student.behaviourEntries || []).forEach((e) => {
        if (!keys.primaryCategoryKey) return;
        if (isPositiveBehaviourEntry(e, keys.primaryCategoryKey, keys.detailColumnKey)) positive += 1;
        else if (isNegativeBehaviourEntry(e, keys.primaryCategoryKey, keys.detailColumnKey)) negative += 1;
      });
    });
    const ratio = negative > 0 ? positive / negative : (positive > 0 ? positive : 0);
    return { positive, negative, positivePoints, ratio, meetsTarget: negative === 0 ? positive > 0 : ratio >= 4 };
  }

  // ---------------------------------------------------------------------------
  // EWS calculation engines — attendance & behavioural (independent)
  // ---------------------------------------------------------------------------

  function matchesDisruptionTemplate(text) {
    const t = chronicleTextForMatch(text);
    if (!t || matchesPositiveTemplate(t)) return false;
    return /disrupt|interruption|conduct/.test(t);
  }

  function matchesUnsafeTemplate(text) {
    const t = chronicleTextForMatch(text);
    if (!t || matchesPositiveTemplate(t)) return false;
    return /unsafe|danger|fight|hazard/.test(t);
  }

  function matchesWanderingTemplate(text) {
    const t = chronicleTextForMatch(text);
    if (!t || matchesPositiveTemplate(t)) return false;
    return matchesWanderingIncidentPhrase(t) || matchesWanderingCategoryLabel(t);
  }

  /** Phrase tags that appear in Incident / Category / Reason columns. */
  function matchesWanderingIncidentPhrase(text) {
    const t = chronicleTextForMatch(text);
    if (!t) return false;
    if (/left\s+class\s+without\s+permission/.test(t)) return true;
    // CSV variants: "Present in previous, not present now" and longer class wording.
    if (/present\s+in\s+previous(?:\s+class)?[\s,]+not\s+present\s+now/.test(t)) return true;
    if (/present\s+in\s+previous.*not\s+present\s+now/.test(t)) return true;
    if (/not\s+present\s+now.*previous(?:\s+class)?/.test(t)) return true;
    return false;
  }

  function matchesWanderingCategoryLabel(text) {
    const t = chronicleTextForMatch(text);
    if (!t || matchesPositiveTemplate(t)) return false;
    if (/\bwandering\b/.test(t)) return true;
    if (/\bwanderers?\b/.test(t)) return true;
    return false;
  }

  function matchesWanderersTagValue(text) {
    const t = chronicleTextForMatch(text);
    if (!t) return false;
    // Correspondence Type / Tag equals "Wanderers" (allow light surrounding punctuation/spacing).
    return /^wanderers?$/.test(t) || t === "wanderers" || t === "wanderer";
  }

  function matchesWanderingMissingNowText(text) {
    return matchesWanderingIncidentPhrase(text)
      && /present\s+in\s+previous|not\s+present\s+now/.test(chronicleTextForMatch(text));
  }

  function matchesWanderingLeftClassText(text) {
    const t = chronicleTextForMatch(text);
    if (!t) return false;
    return /left\s+class\s+without\s+permission/.test(t);
  }

  function isCorrespondenceOrTagHeader(header) {
    const n = normalizeHeader(header || "");
    return /correspondence\s*type|correspondence|tag|chronicle\s*item\s*type|item\s*type|chronicle\s*type/.test(n);
  }

  function isIncidentCategoryOrReasonHeader(header) {
    const n = normalizeHeader(header || "");
    return /incident|category|reason|behaviour|behavior|template|sub\s*categor|detail|overview|description|comment|note/.test(n);
  }

  /**
   * Canonical wandering detector for Snapshot, Action Centre, and Executive Briefing.
   * True when ANY CSV tag matches (case-insensitive):
   * - Incident/Category/Reason contains "Left class without permission"
   * - Incident/Category/Reason contains "Present in previous, not present now"
   * - Correspondence Type / Tag equals "Wanderers"
   * - Incident/Category contains "Wandering" (fallback)
   */
  function isWanderingRecord(row, keysOverride) {
    if (!row || typeof row !== "object") return false;
    const keys = keysOverride || getBehaviourFieldKeys();

    const incidentTexts = [];
    const tagTexts = [];

    function pushUnique(list, value) {
      const raw = value == null ? "" : String(value).trim();
      if (!raw) return;
      const normalized = chronicleTextForMatch(raw);
      if (!normalized) return;
      if (!list.includes(normalized)) list.push(normalized);
      // Also keep original joined later via raw for phrase checks — store raw separately.
    }

    const incidentRaws = [];
    const tagRaws = [];

    function addIncident(value) {
      const raw = value == null ? "" : String(value).trim();
      if (!raw) return;
      if (!incidentRaws.includes(raw)) incidentRaws.push(raw);
      pushUnique(incidentTexts, raw);
    }
    function addTag(value) {
      const raw = value == null ? "" : String(value).trim();
      if (!raw) return;
      if (!tagRaws.includes(raw)) tagRaws.push(raw);
      pushUnique(tagTexts, raw);
    }

    if (keys.primaryCategoryKey) addIncident(row[keys.primaryCategoryKey]);
    if (keys.detailColumnKey) addIncident(row[keys.detailColumnKey]);
    if (schema && schema.columnLKey) addIncident(row[schema.columnLKey]);

    addIncident(readChronicleRowField(row, [
      "incident", "category", "reason", "template", "subcategory", "sub category",
      "details", "overview", "description", "comment", "notes",
    ]));
    addTag(readChronicleRowField(row, [
      "correspondence type", "correspondencetype", "tag", "tags",
      "chronicle item type", "chronicleitemtype", "item type", "chronicle type",
    ]));

    Object.keys(row).forEach((header) => {
      if (isCorrespondenceOrTagHeader(header)) addTag(row[header]);
      if (isIncidentCategoryOrReasonHeader(header)) addIncident(row[header]);
    });

    // 1–2: Incident / Category / Reason phrase tags
    for (let i = 0; i < incidentRaws.length; i += 1) {
      if (matchesWanderingIncidentPhrase(incidentRaws[i])) return true;
    }

    // 3: Correspondence Type / Tag equals "Wanderers"
    for (let i = 0; i < tagRaws.length; i += 1) {
      if (matchesWanderersTagValue(tagRaws[i])) return true;
    }
    // Also accept Wanderers appearing as a category value.
    for (let i = 0; i < incidentRaws.length; i += 1) {
      if (matchesWanderersTagValue(incidentRaws[i])) return true;
    }

    // 4: Fallback — category/incident contains "Wandering"
    for (let i = 0; i < incidentRaws.length; i += 1) {
      if (matchesWanderingCategoryLabel(incidentRaws[i])) return true;
    }
    for (let i = 0; i < tagRaws.length; i += 1) {
      if (matchesWanderingCategoryLabel(tagRaws[i])) return true;
    }

    return false;
  }

  function isWanderingChronicleEntry(entry, keys) {
    return isWanderingRecord(entry, keys || getBehaviourFieldKeys());
  }

  function classifyWanderingSubCategory(entry, keys) {
    const fieldKeys = keys || getBehaviourFieldKeys();
    const fullText = getChronicleEntryFullText(entry, fieldKeys) || getChronicleTemplateText(entry, fieldKeys) || "";
    if (matchesWanderingLeftClassText(fullText)) return "wanderingLeftClass";
    if (/present\s+in\s+previous/i.test(fullText) && /not\s+present\s+now/i.test(fullText)) {
      return "wanderingMissingNow";
    }
    if (matchesWanderingMissingNowText(fullText)) return "wanderingMissingNow";
    return null;
  }

  /** Per-student Chronicle row counts for EWS & PBIS (positive checked first). */
  function countGranularBehaviourMetrics(student) {
    const keys = getBehaviourFieldKeys();
    let disruptionCount = 0;
    let unsafeCount = 0;
    let wanderingCount = 0;
    let wanderingMissingNow = 0;
    let wanderingLeftClass = 0;
    let positivePoints = 0;
    const entries = (student && student.behaviourEntries) || [];
    if (!entries.length) {
      return {
        disruptionCount,
        unsafeCount,
        wanderingCount,
        wanderingMissingNow,
        wanderingLeftClass,
        positivePoints,
        behaviourWeight: 0,
      };
    }
    entries.forEach((e) => {
      const templateText = getChronicleTemplateText(e, keys);
      if (isPositiveCelebrationCategory(templateText)) {
        positivePoints += 5;
        return;
      }
      if (isPositiveRecognitionCategory(templateText)) {
        positivePoints += 1;
        return;
      }
      // Shared detector for Snapshot / Action Centre / Briefing pipelines.
      if (isWanderingRecord(e, keys)) {
        wanderingCount += 1;
        const subCategory = classifyWanderingSubCategory(e, keys);
        if (subCategory === "wanderingMissingNow") {
          wanderingMissingNow += 1;
        } else if (subCategory === "wanderingLeftClass") {
          wanderingLeftClass += 1;
        }
        return;
      }
      if (matchesUnsafeTemplate(templateText)) {
        unsafeCount += 1;
        return;
      }
      if (matchesDisruptionTemplate(templateText)) {
        disruptionCount += 1;
      }
    });
    const behaviourWeight = (unsafeCount * 3) + (disruptionCount * 1.5) + (wanderingCount * 1);
    return {
      disruptionCount,
      unsafeCount,
      wanderingCount,
      wanderingMissingNow,
      wanderingLeftClass,
      positivePoints,
      behaviourWeight,
    };
  }

  function computeStudentAttendanceEwsMetrics(student) {
    const attendancePct = getStudentAttendanceRate(student);
    let unexcusedPeriods = 0;
    let rawAbsentDays = null;
    let totalPossiblePeriods = null;

    if (attendanceData.schema && (student.attendanceEntries || []).length) {
      const keyMap = getAttendanceKeyMap(attendanceData.schema);
      const summaryRow = pickAttendanceSummaryRow(student.attendanceEntries, keyMap);
      if (keyMap && summaryRow) {
        unexcusedPeriods = parseUnexcusedPeriodsFromRow(summaryRow, keyMap);
        rawAbsentDays = parseRawAbsentDaysFromRow(summaryRow, keyMap);
        totalPossiblePeriods = parseTotalPossiblePeriodsFromRow(summaryRow, keyMap, unexcusedPeriods);
      }
    }

    if (unexcusedPeriods <= 0) {
      const keys = getBehaviourFieldKeys();
      (student.behaviourEntries || []).forEach((e) => {
        if (!isAbsenceBehaviourEntry(e, keys.primaryCategoryKey, keys.detailColumnKey)) return;
        unexcusedPeriods += 1;
      });
    }

    let absentDays = deriveAbsentDaysFromMetrics(
      rawAbsentDays,
      unexcusedPeriods,
      ATTENDANCE_PERIODS_PER_DAY,
      attendancePct,
      totalPossiblePeriods
    );
    const reconciled = reconcileAttendanceEwsMetrics(
      attendancePct,
      unexcusedPeriods,
      absentDays,
      totalPossiblePeriods,
      ATTENDANCE_PERIODS_PER_DAY
    );

    return {
      attendancePct,
      absentDays: reconciled.absentDays,
      unexcusedPeriods: reconciled.unexcusedPeriods,
    };
  }

  function classifyAttendanceEwsRisk(attendancePct) {
    if (attendancePct === null) return "low";
    if (attendancePct < 85) return "high";
    if (attendancePct <= 91) return "medium";
    return "low";
  }

  function classifyBehaviourEwsRisk(metrics) {
    if (metrics.unsafeCount >= 2 || metrics.behaviourWeight >= 6) return "high";
    if (metrics.behaviourWeight >= 2.5 && metrics.behaviourWeight <= 5.5) return "medium";
    return "low";
  }

  const EWS_PRIORITY_DISPLAY_LIMIT = 40;
  /** Attendance above this % is treated as near-perfect and excluded from the warning board. */
  const ATTENDANCE_EWS_NEAR_PERFECT_THRESHOLD = 91;

  function hasAttendanceEwsEligibility(row) {
    if (!(row.student.attendanceEntries || []).length) return false;
    const columnTotal = (row.absentDays || 0) + (row.unexcusedPeriods || 0);
    if (row.attendancePct == null && columnTotal === 0) return false;
    if (row.attendancePct != null && row.attendancePct > ATTENDANCE_EWS_NEAR_PERFECT_THRESHOLD) return false;
    return true;
  }

  function hasBehaviourEwsEligibility(row) {
    if (!(row.student.behaviourEntries || []).length) return false;
    const columnTotal = row.disruptionCount + row.unsafeCount + row.wanderingCount + row.positivePoints;
    return columnTotal > 0;
  }

  function compareAttendanceEwsPriority(a, b) {
    const attA = a.attendancePct != null ? a.attendancePct : Infinity;
    const attB = b.attendancePct != null ? b.attendancePct : Infinity;
    if (attA !== attB) return attA - attB;
    if (b.absentDays !== a.absentDays) return b.absentDays - a.absentDays;
    if (b.unexcusedPeriods !== a.unexcusedPeriods) return b.unexcusedPeriods - a.unexcusedPeriods;
    return a.student.name.localeCompare(b.student.name, undefined, { sensitivity: "base" });
  }

  function compareBehaviourEwsPriority(a, b) {
    if (b.behaviourWeight !== a.behaviourWeight) return b.behaviourWeight - a.behaviourWeight;
    if (b.unsafeCount !== a.unsafeCount) return b.unsafeCount - a.unsafeCount;
    if (b.disruptionCount !== a.disruptionCount) return b.disruptionCount - a.disruptionCount;
    if (b.wanderingCount !== a.wanderingCount) return b.wanderingCount - a.wanderingCount;
    return a.student.name.localeCompare(b.student.name, undefined, { sensitivity: "base" });
  }

  function renderEwsRiskBadge(risk) {
    return '<span class="ews-risk-badge ews-risk-badge--' + risk + " risk-" + risk + '">' + risk + "</span>";
  }

  function buildEwsTableHtml(rows, columns) {
    const metricColumns = columns.filter((col) => !col.student);
    let html = '<div class="table-responsive"><table class="ews-matrix-table">';
    html += "<thead><tr>";
    html += '<th scope="col" class="col-name">Student Name</th>';
    metricColumns.forEach((col) => {
      html += '<th scope="col">' + escapeHtml(col.label) + "</th>";
    });
    html += "</tr></thead><tbody>";
    rows.forEach((row) => {
      const riskClass = row.risk === "high" ? "ews-row--high" : row.risk === "medium" ? "ews-row--medium" : "ews-row--low";
      html += '<tr class="ews-row ' + riskClass + '" data-ews-risk="' + row.risk + '">';
      html += '<td class="col-name"><strong>' + escapeHtml(row.student.name) + "</strong></td>";
      metricColumns.forEach((col) => {
        const cell = col.render(row);
        const cls = col.numeric ? "ews-cell-numeric" : "";
        html += "<td" + (cls ? ' class="' + cls + '"' : "") + ">" + cell + "</td>";
      });
      html += "</tr>";
    });
    html += "</tbody></table></div>";
    return html;
  }

  function renderAttendanceEWS(students) {
    if (!ewsAttendanceHost) return;
    if (!students.length) {
      ewsAttendanceHost.innerHTML = '<p class="ews-matrix-placeholder">No students in the active scope.</p>';
      return;
    }

    const displayRows = students
      .map((student) => {
        const metrics = computeStudentAttendanceEwsMetrics(student);
        return {
          student,
          attendancePct: metrics.attendancePct,
          absentDays: metrics.absentDays,
          unexcusedPeriods: metrics.unexcusedPeriods,
          risk: classifyAttendanceEwsRisk(metrics.attendancePct),
        };
      })
      .filter(hasAttendanceEwsEligibility)
      .sort(compareAttendanceEwsPriority)
      .slice(0, EWS_PRIORITY_DISPLAY_LIMIT);

    if (!displayRows.length) {
      ewsAttendanceHost.innerHTML = '<p class="ews-matrix-placeholder">No attendance priority students in this scope (near-perfect attendance or no attendance records).</p>';
      return;
    }

    ewsAttendanceHost.innerHTML = buildEwsTableHtml(displayRows, [
      {
        label: "Attendance Rate",
        numeric: true,
        render: (r) => escapeHtml(r.attendancePct != null ? r.attendancePct.toFixed(1) + "%" : "—"),
      },
      { label: "Absent Days", numeric: true, render: (r) => String(r.absentDays) },
      { label: "Unexcused Periods", numeric: true, render: (r) => String(r.unexcusedPeriods) },
      { label: "Risk Status", render: (r) => renderEwsRiskBadge(r.risk) },
    ]);
  }

  function renderBehaviourEWS(students) {
    if (!ewsBehaviourHost) return;
    if (!students.length) {
      ewsBehaviourHost.innerHTML = '<p class="ews-matrix-placeholder">No students in the active scope.</p>';
      return;
    }

    const displayRows = students
      .map((student) => {
        const metrics = countGranularBehaviourMetrics(student);
        return {
          student,
          disruptionCount: metrics.disruptionCount,
          unsafeCount: metrics.unsafeCount,
          wanderingCount: metrics.wanderingCount,
          positivePoints: metrics.positivePoints,
          behaviourWeight: Math.round(metrics.behaviourWeight * 10) / 10,
          risk: classifyBehaviourEwsRisk(metrics),
        };
      })
      .filter(hasBehaviourEwsEligibility)
      .sort(compareBehaviourEwsPriority)
      .slice(0, EWS_PRIORITY_DISPLAY_LIMIT);

    if (!displayRows.length) {
      ewsBehaviourHost.innerHTML = '<p class="ews-matrix-placeholder">No behavioural priority students in this scope (no incident records or zero column totals).</p>';
      return;
    }

    ewsBehaviourHost.innerHTML = buildEwsTableHtml(displayRows, [
      { label: "Disruption Entries", numeric: true, render: (r) => String(r.disruptionCount) },
      { label: "Unsafe Entries", numeric: true, render: (r) => String(r.unsafeCount) },
      { label: "Wandering Logs", numeric: true, render: (r) => String(r.wanderingCount) },
      { label: "Positive Points", numeric: true, render: (r) => String(r.positivePoints) },
      { label: "Risk Status", render: (r) => renderEwsRiskBadge(r.risk) },
    ]);
  }

  // ---------------------------------------------------------------------------
  // School-scope macro analytics — year-level charts & behaviour phrase rankings
  // ---------------------------------------------------------------------------

  const MACRO_YEAR_CHART_THEMES = {
    wandering: { label: "Wandering incidents", color: "rgba(106, 27, 154, 0.82)", border: "#6a1b9a" },
    disruptive: { label: "Disruptive incidents", color: "rgba(196, 92, 38, 0.82)", border: "#c45c26" },
    positive: { label: "Positive points", color: "rgba(46, 125, 50, 0.82)", border: "#2e7d32" },
  };

  function formatYearLevelLabel(yearLevel) {
    if (yearLevel == null || String(yearLevel).trim() === "") return "Unknown";
    const raw = String(yearLevel).trim();
    if (/^year\s/i.test(raw)) return raw;
    const num = raw.match(/\b(\d{1,2})\b/);
    return num ? "Year " + num[1] : raw;
  }

  function sortYearLevelLabels(labels) {
    return labels.slice().sort((a, b) => {
      const na = parseInt(String(a).replace(/\D/g, ""), 10);
      const nb = parseInt(String(b).replace(/\D/g, ""), 10);
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      if (a === "Unknown") return 1;
      if (b === "Unknown") return -1;
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
    });
  }

  function isPositiveBehaviourLog(templateText) {
    return isPositiveCelebrationCategory(templateText)
      || isPositiveRecognitionCategory(templateText)
      || matchesPositiveTemplate(templateText);
  }

  /** Group wandering, disruptive, and positive Chronicle logs by student year level. */
  function aggregateBehaviorCountsByYearLevel(students) {
    // Single source of truth with Snapshot bulletin / Key Culture Highlights.
    const totals = getSnapshotTotals(students || []);
    return {
      labels: totals.yearLabels,
      wandering: totals.wanderingByYearValues,
      disruptive: totals.disruptiveByYearValues,
      positive: totals.positivePointsByYearValues,
      positiveEntryCounts: totals.positiveEntriesByYearValues,
      unsafe: totals.unsafeByYearValues,
      totals: totals,
    };
  }

  /**
   * Central Snapshot aggregation — tiles, Key Culture Highlights, and Chart.js
   * datasets MUST all read from this object (never recompute separately).
   */
  function getSnapshotTotals(filteredData) {
    const list = filteredData || [];
    const YEAR_LEVELS = [7, 8, 9, 10, 11, 12];
    const keys = getBehaviourFieldKeys();

    const positivesByYear = {};
    const positiveEntriesByYear = {};
    const wanderingByYear = {};
    const disruptiveByYear = {};
    const unsafeByYear = {};
    const attendanceByYear = {};
    YEAR_LEVELS.forEach((year) => {
      positivesByYear[year] = 0;
      positiveEntriesByYear[year] = 0;
      wanderingByYear[year] = 0;
      disruptiveByYear[year] = 0;
      unsafeByYear[year] = 0;
      attendanceByYear[year] = { sum: 0, count: 0 };
    });

    let totalPositivePoints = 0;
    let recognitionEntries = 0;
    let celebrationEntries = 0;
    let totalDisruptive = 0;
    let totalWandering = 0;
    let totalUnsafe = 0;
    let wanderingMissingNow = 0;
    let wanderingLeftClass = 0;
    let attendanceSum = 0;
    let attendanceCount = 0;

    list.forEach((student) => {
      // Use entries already on the filtered cohort (getActiveData); do not re-slice with a
      // second timeframe pass that can diverge from Chart.js inputs.
      const behaviourEntries = Array.isArray(student.behaviourEntries)
        ? student.behaviourEntries
        : [];
      const metrics = countGranularBehaviourMetrics({ behaviourEntries });

      const positivePoints = Number(metrics.positivePoints || 0);
      const disruptive = Number(metrics.disruptionCount || 0);
      const wandering = Number(metrics.wanderingCount || 0);
      const unsafe = Number(metrics.unsafeCount || 0);
      let studentRecognition = 0;
      let studentCelebration = 0;

      if (keys.primaryCategoryKey) {
        behaviourEntries.forEach((entry) => {
          const templateText = getChronicleTemplateText(entry, keys);
          if (isPositiveCelebrationCategory(templateText)) studentCelebration += 1;
          else if (isPositiveRecognitionCategory(templateText)) studentRecognition += 1;
        });
      }

      totalPositivePoints += positivePoints;
      totalDisruptive += disruptive;
      totalWandering += wandering;
      totalUnsafe += unsafe;
      recognitionEntries += studentRecognition;
      celebrationEntries += studentCelebration;
      wanderingMissingNow += Number(metrics.wanderingMissingNow || 0);
      wanderingLeftClass += Number(metrics.wanderingLeftClass || 0);

      const yearNumber = normalizeBriefingYearLevel(student.yearLevel || student.year);
      if (yearNumber && positivesByYear[yearNumber] != null) {
        positivesByYear[yearNumber] += positivePoints;
        positiveEntriesByYear[yearNumber] += studentRecognition + studentCelebration;
        wanderingByYear[yearNumber] += wandering;
        disruptiveByYear[yearNumber] += disruptive;
        unsafeByYear[yearNumber] += unsafe;
      }

      const attendanceRate = getStudentAttendanceRate(student);
      if (attendanceRate != null && Number.isFinite(attendanceRate)) {
        attendanceSum += attendanceRate;
        attendanceCount += 1;
        if (yearNumber && attendanceByYear[yearNumber]) {
          attendanceByYear[yearNumber].sum += attendanceRate;
          attendanceByYear[yearNumber].count += 1;
        }
      }
    });

    const totalIncidents = totalDisruptive + totalWandering + totalUnsafe;
    const positiveRatio = totalIncidents > 0
      ? totalPositivePoints / totalIncidents
      : (totalPositivePoints > 0 ? totalPositivePoints : 0);
    const ratioLabel = totalIncidents === 0 && totalPositivePoints === 0
      ? "—"
      : (positiveRatio > 999 ? "N/A" : positiveRatio.toFixed(2) + " : 1");

    const averageAttendance = attendanceCount > 0
      ? Math.round((attendanceSum / attendanceCount) * 10) / 10
      : null;
    const averageAttendanceLabel = averageAttendance == null ? "—" : averageAttendance.toFixed(1) + "%";

    const positivePointsByYear = YEAR_LEVELS.map((year) => ({
      year: year,
      label: "Year " + year,
      points: Number(positivesByYear[year] || 0),
    }));
    const attendanceRateByYear = YEAR_LEVELS.map((year) => {
      const bucket = attendanceByYear[year];
      const avg = bucket.count > 0 ? bucket.sum / bucket.count : null;
      return {
        year: year,
        label: "Year " + year,
        rate: avg == null ? null : Math.round(avg * 10) / 10,
      };
    });

    const cultureBreakdown = {
      positives: totalPositivePoints,
      wandering: totalWandering,
      disruptive: totalDisruptive,
      unsafe: totalUnsafe,
    };

    const highlights = [
      "Total Positive Points this window: " + totalPositivePoints
        + " (Recognition = 1 pt, Celebration = 5 pts; "
        + recognitionEntries + " recognition / " + celebrationEntries + " celebration entries).",
      "Behaviour trend window: " + totalIncidents + " incidents"
        + " (Disruptive " + totalDisruptive
        + ", Wandering " + totalWandering
        + ", Unsafe " + totalUnsafe + ").",
      averageAttendance == null
        ? "Attendance rates unavailable for the active cohort (upload attendance data to unlock Chart C)."
        : "Average attendance across students with attendance records: " + averageAttendanceLabel + ".",
    ];

    return {
      totalPositivePoints,
      totalPositives: totalPositivePoints,
      recognitionEntries,
      celebrationEntries,
      totalIncidents,
      totalDisruptive,
      totalWandering,
      totalUnsafe,
      wanderingMissingNow,
      wanderingLeftClass,
      unpermittedWandering: wanderingLeftClass,
      positiveRatio,
      ratioLabel,
      averageAttendance,
      averageAttendanceLabel,
      cultureBreakdown,
      positivePointsByYear,
      attendanceRateByYear,
      yearLabels: YEAR_LEVELS.map((year) => "Year " + year),
      wanderingByYearValues: YEAR_LEVELS.map((year) => Number(wanderingByYear[year] || 0)),
      disruptiveByYearValues: YEAR_LEVELS.map((year) => Number(disruptiveByYear[year] || 0)),
      unsafeByYearValues: YEAR_LEVELS.map((year) => Number(unsafeByYear[year] || 0)),
      positivePointsByYearValues: YEAR_LEVELS.map((year) => Number(positivesByYear[year] || 0)),
      positiveEntriesByYearValues: YEAR_LEVELS.map((year) => Number(positiveEntriesByYear[year] || 0)),
      highlights,
      chartDatasets: {
        breakdown: [
          cultureBreakdown.positives,
          cultureBreakdown.wandering,
          cultureBreakdown.disruptive,
          cultureBreakdown.unsafe,
        ],
        positivesByYear: YEAR_LEVELS.map((year) => Number(positivesByYear[year] || 0)),
        attendanceByYear: attendanceRateByYear.map((row) => (row.rate == null ? 0 : Number(row.rate))),
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Theme Classifier Engine — map raw Chronicle text to predictable categories
  // ---------------------------------------------------------------------------

  function normalizeThemeInput(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[\u2018\u2019']/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Classify incident description / sub-category text into a clean theme label.
   * @param {string} descriptionText
   * @param {"UNSAFE"|"DISRUPTIVE"|string} mainCategory
   */
  function extractThemeFromText(descriptionText, mainCategory) {
    const t = normalizeThemeInput(descriptionText);
    const cat = String(mainCategory || "").toUpperCase();

    if (cat === "UNSAFE") {
      if (/fight|hit|punch|physical|assault|strike/.test(t)) return "Fighting / Physical Alt";
      if (/threat|verbal|harass|intimidate|abuse/.test(t)) return "Verbal Aggression / Threats";
      if (/vandal|break|damage|graffiti|property/.test(t)) return "Property Damage";
      if (/weapon|knife|blade|sharp/.test(t)) return "Weapons Violation";
      return "Other Safety Incidents";
    }

    if (cat === "DISRUPTIVE") {
      if (/phone|device|mobile|screen|earbud/.test(t)) return "Mobile Phone Distraction";
      if (/refus|defian|comply|wont|\bno\b/.test(t)) return "Defiance / Non-Compliance";
      if (/talk|yell|interrupt|shout|noise/.test(t)) return "Classroom Interruption";
      if (/tardy|late|delay/.test(t)) return "Lateness to Session";
      return "General Classroom Disruption";
    }

    return "Uncategorized";
  }

  /** Combined sub-category, detail, and category text for theme classification. */
  function getDescriptionTextForThemeClassifier(entry, keys, schema) {
    const parts = [];
    const subcategoryKey = findChronicleSubcategoryColumnKey(schema);
    if (subcategoryKey && entry[subcategoryKey] != null) {
      const sub = String(entry[subcategoryKey]).trim();
      if (sub) parts.push(sub);
    }
    if (keys.detailColumnKey && entry[keys.detailColumnKey] != null) {
      const detail = String(entry[keys.detailColumnKey]).trim();
      if (detail) parts.push(detail.split(/\r?\n/)[0].trim());
    }
    if (keys.primaryCategoryKey) {
      const cat = getChronicleCategoryLabel(entry, keys.primaryCategoryKey);
      if (cat) parts.push(cat);
    }
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  /** Aggregate classified theme counts for unsafe or disruptive Chronicle rows. */
  function aggregateClassifiedThemeCounts(entries, keys, schema, mainCategory, categoryMatcher, limit) {
    const counts = {};
    (entries || []).forEach((entry) => {
      if (!keys.primaryCategoryKey) return;
      const templateText = getChronicleTemplateText(entry, keys);
      if (!categoryMatcher(templateText)) return;
      const description = getDescriptionTextForThemeClassifier(entry, keys, schema);
      const theme = extractThemeFromText(description, mainCategory);
      counts[theme] = (counts[theme] || 0) + 1;
    });
    const ranked = Object.entries(counts)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], undefined, { sensitivity: "base" }));
    return limit != null ? ranked.slice(0, limit) : ranked;
  }

  function findChronicleSubcategoryColumnKey(schema) {
    if (!schema) return null;
    const columns = []
      .concat(schema.categoricalColumns || [])
      .concat(schema.dataColumns || []);
    const seen = new Set();
    for (let i = 0; i < columns.length; i++) {
      const key = columns[i];
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const normalized = normalizeHeader(key).replace(/\s/g, "");
      if (/subcategory|subcat|templatesub|subtitle|chronicleitemsub|chroniclesub|itemsubcategory/.test(normalized)) {
        return key;
      }
    }
    return null;
  }

  /** Extract a display label from sub-category, detail, or category columns. */
  function extractChroniclePhraseLabel(entry, keys, schema) {
    const subcategoryKey = findChronicleSubcategoryColumnKey(schema);
    if (subcategoryKey && entry[subcategoryKey] != null) {
      const sub = String(entry[subcategoryKey]).trim();
      if (sub) return sub;
    }
    if (keys.detailColumnKey && entry[keys.detailColumnKey] != null) {
      const detail = String(entry[keys.detailColumnKey]).trim();
      if (detail) {
        const firstLine = detail.split(/\r?\n/)[0].trim();
        return firstLine.length > 96 ? firstLine.slice(0, 93) + "…" : firstLine;
      }
    }
    const category = keys.primaryCategoryKey
      ? getChronicleCategoryLabel(entry, keys.primaryCategoryKey)
      : "";
    return category || "Unspecified";
  }

  /** Count sub-category / detail phrase frequencies for a behaviour class. */
  function aggregatePhraseFrequencies(entries, keys, schema, categoryMatcher, limit) {
    const counts = {};
    (entries || []).forEach((entry) => {
      if (!keys.primaryCategoryKey) return;
      const templateText = getChronicleTemplateText(entry, keys);
      if (!categoryMatcher(templateText)) return;
      const label = extractChroniclePhraseLabel(entry, keys, schema).replace(/\s+/g, " ").trim();
      if (!label) return;
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], undefined, { sensitivity: "base" }))
      .slice(0, limit || 5);
  }

  function renderMacroYearLevelBarChart(canvas, labels, values, themeKey) {
    if (!canvas || typeof Chart === "undefined") return null;
    const theme = MACRO_YEAR_CHART_THEMES[themeKey];
    const chart = createChart(canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [{
          label: theme.label,
          data: values,
          backgroundColor: theme.color,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 5,
        }],
      },
      options: {
        ...defaultChartOptions(),
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            ticks: { maxRotation: 0, autoSkip: false, font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            ticks: { precision: 0 },
          },
        },
      },
    });
    schoolMacroChartInstances.push(chart);
    return chart;
  }

  function populateThemeBreakdownList(containerEl, rankedItems, emptyLabel) {
    if (!containerEl) return;
    containerEl.innerHTML = "";
    if (!rankedItems.length) {
      containerEl.innerHTML = '<p class="theme-list-empty">' + escapeHtml(emptyLabel) + "</p>";
      return;
    }
    const maxCount = rankedItems[0][1];
    rankedItems.forEach(([label, count]) => {
      const pct = maxCount > 0 ? Math.round((count / maxCount) * 100) : 0;
      const row = document.createElement("div");
      row.className = "theme-bar-row";
      row.innerHTML =
        '<span class="theme-bar-label" title="' + escapeHtml(label) + '">' + escapeHtml(label) + "</span>" +
        '<div class="theme-bar-track"><span class="theme-bar-fill" style="width:' + pct + '%"></span></div>' +
        '<span class="theme-bar-count">' + escapeHtml(String(count)) + "</span>";
      containerEl.appendChild(row);
    });
  }

  function populateStudentThemeBadges(containerEl, rankedItems, pillModifier) {
    if (!containerEl) return;
    containerEl.innerHTML = "";
    if (!rankedItems.length) return;
    rankedItems.forEach(([label, count]) => {
      const pill = document.createElement("span");
      pill.className = "theme-pill theme-pill--" + pillModifier;
      pill.innerHTML = escapeHtml(label) + ' <span class="theme-pill__count">' + escapeHtml(String(count)) + "</span>";
      containerEl.appendChild(pill);
    });
  }

  function renderStudentBehaviorThemes(entries) {
    const keys = getBehaviourFieldKeys();
    if (!schema || !entries || !entries.length) {
      if (studentUnsafeThemesContainer) studentUnsafeThemesContainer.innerHTML = "";
      if (studentDisruptiveThemesContainer) studentDisruptiveThemesContainer.innerHTML = "";
      return;
    }
    const unsafeThemes = aggregateClassifiedThemeCounts(entries, keys, schema, "UNSAFE", matchesUnsafeTemplate, 3);
    const disruptiveThemes = aggregateClassifiedThemeCounts(entries, keys, schema, "DISRUPTIVE", matchesDisruptionTemplate, 3);
    populateStudentThemeBadges(studentUnsafeThemesContainer, unsafeThemes, "unsafe");
    populateStudentThemeBadges(studentDisruptiveThemesContainer, disruptiveThemes, "disruptive");
  }

  function destroySchoolMacroAnalytics() {
    destroyAll(schoolMacroChartInstances);
    schoolMacroChartInstances = [];
  }

  function syncAttendanceTimelineNotices() {
    const showNotice = isTimeFrameFilterActive();
    document.querySelectorAll("#attendance-timeline-notice").forEach((el) => {
      el.classList.toggle("hidden", !showNotice);
    });
  }

  function getTopTenStudentNameSet(students, getMetric) {
    const ranked = students
      .map((student) => ({ name: student.name, count: Number(getMetric(student) || 0) }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    return new Set(ranked.slice(0, 10).filter((row) => row.count > 0).map((row) => row.name));
  }

  function getStudentBehaviourEntryCount(student) {
    const keys = getBehaviourFieldKeys();
    if (!keys.primaryCategoryKey) return 0;
    return (student.behaviourEntries || []).filter((entry) => {
      const raw = entry[keys.primaryCategoryKey];
      const bucket = resolveSummaryDashboardBucket(raw);
      return bucket && bucket.side === "behavior" && bucket.label === "Behaviour";
    }).length;
  }

  function getStudentCombinedIncidentCount(student) {
    const record = attachChronicleCompliance(student);
    return Number(record.disruptions || 0) + Number(record.unsafe || 0) + Number(record.wandering || 0);
  }

  function getStudentBehaviorColumnCounts(student) {
    // Align exactly with Behavioural Analysis / EWS granular metrics
    // (BEHAVIOUR - Unsafe, BEHAVIOUR - Disruptive, and related incident templates).
    const metrics = countGranularBehaviourMetrics({
      behaviourEntries: (student && student.behaviourEntries) || [],
    });
    const disruptive = Number(metrics.disruptionCount || 0);
    const unsafe = Number(metrics.unsafeCount || 0);
    return {
      behaviour: disruptive,
      behaviourSupport: unsafe,
      disruptive,
      unsafe,
      total: disruptive + unsafe,
    };
  }

  function getStudentSuspensionColumnCount(student) {
    // Suspension Tracker total = internal + external (synced onto suspensionCount).
    const counts = (student && student.counts) || {};
    const fromCounts = Number(counts.externalSuspension || 0) + Number(counts.internalSuspension || 0);
    if (fromCounts > 0) return fromCounts;
    return Number((student && student.suspensionCount) || 0);
  }

  function getStudentSuspensionDays(student) {
    const days = Number(student && student.suspensionDays != null ? student.suspensionDays : 0);
    return Number.isFinite(days) && days > 0 ? days : 0;
  }

  function getStudentExternalSuspensionDays(student) {
    const external = Number(student && student.externalSuspensionDays != null ? student.externalSuspensionDays : NaN);
    if (Number.isFinite(external) && external >= 0) return external;
    // Fallback: when only totals exist, treat total days as external for legacy records.
    return getStudentSuspensionDays(student);
  }

  function formatSuspensionSummary(count, days) {
    const incidents = Number(count || 0);
    const totalDays = Number(days || 0);
    const incidentLabel = incidents === 1 ? "1 incident" : incidents + " incidents";
    const dayLabel = totalDays === 1 ? "1 day" : totalDays + " days";
    return { incidents, totalDays, incidentLabel, dayLabel };
  }

  function getStudentAdjustmentColumnCount(student) {
    const counts = (student && student.counts) || {};
    if (counts.adjustment != null) return Number(counts.adjustment || 0);
    return Number((student && student.adjustmentCount) || 0);
  }

  function getStudentWanderingColumnCounts(student) {
    const counts = getWanderingComplianceCounts(student);
    const prevClass = Number(counts.wanderingMissingNow || 0);
    const noPerm = Number(counts.wanderingLeftClass || 0);
    return {
      prevClass,
      noPerm,
      total: prevClass + noPerm,
    };
  }

  function renderActionCentreStatusBadge(isActive, activeLabel, inactiveLabel) {
    const label = isActive ? activeLabel : inactiveLabel;
    const badgeClass = isActive
      ? "leadership-doc-badge leadership-doc-badge--active"
      : "leadership-doc-badge leadership-doc-badge--missing";
    return `<span class="${badgeClass}">${escapeHtml(label)}</span>`;
  }

  function compileActionCentreStudentRows(students) {
    if (!students || !students.length) return [];
    // Incidents from timeframe-scoped students; document checklist from global master history.
    const enriched = students.map((student) => attachChronicleCompliance({ ...student }));
    const behaviourTop10 = getTopTenStudentNameSet(enriched, (student) => getStudentBehaviorColumnCounts(student).total);
    const wanderingTotalTop10 = getTopTenStudentNameSet(enriched, (student) => Number(student.wandering || 0));
    const wanderingNoPermTop10 = getTopTenStudentNameSet(
      enriched,
      (student) => getStudentWanderingColumnCounts(student).noPerm
    );
    const rowsByStudent = new Map();

    enriched.forEach((student) => {
      const name = student.name;
      const inBehaviourTier = behaviourTop10.has(name);
      const inWanderingTier = wanderingTotalTop10.has(name) || wanderingNoPermTop10.has(name);
      const totalIncidents = getStudentCombinedIncidentCount(student);
      const inHighIncidentBand = totalIncidents > 10;
      if (!inBehaviourTier && !inWanderingTier && !inHighIncidentBand) return;

      const behaviorCounts = getStudentBehaviorColumnCounts(student);
      const wanderingCounts = getStudentWanderingColumnCounts(student);
      const suspensionCount = getStudentSuspensionColumnCount(student);
      const suspensionDays = getStudentSuspensionDays(student);
      const externalSuspensionDays = getStudentExternalSuspensionDays(student);
      const adjustmentCount = getStudentAdjustmentColumnCount(student);
      const globalDocs = getGlobalDocumentCompliance(student);
      const ssgCount = Number(globalDocs.ssgCount || 0);
      const parentCommsCount = Number(globalDocs.parentCommsCount || 0);

      rowsByStudent.set(name, {
        studentName: name,
        behaviorCounts,
        wanderingCounts,
        suspensionCount,
        suspensionDays,
        externalSuspensionDays,
        adjustmentCount,
        iepStatusHtml: renderActionCentreStatusBadge(
          globalDocs.hasIEP,
          "✓ Active IEP On File",
          "⚠️ Missing IEP"
        ),
        bspStatusHtml: renderActionCentreStatusBadge(
          globalDocs.hasBSP,
          "✓ Active BSP On File",
          "⚠️ Missing BSP"
        ),
        safetyStatusHtml: renderActionCentreStatusBadge(
          globalDocs.hasSafetyPlan,
          "✓ Active Safety Plan On File",
          "⚠️ Missing Safety Plan"
        ),
        ssgCount,
        parentCommsCount,
        sortScore: externalSuspensionDays,
      });
    });

    return Array.from(rowsByStudent.values()).sort((a, b) => (
      b.externalSuspensionDays - a.externalSuspensionDays
      || b.behaviorCounts.total - a.behaviorCounts.total
      || a.studentName.localeCompare(b.studentName, undefined, { sensitivity: "base" })
    ));
  }

  function getExecutiveBriefingScopeLabel() {
    const scope = schoolState.currentScope;
    const timeFrame = getActiveTimeFrameSelection();
    const parts = [];
    if (scope.level === "year" && scope.year) parts.push("Year " + scope.year);
    else if (scope.level === "class" && scope.class) parts.push(String(scope.class));
    else if (scope.level === "student" && selectedStudent) parts.push(selectedStudent.name);
    else parts.push("Whole School");
    if (timeFrame.week) parts.push("Week " + timeFrame.week);
    else if (timeFrame.term) parts.push("Term " + timeFrame.term);
    else parts.push("All Weeks");
    return parts.join(" · ");
  }

  function getStudentComplianceGapFlags(student) {
    const flags = [];
    const docs = getGlobalDocumentCompliance(student);
    if (!docs.hasBSP) flags.push("No active BSP");
    if (!docs.hasSafetyPlan) flags.push("No Safety Plan");
    if (Number(docs.ssgCount || 0) === 0) flags.push("0 SSG Meetings");
    if (!docs.hasIEP) flags.push("No IEP logged");
    return flags;
  }

  function getStudentSupportSnapshot(student) {
    const docs = getGlobalDocumentCompliance(student);
    const yearRaw = String((student && (student.yearLevel || student.year)) || "").trim();
    return {
      name: student.name,
      yearLevel: yearRaw || "Unknown",
      hasIEP: docs.hasIEP,
      hasBSP: docs.hasBSP,
      ssgCount: Number(docs.ssgCount || 0),
      parentCommsCount: Number(docs.parentCommsCount || 0),
      // Incident metrics stay timeframe-scoped (from the student record passed in).
      behaviourCount: getStudentBehaviorColumnCounts(student).total,
      wanderingCount: getStudentWanderingColumnCounts(student).total,
      externalSuspensionDays: getStudentExternalSuspensionDays(student),
    };
  }

  /** Top ~10% cutoff (minimum 1 student when any positive values exist). */
  function getTopPercentCutoff(values, percent) {
    const ranked = (values || []).filter((n) => Number(n) > 0).sort((a, b) => b - a);
    if (!ranked.length) return null;
    const count = Math.max(1, Math.ceil(ranked.length * percent));
    return ranked[Math.min(count - 1, ranked.length - 1)];
  }

  function isHighRiskMetric(value, cohortValues, percent, absoluteThreshold) {
    const metric = Number(value || 0);
    if (metric > absoluteThreshold) return true;
    const cutoff = getTopPercentCutoff(cohortValues, percent);
    return cutoff != null && metric > 0 && metric >= cutoff;
  }

  function studentHasCoreSupportGap(snapshot) {
    return !snapshot.hasIEP
      || !snapshot.hasBSP
      || Number(snapshot.ssgCount || 0) === 0
      || Number(snapshot.parentCommsCount || 0) < 3;
  }

  function buildBriefingComplianceGaps(snapshot) {
    const gaps = [];
    if (!snapshot.hasIEP) {
      gaps.push({ key: "iep", label: "⚠️ Missing Individual Education Plan (IEP)" });
    }
    if (!snapshot.hasBSP) {
      gaps.push({ key: "bsp", label: "⚠️ Missing Behaviour Support Plan (BSP)" });
    }
    if (Number(snapshot.ssgCount || 0) === 0) {
      gaps.push({ key: "ssg", label: "⚠️ 0 SSG Meetings Logged" });
    }
    if (Number(snapshot.parentCommsCount || 0) < 3) {
      gaps.push({
        key: "parent",
        label: "⚠️ Parent Communication below threshold (" + Number(snapshot.parentCommsCount || 0) + " contacts)",
      });
    }
    return gaps;
  }

  /** Full checklist for Action Briefs — active docs from all-term history, not timeframe slice. */
  function buildBriefingComplianceStatusList(snapshot) {
    return [
      snapshot.hasIEP
        ? { key: "iep", ok: true, label: "✓ Active IEP On File" }
        : { key: "iep", ok: false, label: "⚠️ Missing Individual Education Plan (IEP)" },
      snapshot.hasBSP
        ? { key: "bsp", ok: true, label: "✓ Active BSP On File" }
        : { key: "bsp", ok: false, label: "⚠️ Missing Behaviour Support Plan (BSP)" },
      Number(snapshot.ssgCount || 0) > 0
        ? { key: "ssg", ok: true, label: "✓ SSG Meetings Logged (" + Number(snapshot.ssgCount || 0) + ")" }
        : { key: "ssg", ok: false, label: "⚠️ 0 SSG Meetings Logged" },
      Number(snapshot.parentCommsCount || 0) >= 3
        ? {
          key: "parent",
          ok: true,
          label: "✓ Parent / Carer Communication On File (" + Number(snapshot.parentCommsCount || 0) + ")",
        }
        : {
          key: "parent",
          ok: false,
          label: "⚠️ Parent Communication below threshold (" + Number(snapshot.parentCommsCount || 0) + " contacts)",
        },
    ];
  }

  function getWeeklyLeadershipAction(gaps) {
    const keys = (gaps || []).map((gap) => gap.key);
    if (keys.includes("bsp")) {
      return "Draft / activate a Behaviour Support Plan with the wellbeing lead this week.";
    }
    if (keys.includes("iep")) {
      return "Initiate or upload an active Individual Education Plan this week.";
    }
    if (keys.includes("ssg")) {
      return "Convene an SSG meeting and log outcomes in Chronicle this week.";
    }
    if (keys.includes("parent")) {
      return "Complete parent / carer communication contact(s) and log in Chronicle.";
    }
    return "Review support plan fidelity and monitor escalation triggers.";
  }

  function normalizeBriefingYearLevel(yearRaw) {
    const text = String(yearRaw || "").trim();
    const match = text.match(/(\d{1,2})/);
    if (!match) return null;
    const year = parseInt(match[1], 10);
    return year >= 7 && year <= 12 ? year : null;
  }

  function compareBriefingPriorityRank(a, b) {
    return (
      Number(b.externalSuspensionDays || 0) - Number(a.externalSuspensionDays || 0)
      || Number(b.behaviourCount || 0) - Number(a.behaviourCount || 0)
      || Number(b.wanderingCount || 0) - Number(a.wanderingCount || 0)
      || String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base" })
    );
  }

  function enrichBriefingPriorityRow(row, options) {
    const opts = options || {};
    const gaps = buildBriefingComplianceGaps(row);
    const badges = [];
    if (row.externalSuspensionDays > 0) {
      badges.push(row.externalSuspensionDays + " Ext. Susp Days");
    }
    if (row.behaviourCount > 0) {
      badges.push(row.behaviourCount + " Behaviours");
    }
    if (row.wanderingCount > 0) {
      badges.push(row.wanderingCount + " Wandering");
    }
    if (!badges.length) badges.push("Support gap review");

    let priorityBadge = "PRIORITY";
    if (opts.seniorFallback) priorityBadge = "SUPPORT GAP";
    else if (opts.meetsConditionA && opts.meetsConditionB) priorityBadge = "MULTI-RISK";
    else if (opts.meetsConditionA) priorityBadge = "SUSPENSION";
    else if (opts.highWandering && !opts.highBehaviour) priorityBadge = "WANDERING";
    else priorityBadge = "BEHAVIOUR";

    return {
      ...row,
      yearLevel: String(opts.yearNumber || row.yearLevel || "Unknown"),
      meetsConditionA: Boolean(opts.meetsConditionA),
      meetsConditionB: Boolean(opts.meetsConditionB),
      seniorFallback: Boolean(opts.seniorFallback),
      gaps,
      complianceStatus: buildBriefingComplianceStatusList(row),
      metricBadges: badges,
      priorityBadge,
      leadershipAction: getWeeklyLeadershipAction(gaps),
    };
  }

  function compileTopPriorityBriefingStudents(students) {
    const BRIEFING_YEAR_LEVELS = [7, 8, 9, 10, 11, 12];
    const PER_YEAR_LIMIT = 5;
    const enriched = (students || []).map((student) => attachChronicleCompliance({ ...student }));
    const snapshots = enriched.map((student) => {
      const snap = getStudentSupportSnapshot(student);
      const yearNumber = normalizeBriefingYearLevel(snap.yearLevel);
      return { ...snap, yearNumber };
    });
    const behaviourCohort = snapshots.map((row) => row.behaviourCount);
    const wanderingCohort = snapshots.map((row) => row.wanderingCount);

    const masterList = [];

    BRIEFING_YEAR_LEVELS.forEach((yearNumber) => {
      const yearStudents = snapshots.filter((row) => row.yearNumber === yearNumber);

      const primaryCandidates = yearStudents
        .map((row) => {
          const hasSupportGap = studentHasCoreSupportGap(row);
          const meetsConditionA = row.externalSuspensionDays >= 5 && hasSupportGap;
          const highBehaviour = isHighRiskMetric(row.behaviourCount, behaviourCohort, 0.1, 10);
          const highWandering = isHighRiskMetric(row.wanderingCount, wanderingCohort, 0.1, 5);
          const meetsConditionB = (highBehaviour || highWandering) && hasSupportGap;
          if (!meetsConditionA && !meetsConditionB) return null;
          return enrichBriefingPriorityRow(row, {
            yearNumber,
            meetsConditionA,
            meetsConditionB,
            highBehaviour,
            highWandering,
          });
        })
        .filter(Boolean)
        .sort(compareBriefingPriorityRank);

      const selected = primaryCandidates.slice(0, PER_YEAR_LIMIT);
      const selectedNames = new Set(selected.map((row) => row.name));

      // Senior fallback: fill Years 11–12 to 5 using support-gap students (incl. 0 susp/behaviour).
      if ((yearNumber === 11 || yearNumber === 12) && selected.length < PER_YEAR_LIMIT) {
        const remaining = yearStudents.filter((row) => !selectedNames.has(row.name) && studentHasCoreSupportGap(row));

        const zeroIncidentFallback = remaining
          .filter((row) => (
            Number(row.externalSuspensionDays || 0) === 0
            && Number(row.behaviourCount || 0) === 0
          ))
          .map((row) => enrichBriefingPriorityRow(row, {
            yearNumber,
            seniorFallback: true,
            meetsConditionA: false,
            meetsConditionB: false,
            highBehaviour: false,
            highWandering: false,
          }))
          .sort(compareBriefingPriorityRank);

        const otherSupportGapFallback = remaining
          .filter((row) => !(
            Number(row.externalSuspensionDays || 0) === 0
            && Number(row.behaviourCount || 0) === 0
          ))
          .map((row) => enrichBriefingPriorityRow(row, {
            yearNumber,
            seniorFallback: true,
            meetsConditionA: false,
            meetsConditionB: false,
            highBehaviour: false,
            highWandering: false,
          }))
          .sort(compareBriefingPriorityRank);

        zeroIncidentFallback.concat(otherSupportGapFallback).forEach((row) => {
          if (selected.length >= PER_YEAR_LIMIT) return;
          if (selectedNames.has(row.name)) return;
          selected.push(row);
          selectedNames.add(row.name);
        });
      }

      selected
        .sort(compareBriefingPriorityRank)
        .slice(0, PER_YEAR_LIMIT)
        .forEach((row) => masterList.push(row));
    });

    return masterList;
  }

  function groupBriefingStudentsByYearLevel(priorityStudents) {
    const BRIEFING_YEAR_LEVELS = [7, 8, 9, 10, 11, 12];
    const byYear = new Map();
    BRIEFING_YEAR_LEVELS.forEach((year) => byYear.set(String(year), []));

    (priorityStudents || []).forEach((student) => {
      const yearNumber = normalizeBriefingYearLevel(student.yearLevel);
      if (!yearNumber) return;
      const key = String(yearNumber);
      if (!byYear.has(key)) byYear.set(key, []);
      byYear.get(key).push(student);
    });

    return BRIEFING_YEAR_LEVELS.map((yearNumber) => {
      const key = String(yearNumber);
      const studentsForYear = (byYear.get(key) || []).slice().sort(compareBriefingPriorityRank);
      return {
        yearKey: key,
        title: "YEAR " + key + " PRIORITY TARGETS",
        students: studentsForYear,
      };
    }).filter((group) => group.students.length > 0);
  }

  function compileExecutivePriorityCasework(students) {
    return compileTopPriorityBriefingStudents(students).map((row) => ({
      name: row.name,
      totalIncidents: row.behaviourCount,
      gapFlags: row.gaps.map((gap) => gap.label),
      gapCount: row.gaps.length,
    }));
  }

  function compileCultureTrendAnalysis(students) {
    let totalPositives = 0;
    let totalEscalations = 0;
    let unpermittedWandering = 0;
    students.forEach((student) => {
      const behaviourEntries = filterBehaviourEntriesForTimeFrame(student.behaviourEntries || []);
      const metrics = countGranularBehaviourMetrics({ behaviourEntries });
      totalPositives += Number(metrics.positivePoints || 0);
      totalEscalations += Number(metrics.disruptionCount || 0)
        + Number(metrics.unsafeCount || 0)
        + Number(metrics.wanderingCount || 0);
      const wanderCounts = getWanderingComplianceCounts({
        ...student,
        behaviourEntries,
      });
      unpermittedWandering += Number(wanderCounts.wanderingLeftClass || 0);
    });
    const sentence = "Positive recognitions are currently tracking at "
      + totalPositives
      + " total entries, while behaviour and wandering escalations account for "
      + totalEscalations
      + " incidents; active unpermitted wandering accounts for "
      + unpermittedWandering
      + " logged events in the active reporting window.";
    return { totalPositives, totalEscalations, unpermittedWandering, sentence };
  }

  function compileHomeroomExecutiveSummary() {
    const rows = aggregateHomeroomLeaderboard();
    if (!rows.length) {
      return { top3: [], bottom3: [], hasData: false };
    }
    const withRatio = rows.map((row) => {
      const negativeTotal = Number(row.negativeTotal || 0);
      const positivePoints = Number(row.positivePoints || 0);
      const ratio = negativeTotal > 0
        ? positivePoints / negativeTotal
        : (positivePoints > 0 ? positivePoints : 0);
      return { ...row, ratio };
    });
    const top3 = [...withRatio]
      .sort((a, b) => b.ratio - a.ratio || b.positivePoints - a.positivePoints)
      .slice(0, 3);
    const bottom3 = [...withRatio]
      .sort((a, b) => a.ratio - b.ratio || b.negativeTotal - a.negativeTotal)
      .slice(0, 3);
    return { top3, bottom3, hasData: true };
  }

  function compileSystemComplianceLedger(students) {
    const enriched = students.map((student) => attachChronicleCompliance({ ...student }));
    const templateCounts = sumStudentTemplateCounts(enriched);
    schoolChronicleTemplateCounts = { ...templateCounts };
    return {
      activeIEPs: Number(templateCounts.iep || 0),
      activeBSPs: Number(templateCounts.bsp || 0),
      safetyPlans: Number(templateCounts.safetyPlan || 0),
      parentContacts: Number(templateCounts.parentComms || 0),
      ssgMeetings: Number(templateCounts.ssg || 0),
      phoneMisdemeanors: Number(templateCounts.phoneMisdemeanor || 0),
      externalSuspensions: Number(templateCounts.externalSuspension || 0),
      adjustments: Number(templateCounts.adjustment || 0),
      templateCounts,
    };
  }

  function getExecutiveBriefingDocumentStyles() {
    return `
      #whs-pdf-capture-root,
      #whs-pdf-capture-root *,
      .executive-briefing-sheet,
      .executive-briefing-sheet * {
        box-sizing: border-box;
      }
      .executive-briefing-sheet {
        width: 100%;
        max-width: 100%;
        margin: 0;
        padding: 0;
        color: #102a43;
        font-family: "Segoe UI", Calibri, Arial, sans-serif;
        font-size: 12pt;
        line-height: 1.4;
      }
      .briefing-header-banner {
        background: #0b3a66;
        color: #ffffff;
        padding: 0.85rem 1rem;
        margin: 0 0 0.85rem;
        width: 100%;
      }
      .briefing-header-banner .briefing-kicker {
        margin: 0;
        font-size: 0.75rem;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        opacity: 0.9;
      }
      .briefing-header-banner .briefing-title {
        margin: 0.2rem 0;
        font-size: 1.4rem;
        font-weight: 700;
      }
      .briefing-header-banner .briefing-meta {
        margin: 0;
        font-size: 0.9rem;
        opacity: 0.92;
      }
      .briefing-summary-line {
        margin: 0 0 0.75rem;
        font-size: 0.95rem;
        color: #334e68;
      }
      .briefing-year-block {
        width: 100%;
        margin: 0 0 0.9rem;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .briefing-year-heading {
        margin: 0 0 0.35rem;
        padding: 0.4rem 0.55rem;
        background: #d9e8f7;
        color: #0b3a66;
        font-size: 1rem;
        font-weight: 700;
        letter-spacing: 0.03em;
        border-left: 4px solid #0b3a66;
      }
      .briefing-priority-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        border: 1px solid #9fb3c8;
      }
      .briefing-priority-table th,
      .briefing-priority-table td {
        border: 1px solid #9fb3c8;
        padding: 0.45rem 0.5rem;
        vertical-align: top;
        font-size: 0.88rem;
        word-wrap: break-word;
      }
      .briefing-priority-table thead th {
        background: #f0f4f8;
        color: #102a43;
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        text-align: left;
      }
      .briefing-col-name { width: 20%; }
      .briefing-col-metrics { width: 22%; }
      .briefing-col-gaps { width: 30%; }
      .briefing-col-action { width: 28%; }
      .briefing-student-name {
        font-weight: 700;
        color: #102a43;
        margin-bottom: 0.25rem;
      }
      .briefing-priority-badge {
        display: inline-block;
        padding: 0.12rem 0.4rem;
        border-radius: 999px;
        background: #0b3a66;
        color: #fff;
        font-size: 0.68rem;
        font-weight: 700;
        letter-spacing: 0.04em;
      }
      .briefing-metric-badge {
        display: inline-block;
        margin: 0 0.25rem 0.25rem 0;
        padding: 0.15rem 0.4rem;
        border-radius: 0.25rem;
        background: #e6f0fa;
        color: #0b3a66;
        border: 1px solid #9fb3c8;
        font-size: 0.75rem;
        font-weight: 650;
        white-space: nowrap;
      }
      .briefing-gap-list {
        margin: 0;
        padding-left: 1rem;
      }
      .briefing-gap-list li {
        margin: 0.15rem 0;
        color: #9b1c1c;
      }
      .briefing-gap-list li.is-ok {
        color: #067647;
      }
      .briefing-gap-clear {
        color: #067647;
        font-weight: 600;
      }
      .briefing-empty-state {
        margin: 1rem 0;
        padding: 0.75rem 1rem;
        background: #ecfdf3;
        border: 1px solid #abefc6;
        color: #067647;
        font-weight: 600;
        border-radius: 0.35rem;
      }
    `;
  }

  function buildBriefingYearBlockHtml(group) {
    const rowsHtml = (group.students || []).map((student) => {
      const badgesHtml = (student.metricBadges || []).map((badge) => (
        "<span class=\"briefing-metric-badge\">" + escapeHtml(badge) + "</span>"
      )).join("");
      const statusItems = (student.complianceStatus && student.complianceStatus.length)
        ? student.complianceStatus
        : (student.gaps || []).map((gap) => ({ ok: false, label: gap.label }));
      const gapsHtml = statusItems.length
        ? "<ul class=\"briefing-gap-list\">" + statusItems.map((item) => (
          "<li class=\"" + (item.ok ? "is-ok" : "") + "\"><strong>"
          + escapeHtml(item.label) + "</strong></li>"
        )).join("") + "</ul>"
        : "<span class=\"briefing-gap-clear\">No documentation gaps</span>";
      return (
        "<tr>"
        + "<td class=\"briefing-col-name\">"
        + "<div class=\"briefing-student-name\">" + escapeHtml(student.name) + "</div>"
        + "<span class=\"briefing-priority-badge\">" + escapeHtml(student.priorityBadge) + "</span>"
        + "</td>"
        + "<td class=\"briefing-col-metrics\">" + badgesHtml + "</td>"
        + "<td class=\"briefing-col-gaps\">" + gapsHtml + "</td>"
        + "<td class=\"briefing-col-action\">" + escapeHtml(student.leadershipAction) + "</td>"
        + "</tr>"
      );
    }).join("");

    return (
      "<section class=\"briefing-year-block\" data-year-block=\"" + escapeHtml(String(group.yearKey || "")) + "\">"
      + "<h2 class=\"briefing-year-heading\">" + escapeHtml(group.title) + "</h2>"
      + "<table class=\"briefing-priority-table\">"
      + "<thead><tr>"
      + "<th scope=\"col\">Student Name &amp; Priority Badge</th>"
      + "<th scope=\"col\">Key Trigger Metrics</th>"
      + "<th scope=\"col\">Compliance Checklist (All Terms)</th>"
      + "<th scope=\"col\">Weekly Leadership Action</th>"
      + "</tr></thead>"
      + "<tbody>" + (rowsHtml || "<tr><td colspan=\"4\">No students in this year band.</td></tr>") + "</tbody>"
      + "</table>"
      + "</section>"
    );
  }

  function wrapActionBriefPageHtml(options) {
    const opts = options || {};
    return (
      "<style>" + getExecutiveBriefingDocumentStyles() + "</style>"
      + "<article class=\"executive-briefing-sheet\">"
      + "<header class=\"briefing-header-banner\">"
      + "<p class=\"briefing-kicker\">WHS Student Profiles</p>"
      + "<h1 class=\"briefing-title\">" + escapeHtml(opts.title || "Weekly Executive Briefing") + "</h1>"
      + "<p class=\"briefing-meta\">" + escapeHtml(opts.meta || "") + "</p>"
      + "</header>"
      + (opts.summary
        ? "<p class=\"briefing-summary-line\">" + escapeHtml(opts.summary) + "</p>"
        : "")
      + (opts.bodyHtml || "")
      + "</article>"
    );
  }

  function buildActionBriefImagePages(students) {
    const generatedAt = new Date().toLocaleString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    const scopeLabel = getExecutiveBriefingScopeLabel();
    const priorityStudents = compileTopPriorityBriefingStudents(students);
    const yearGroups = groupBriefingStudentsByYearLevel(priorityStudents);
    const byYear = new Map(yearGroups.map((group) => [String(group.yearKey), group]));
    const meta = scopeLabel + " · Generated " + generatedAt;

    function groupsForYears(years) {
      return years
        .map((year) => byYear.get(String(year)))
        .filter((group) => group && group.students && group.students.length);
    }

    const pagePairs = [
      { key: "7-8", label: "Years 7–8", years: [7, 8], filename: "Action_Brief_Years_7-8.png" },
      { key: "9-10", label: "Years 9–10", years: [9, 10], filename: "Action_Brief_Years_9-10.png" },
      { key: "11-12", label: "Years 11–12", years: [11, 12], filename: "Action_Brief_Years_11-12.png" },
    ].map((page) => {
      const groups = groupsForYears(page.years);
      const bodyHtml = groups.length
        ? groups.map((group) => buildBriefingYearBlockHtml(group)).join("")
        : "<p class=\"briefing-empty-state\">No priority students currently flagged for " + escapeHtml(page.label) + ".</p>";
      return {
        ...page,
        html: wrapActionBriefPageHtml({
          title: "Action Brief — " + page.label,
          meta,
          summary: "Coordinator pack for " + page.label + " (readable A4/slide proportions).",
          bodyHtml,
        }),
      };
    });

    const yearCards = [7, 8, 9, 10, 11, 12].map((year) => {
      const group = byYear.get(String(year)) || {
        yearKey: String(year),
        title: "YEAR " + year + " PRIORITY TARGETS",
        students: [],
      };
      return {
        key: String(year),
        label: "Year " + year,
        filename: "Action_Brief_Year_" + year + ".png",
        html: wrapActionBriefPageHtml({
          title: "Action Brief — Year " + year,
          meta,
          summary: "Year " + year + " priority targets only.",
          bodyHtml: buildBriefingYearBlockHtml(group),
        }),
      };
    });

    return { pagePairs, yearCards, yearGroups, meta, scopeLabel };
  }

  function buildExecutiveBriefingDocument(students) {
    const generatedAt = new Date().toLocaleString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    const scopeLabel = getExecutiveBriefingScopeLabel();
    const priorityStudents = compileTopPriorityBriefingStudents(students);
    const yearGroups = groupBriefingStudentsByYearLevel(priorityStudents);
    const yearBlocksHtml = yearGroups.length
      ? yearGroups.map((group) => buildBriefingYearBlockHtml(group)).join("")
      : "<p class=\"briefing-empty-state\">✅ No students currently meet the critical priority thresholds for this weekly briefing.</p>";

    return (
      "<style id=\"executive-briefing-print-template\">" + getExecutiveBriefingDocumentStyles() + "</style>"
      + "<article class=\"executive-briefing-sheet\">"
      + "<header class=\"briefing-header-banner\">"
      + "<p class=\"briefing-kicker\">WHS Student Profiles</p>"
      + "<h1 class=\"briefing-title\">Weekly Executive Briefing</h1>"
      + "<p class=\"briefing-meta\">" + escapeHtml(scopeLabel) + " · Generated " + escapeHtml(generatedAt) + "</p>"
      + "</header>"
      + "<p class=\"briefing-summary-line\">"
      + "Master priority roster: up to 5 students per year level (Years 7–12), "
      + priorityStudents.length + " student" + (priorityStudents.length === 1 ? "" : "s") + " total. "
      + "Ranked within each year by external suspension days, then behaviour counts, then wandering."
      + "</p>"
      + yearBlocksHtml
      + "</article>"
    );
  }

  function showExportToast(message) {
    let toast = document.getElementById("whs-export-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "whs-export-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.className = "whs-export-toast is-visible";
    window.clearTimeout(showExportToast._timer);
    showExportToast._timer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2200);
  }

  function ensureExportUiStyles() {
    if (document.getElementById("whs-export-ui-styles")) return;
    const style = document.createElement("style");
    style.id = "whs-export-ui-styles";
    style.textContent = `
      .whs-export-modal-backdrop {
        position: fixed; inset: 0; z-index: 9998;
        background: rgba(16, 42, 67, 0.55);
        display: flex; align-items: center; justify-content: center;
        padding: 1rem;
      }
      .whs-export-modal {
        background: #fff; color: #102a43;
        width: min(920px, 100%);
        max-height: min(90vh, 900px);
        overflow: auto;
        border-radius: 0.6rem;
        box-shadow: 0 18px 50px rgba(16, 42, 67, 0.28);
        border: 1px solid #9fb3c8;
      }
      .whs-export-modal__header {
        display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem;
        padding: 1rem 1.1rem; background: #0b3a66; color: #fff;
      }
      .whs-export-modal__header h2 { margin: 0; font-size: 1.15rem; }
      .whs-export-modal__header p { margin: 0.25rem 0 0; opacity: 0.9; font-size: 0.85rem; }
      .whs-export-modal__close {
        border: 0; background: transparent; color: #fff; font-size: 1.4rem;
        cursor: pointer; line-height: 1; padding: 0.15rem 0.35rem;
      }
      .whs-export-modal__body { padding: 1rem 1.1rem; }
      .whs-export-modal__preview {
        border: 1px solid #9fb3c8; border-radius: 0.4rem; padding: 0.85rem;
        background: #f8fbff; max-height: 50vh; overflow: auto;
      }
      .whs-export-modal__actions {
        display: flex; flex-wrap: wrap; gap: 0.6rem;
        padding: 0.85rem 1.1rem 1.1rem; border-top: 1px solid #d9e2ec;
      }
      .whs-export-modal__actions button {
        border: 1px solid #0b3a66; background: #0b3a66; color: #fff;
        border-radius: 0.4rem; padding: 0.55rem 0.85rem; font-weight: 650; cursor: pointer;
      }
      .whs-export-modal__actions button.secondary {
        background: #fff; color: #0b3a66;
      }
      .whs-export-inline-btn {
        border: 1px solid #0b3a66; background: #0b3a66; color: #fff;
        border-radius: 0.4rem; padding: 0.5rem 0.8rem; font-weight: 650; cursor: pointer;
        margin: 0.35rem 0 0.75rem;
      }
      .whs-export-toast {
        position: fixed; z-index: 10000; left: 50%; bottom: 1.4rem;
        transform: translateX(-50%) translateY(120%);
        background: #067647; color: #fff; padding: 0.65rem 1rem;
        border-radius: 999px; font-weight: 650; opacity: 0;
        transition: transform 0.2s ease, opacity 0.2s ease;
        pointer-events: none;
      }
      .whs-export-toast.is-visible {
        opacity: 1; transform: translateX(-50%) translateY(0);
      }
      .champions-bulletin-card {
        display: grid; gap: 0.55rem;
      }
      .champions-bulletin-card .champion-row {
        display: flex; justify-content: space-between; gap: 0.75rem;
        padding: 0.55rem 0.7rem; border: 1px solid #abefc6; border-radius: 0.4rem;
        background: #ecfdf3;
      }
      .macro-dashboard-title-row,
      .positive-export-header-row {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem;
      }
      #whs-pdf-capture-root,
      #whs-pdf-capture-inner,
      #whs-pdf-capture-root * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    `;
    document.head.appendChild(style);
  }

  let snapshotBulletinChartInstances = [];

  function destroySnapshotBulletinCharts() {
    snapshotBulletinChartInstances.forEach((chart) => {
      try {
        if (chart && typeof chart.destroy === "function") chart.destroy();
      } catch (err) {
        /* ignore */
      }
    });
    snapshotBulletinChartInstances = [];
  }

  let exportModalEscHandler = null;

  function closeExportModal() {
    destroySnapshotBulletinCharts();
    // The Escape listener used to remove itself only on the Escape path, so closing via
    // the × button, a backdrop click or the Close action left one attached to document
    // for good — one more on every open/close cycle.
    if (exportModalEscHandler) {
      document.removeEventListener("keydown", exportModalEscHandler);
      exportModalEscHandler = null;
    }
    const backdrop = document.getElementById("whs-export-modal-backdrop");
    if (backdrop) backdrop.remove();
  }

  function openExportModal(options) {
    ensureExportUiStyles();
    closeExportModal();
    const opts = options || {};
    const actionsBlock = '<div class="whs-export-modal__actions"></div>';
    const bodyBlock = `
        <div class="whs-export-modal__body">
          <div class="whs-export-modal__preview">${opts.previewHtml || ""}</div>
        </div>`;
    const backdrop = document.createElement("div");
    backdrop.id = "whs-export-modal-backdrop";
    backdrop.className = "whs-export-modal-backdrop";
    backdrop.innerHTML = `
      <div class="whs-export-modal" role="dialog" aria-modal="true" aria-labelledby="whs-export-modal-title">
        <div class="whs-export-modal__header">
          <div>
            <h2 id="whs-export-modal-title">${escapeHtml(opts.title || "Export")}</h2>
            <p>${escapeHtml(opts.subtitle || "")}</p>
          </div>
          <button type="button" class="whs-export-modal__close" data-export-close aria-label="Close">×</button>
        </div>
        ${opts.actionsFirst ? actionsBlock + bodyBlock : bodyBlock + actionsBlock}
      </div>`;
    document.body.appendChild(backdrop);

    const actionsHost = backdrop.querySelector(".whs-export-modal__actions");
    (opts.actions || []).forEach((action) => {
      const btn = document.createElement("button");
      btn.type = "button";
      if (action.secondary) btn.className = "secondary";
      btn.textContent = action.label;
      btn.addEventListener("click", () => action.onClick());
      actionsHost.appendChild(btn);
    });

    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) closeExportModal();
    });
    backdrop.querySelector("[data-export-close]").addEventListener("click", closeExportModal);
    exportModalEscHandler = function onEsc(event) {
      if (event.key === "Escape") closeExportModal();
    };
    document.addEventListener("keydown", exportModalEscHandler);
    return backdrop;
  }

  async function copyTextToClipboard(plainText, htmlText) {
    const text = String(plainText || "");
    const html = String(htmlText || plainText || "");
    const successToast = "✨ Styled summary copied to clipboard! Ready to paste into Email or Bulletin.";

    function copyViaExecCommandFallback() {
      const container = document.createElement("div");
      container.setAttribute("contenteditable", "true");
      container.setAttribute("aria-hidden", "true");
      Object.assign(container.style, {
        position: "fixed",
        left: "50%",
        top: "18%",
        transform: "translateX(-50%)",
        width: "min(680px, 92vw)",
        maxHeight: "42vh",
        overflow: "auto",
        background: "#ffffff",
        color: "#102a43",
        border: "2px solid #1e3a8a",
        borderRadius: "8px",
        padding: "14px",
        zIndex: "10002",
        boxShadow: "0 12px 40px rgba(16,42,67,0.28)",
        opacity: "1",
        fontFamily: "Segoe UI, Arial, sans-serif",
      });
      container.innerHTML = html;
      document.body.appendChild(container);

      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(container);
      selection.removeAllRanges();
      selection.addRange(range);

      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (err) {
        ok = false;
      }

      selection.removeAllRanges();
      window.setTimeout(() => container.remove(), 120);
      return ok;
    }

    try {
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([text], { type: "text/plain" }),
          }),
        ]);
        showExportToast(successToast);
        return true;
      }
    } catch (err) {
      /* fall through */
    }

    if (copyViaExecCommandFallback()) {
      showExportToast(successToast);
      return true;
    }

    try {
      await navigator.clipboard.writeText(text);
      showExportToast(successToast);
      return true;
    } catch (err) {
      window.alert("Unable to copy to clipboard in this browser.");
      return false;
    }
  }

  function loadHtml2CanvasLibrary() {
    if (window.html2canvas) return Promise.resolve(true);
    if (loadHtml2CanvasLibrary._promise) return loadHtml2CanvasLibrary._promise;
    loadHtml2CanvasLibrary._promise = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";
      script.async = true;
      script.onload = () => resolve(typeof window.html2canvas === "function");
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });
    return loadHtml2CanvasLibrary._promise;
  }

  function waitForNextPaint() {
    return new Promise((resolve) => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          window.setTimeout(resolve, 280);
        });
      });
    });
  }

  function removeExportCaptureContainer() {
    const existing = document.getElementById("whs-pdf-capture-root");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  /**
   * Isolated off-screen render wrapper for image capture — never use modal overflow DOM.
   */
  function mountIsolatedExportCaptureContainer(html, options) {
    removeExportCaptureContainer();
    const opts = options || {};
    const widthPx = Number(opts.widthPx) > 0 ? Number(opts.widthPx) : 1000;

    const tempContainer = document.createElement("div");
    tempContainer.id = "whs-pdf-capture-root";
    tempContainer.setAttribute("aria-hidden", "true");
    Object.assign(tempContainer.style, {
      position: "fixed",
      top: "0",
      left: "0",
      width: widthPx + "px",
      margin: "0",
      padding: "24px",
      background: "#ffffff",
      color: "#102a43",
      zIndex: "-9999",
      boxSizing: "border-box",
      overflow: "visible",
      maxHeight: "none",
      height: "auto",
      opacity: "1",
      visibility: "visible",
      pointerEvents: "none",
      WebkitPrintColorAdjust: "exact",
      printColorAdjust: "exact",
    });

    const content = document.createElement("div");
    content.id = "whs-pdf-capture-inner";
    Object.assign(content.style, {
      width: "100%",
      margin: "0",
      padding: "0",
      background: "#ffffff",
      boxSizing: "border-box",
      WebkitPrintColorAdjust: "exact",
      printColorAdjust: "exact",
    });
    content.innerHTML = String(html || "");
    tempContainer.appendChild(content);
    document.body.appendChild(tempContainer);

    window.scrollTo(0, 0);
    void tempContainer.offsetWidth;
    void tempContainer.offsetHeight;
    return tempContainer;
  }

  function triggerBrowserFileDownload(filename, hrefOrUrl) {
    const link = document.createElement("a");
    link.href = hrefOrUrl;
    link.download = filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function downloadHtmlAsPngImage(html, filename, canvasOptions) {
    const safeName = filename || "Weekly_Executive_Briefing.png";
    const opts = canvasOptions || {};
    const windowWidth = Number(opts.windowWidth) > 0 ? Number(opts.windowWidth) : 1000;
    const scale = Number(opts.scale) > 0 ? Number(opts.scale) : 3;
    const tempContainer = mountIsolatedExportCaptureContainer(html, { widthPx: windowWidth });
    await waitForNextPaint();

    const loaded = await loadHtml2CanvasLibrary();
    if (!loaded || typeof window.html2canvas !== "function") {
      removeExportCaptureContainer();
      window.alert("Image export requires html2canvas. Check your network connection and try again.");
      return false;
    }

    try {
      const canvas = await window.html2canvas(tempContainer, {
        scale: scale,
        useCORS: true,
        backgroundColor: "#ffffff",
        windowWidth: windowWidth,
        scrollX: 0,
        scrollY: 0,
        logging: false,
      });
      const dataUrl = canvas.toDataURL("image/png");
      triggerBrowserFileDownload(safeName, dataUrl);
      if (!opts.silentToast) showExportToast("Image download started");
      return true;
    } catch (err) {
      console.warn("html2canvas export failed:", err);
      if (!opts.silentToast) window.alert("Unable to generate the PNG image. Please try again.");
      return false;
    } finally {
      removeExportCaptureContainer();
    }
  }

  async function downloadActionBriefImagesSequentially(pages) {
    const list = (pages || []).filter((page) => page && page.html);
    if (!list.length) {
      window.alert("No Action Brief image pages are available to download.");
      return false;
    }
    showExportToast("Downloading " + list.length + " Action Brief image(s)…");
    for (let i = 0; i < list.length; i += 1) {
      const page = list[i];
      // Stagger downloads so browsers do not collapse sequential save prompts.
      await downloadHtmlAsPngImage(page.html, page.filename, {
        scale: 3,
        windowWidth: 1000,
        silentToast: true,
      });
      await new Promise((resolve) => window.setTimeout(resolve, 450));
    }
    showExportToast("Action Brief images downloaded");
    return true;
  }

  function buildActionBriefGalleryHtml(imagePages) {
    const pairButtons = (imagePages.pagePairs || []).map((page) => (
      "<button type=\"button\" class=\"whs-export-inline-btn\" data-action-brief-img=\""
      + escapeHtml(page.key) + "\">🖼️ Download " + escapeHtml(page.label) + " Image</button>"
    )).join("");
    const yearButtons = (imagePages.yearCards || []).map((page) => (
      "<button type=\"button\" class=\"whs-export-inline-btn secondary\" data-action-brief-year=\""
      + escapeHtml(page.key) + "\" style=\"background:#fff;color:#0b3a66;\">Year "
      + escapeHtml(page.key) + "</button>"
    )).join("");

    return (
      "<div class=\"action-brief-image-gallery\" style=\"margin:0 0 1rem;padding:0.85rem;border:1px solid #9fb3c8;border-radius:0.5rem;background:#fff;\">"
      + "<h3 style=\"margin:0 0 0.35rem;color:#0b3a66;\">Image Export Gallery</h3>"
      + "<p style=\"margin:0 0 0.65rem;color:#334e68;font-size:0.9rem;\">"
      + "Readable cohort cards for year coordinators (high-DPI PNG). Prefer pair packs for email; use single-year cards if needed."
      + "</p>"
      + "<div style=\"display:flex;flex-wrap:wrap;gap:0.45rem;margin:0 0 0.65rem;\">" + pairButtons + "</div>"
      + "<div style=\"margin:0 0 0.35rem;font-size:0.8rem;font-weight:700;color:#0b3a66;\">Single-year cards</div>"
      + "<div style=\"display:flex;flex-wrap:wrap;gap:0.35rem;margin:0 0 0.65rem;\">" + yearButtons + "</div>"
      + "<button type=\"button\" class=\"whs-export-inline-btn\" data-action-brief-img=\"all-years\">⬇️ Download All Year Cards (6 PNGs)</button>"
      + "</div>"
    );
  }

  function wireActionBriefGalleryButtons(imagePages) {
    const backdrop = document.getElementById("whs-export-modal-backdrop");
    if (!backdrop) return;
    const pairMap = new Map((imagePages.pagePairs || []).map((page) => [page.key, page]));
    const yearMap = new Map((imagePages.yearCards || []).map((page) => [page.key, page]));

    backdrop.querySelectorAll("[data-action-brief-img]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.getAttribute("data-action-brief-img");
        if (key === "all-years") {
          await downloadActionBriefImagesSequentially(imagePages.yearCards);
          return;
        }
        const page = pairMap.get(key);
        if (!page) return;
        await downloadHtmlAsPngImage(page.html, page.filename, { scale: 3, windowWidth: 1000 });
      });
    });

    backdrop.querySelectorAll("[data-action-brief-year]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.getAttribute("data-action-brief-year");
        const page = yearMap.get(key);
        if (!page) return;
        await downloadHtmlAsPngImage(page.html, page.filename, { scale: 3, windowWidth: 1000 });
      });
    });
  }

  function downloadAsWordDoc(filename, htmlContent) {
    const safeName = filename || "Weekly_Executive_Briefing.doc";
    const header = "<html xmlns:o='urn:schemas-microsoft-com:office:office' "
      + "xmlns:w='urn:schemas-microsoft-com:office:word' "
      + "xmlns='http://www.w3.org/TR/REC-html40'>"
      + "<head><meta charset='utf-8'><title>Export</title>"
      + "<style>body{font-family:Arial,sans-serif;font-size:10pt;}"
      + "table{border-collapse:collapse;width:100%;}"
      + "td,th{border:1px solid #ccc;padding:6px;}"
      + ".briefing-header-banner,.briefing-year-heading{background:#0b3a66;color:#fff;padding:8px;}"
      + ".briefing-metric-badge,.briefing-priority-badge{display:inline-block;padding:2px 6px;border:1px solid #ccc;margin:2px;}"
      + "</style></head><body>";
    const footer = "</body></html>";
    const sourceHTML = header + String(htmlContent || "") + footer;
    const blob = new Blob(["\ufeff", sourceHTML], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    triggerBrowserFileDownload(safeName, url);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    showExportToast("Word document download started");
    return true;
  }

  function buildStandardExportActions(htmlContent, baseFilename, copyPayload) {
    const pngName = (baseFilename || "Weekly_Executive_Briefing") + ".png";
    const docName = (baseFilename || "Weekly_Executive_Briefing") + ".doc";
    return [
      {
        label: "🖼️ Download Image (PNG)",
        onClick: async () => {
          await downloadHtmlAsPngImage(htmlContent, pngName, { scale: 3, windowWidth: 1000 });
        },
      },
      {
        label: "📄 Download Word Doc (.doc)",
        onClick: () => {
          downloadAsWordDoc(docName, htmlContent);
        },
      },
      {
        label: "📋 Copy Styled Email Summary",
        secondary: true,
        onClick: async () => {
          await copyTextToClipboard(
            copyPayload && copyPayload.plainText,
            copyPayload && copyPayload.htmlText
          );
        },
      },
      {
        label: "Close",
        secondary: true,
        onClick: () => closeExportModal(),
      },
    ];
  }

  function richEmailShell(title, subtitle, bodyHtml) {
    return (
      '<div style="font-family:Segoe UI,Arial,sans-serif;color:#102a43;line-height:1.45;max-width:720px;">'
      + '<div style="background-color:#1e3a8a;color:#ffffff;padding:12px 16px;border-radius:6px;margin:0 0 14px 0;">'
      + '<div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">WHS Student Profiles</div>'
      + '<div style="font-size:18px;font-weight:700;margin-top:4px;">' + escapeHtml(title) + "</div>"
      + (subtitle
        ? '<div style="font-size:12px;margin-top:4px;opacity:0.92;">' + escapeHtml(subtitle) + "</div>"
        : "")
      + "</div>"
      + bodyHtml
      + "</div>"
    );
  }

  function richYearPill(yearLabel) {
    return (
      '<span style="display:inline-block;background-color:#1e3a8a;color:#ffffff;padding:4px 10px;'
      + 'border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.03em;'
      + 'font-family:Segoe UI,Arial,sans-serif;">'
      + escapeHtml(String(yearLabel))
      + "</span>"
    );
  }

  function richMetricBadge(label) {
    const text = String(label || "");
    let bg = "#e0e7ff";
    let border = "#3730a3";
    let color = "#312e81";
    if (/susp/i.test(text)) {
      bg = "#fee2e2"; border = "#dc2626"; color = "#991b1b";
    } else if (/behav/i.test(text)) {
      bg = "#ffedd5"; border = "#ea580c"; color = "#9a3412";
    } else if (/wander|positive/i.test(text)) {
      bg = "#dcfce7"; border = "#16a34a"; color = "#166534";
    }
    return (
      '<span style="display:inline-block;margin:0 6px 6px 0;padding:3px 8px;border-radius:999px;'
      + "background-color:" + bg + ";border:1px solid " + border + ";color:" + color + ";"
      + 'font-size:11px;font-weight:700;font-family:Segoe UI,Arial,sans-serif;">'
      + escapeHtml(text)
      + "</span>"
    );
  }

  function richWarningItem(label) {
    return (
      '<li style="margin:4px 0;color:#9b1c1c;font-weight:700;font-family:Segoe UI,Arial,sans-serif;">'
      + escapeHtml(String(label || ""))
      + "</li>"
    );
  }

  function buildBriefingEmailSummary(students) {
    const priorityStudents = compileTopPriorityBriefingStudents(students);
    const yearGroups = groupBriefingStudentsByYearLevel(priorityStudents);
    const scopeLabel = getExecutiveBriefingScopeLabel();
    const plainLines = [
      "WHS WEEKLY EXECUTIVE BRIEFING — PRIORITY TARGETS",
      "Scope: " + scopeLabel,
      "",
    ];

    if (!yearGroups.length) {
      plainLines.push("No priority students currently meet the weekly briefing thresholds.");
      return {
        plainText: plainLines.join("\n"),
        htmlText: richEmailShell(
          "Weekly Executive Briefing",
          scopeLabel,
          '<p style="margin:0;font-family:Segoe UI,Arial,sans-serif;">No priority students currently meet the weekly briefing thresholds.</p>'
        ),
      };
    }

    let bodyHtml = "";
    yearGroups.forEach((group) => {
      plainLines.push(group.title);
      bodyHtml += '<div style="margin:0 0 14px 0;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;">';
      bodyHtml += '<div style="margin:0 0 8px 0;">' + richYearPill(group.title.replace(/\s*PRIORITY TARGETS$/i, "").trim() || group.title) + "</div>";

      group.students.forEach((student) => {
        const gaps = (student.gaps || []).map((gap) => gap.label);
        const metrics = student.metricBadges || [];
        plainLines.push(
          "- " + student.name
          + " | " + metrics.join(", ")
          + (gaps.length ? " | Gaps: " + gaps.join("; ") : "")
        );
        bodyHtml += '<div style="margin:0 0 10px 0;padding:8px 0;border-top:1px solid #e2e8f0;">';
        bodyHtml += '<div style="font-weight:700;font-size:14px;margin:0 0 6px 0;font-family:Segoe UI,Arial,sans-serif;">'
          + escapeHtml(student.name) + "</div>";
        bodyHtml += '<div style="margin:0 0 6px 0;">'
          + metrics.map((badge) => richMetricBadge(badge)).join("")
          + "</div>";
        if (gaps.length) {
          bodyHtml += '<ul style="margin:0;padding-left:18px;">'
            + gaps.map((gap) => richWarningItem(gap)).join("")
            + "</ul>";
        }
        bodyHtml += "</div>";
      });

      plainLines.push("");
      bodyHtml += "</div>";
    });

    return {
      plainText: plainLines.join("\n"),
      htmlText: richEmailShell("Weekly Executive Briefing — Priority Targets", scopeLabel, bodyHtml),
    };
  }

  function exportWeeklyExecutiveBriefing() {
    const students = getActiveData();
    if (!students.length || !schema) {
      window.alert("Upload behaviour data and select a scope before exporting the weekly executive briefing.");
      return;
    }

    const reportHtml = buildExecutiveBriefingDocument(students);
    const emailSummary = buildBriefingEmailSummary(students);
    const imagePages = buildActionBriefImagePages(students);
    const galleryHtml = buildActionBriefGalleryHtml(imagePages);

    openExportModal({
      title: "Weekly Executive Briefing",
      subtitle: "Download readable cohort image cards (Years 7–8 / 9–10 / 11–12), Word doc, or copy a styled email summary.",
      previewHtml: galleryHtml + reportHtml,
      actions: [
        {
          label: "⬇️ Download All Year Cards (6 PNGs)",
          onClick: async () => {
            await downloadActionBriefImagesSequentially(imagePages.yearCards);
          },
        },
        {
          label: "📄 Download Word Doc (.doc)",
          onClick: () => {
            downloadAsWordDoc("Weekly_Executive_Briefing.doc", reportHtml);
          },
        },
        {
          label: "📋 Copy Styled Email Summary",
          secondary: true,
          onClick: async () => {
            await copyTextToClipboard(emailSummary.plainText, emailSummary.htmlText);
          },
        },
        {
          label: "Close",
          secondary: true,
          onClick: () => closeExportModal(),
        },
      ],
    });

    wireActionBriefGalleryButtons(imagePages);
  }

  function compileSnapshotBulletinPayload(students) {
    // One aggregation pass drives tiles, highlights text, and Chart.js datasets.
    const totals = getSnapshotTotals(students || []);
    const scopeLabel = getExecutiveBriefingScopeLabel();
    return {
      scopeLabel,
      generatedAt: new Date().toLocaleString(undefined, {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      totalPositivePoints: totals.totalPositivePoints,
      totalPositives: totals.totalPositivePoints,
      recognitionEntries: totals.recognitionEntries,
      celebrationEntries: totals.celebrationEntries,
      totalIncidents: totals.totalIncidents,
      totalDisruptive: totals.totalDisruptive,
      totalWandering: totals.totalWandering,
      totalUnsafe: totals.totalUnsafe,
      unpermittedWandering: totals.unpermittedWandering,
      positiveRatio: totals.positiveRatio,
      ratioLabel: totals.ratioLabel,
      averageAttendance: totals.averageAttendance,
      averageAttendanceLabel: totals.averageAttendanceLabel,
      cultureBreakdown: totals.cultureBreakdown,
      positivePointsByYear: totals.positivePointsByYear,
      attendanceRateByYear: totals.attendanceRateByYear,
      chartDatasets: totals.chartDatasets,
      highlights: totals.highlights,
      snapshotTotals: totals,
    };
  }

  function getSnapshotBulletinInfographicStyles() {
    return `
      .whs-bulletin-infographic {
        width: 100%;
        max-width: 950px;
        margin: 0 auto;
        background: #f8fafc;
        color: #102a43;
        font-family: "Segoe UI", Calibri, Arial, sans-serif;
        border: 1px solid #9fb3c8;
        overflow: hidden;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .whs-bulletin-infographic__banner {
        background: #0b3a66;
        color: #ffffff;
        padding: 1rem 1.15rem 1.05rem;
      }
      .whs-bulletin-infographic__kicker {
        margin: 0;
        font-size: 0.72rem;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        opacity: 0.88;
      }
      .whs-bulletin-infographic__title {
        margin: 0.35rem 0 0.2rem;
        font-size: 1.35rem;
        font-weight: 750;
        line-height: 1.25;
        color: #ffffff;
      }
      .whs-bulletin-infographic__meta {
        margin: 0;
        font-size: 0.82rem;
        opacity: 0.92;
      }
      .whs-bulletin-infographic__body {
        padding: 0.9rem 1rem 1.05rem;
      }
      .whs-bulletin-metric-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 0.55rem;
        margin: 0 0 0.9rem;
      }
      .whs-bulletin-metric-tile {
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 0.45rem;
        padding: 0.65rem 0.7rem;
        min-height: 4.4rem;
      }
      .whs-bulletin-metric-tile--positives { border-top: 3px solid #16a34a; }
      .whs-bulletin-metric-tile--incidents { border-top: 3px solid #ea580c; }
      .whs-bulletin-metric-tile--ratio { border-top: 3px solid #1e3a8a; }
      .whs-bulletin-metric-tile--attendance { border-top: 3px solid #0891b2; }
      .whs-bulletin-metric-tile .label {
        display: block;
        font-size: 0.68rem;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #486581;
        margin: 0 0 0.3rem;
      }
      .whs-bulletin-metric-tile .value {
        font-size: 1.35rem;
        font-weight: 750;
        line-height: 1.15;
        color: #102a43;
      }
      .whs-bulletin-metric-tile .sub {
        margin-top: 0.2rem;
        font-size: 0.72rem;
        color: #627d98;
        font-weight: 600;
      }
      .whs-bulletin-charts {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.7rem;
        margin: 0 0 0.85rem;
      }
      .whs-bulletin-charts--triple {
        grid-template-columns: 1fr 1fr 1fr;
      }
      .whs-bulletin-chart-card {
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 0.45rem;
        padding: 0.65rem 0.7rem 0.55rem;
      }
      .whs-bulletin-chart-card h3 {
        margin: 0 0 0.45rem;
        font-size: 0.82rem;
        color: #0b3a66;
        font-weight: 750;
      }
      .whs-bulletin-chart-wrap {
        position: relative;
        width: 100%;
        height: 210px;
      }
      .whs-bulletin-chart-wrap canvas {
        width: 100% !important;
        height: 100% !important;
      }
      .whs-bulletin-highlights {
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 0.45rem;
        padding: 0.7rem 0.85rem;
      }
      .whs-bulletin-highlights h3 {
        margin: 0 0 0.4rem;
        font-size: 0.86rem;
        color: #0b3a66;
        font-weight: 750;
      }
      .whs-bulletin-highlights ul {
        margin: 0;
        padding-left: 1.1rem;
      }
      .whs-bulletin-highlights li {
        margin: 0.25rem 0;
        font-size: 0.84rem;
        color: #243b53;
      }
      @media (max-width: 860px) {
        .whs-bulletin-metric-grid,
        .whs-bulletin-charts,
        .whs-bulletin-charts--triple {
          grid-template-columns: 1fr 1fr;
        }
      }
    `;
  }

  function buildSnapshotBulletinDocument(payload) {
    const culture = payload.cultureBreakdown || {};

    return (
      "<style>" + getSnapshotBulletinInfographicStyles() + "</style>"
      + '<article class="whs-bulletin-infographic" id="whs-staff-bulletin-infographic" data-bulletin-root="1">'
      + '<header class="whs-bulletin-infographic__banner">'
      + '<p class="whs-bulletin-infographic__kicker">WHS Staff Bulletin</p>'
      + '<h1 class="whs-bulletin-infographic__title">🏫 Weekly Culture &amp; Performance Snapshot</h1>'
      + '<p class="whs-bulletin-infographic__meta">'
      + escapeHtml(payload.scopeLabel || "Whole School")
      + " · Generated " + escapeHtml(payload.generatedAt || "")
      + "</p>"
      + "</header>"
      + '<div class="whs-bulletin-infographic__body">'
      + '<div class="whs-bulletin-metric-grid">'
      + '<div class="whs-bulletin-metric-tile whs-bulletin-metric-tile--positives">'
      + '<span class="label">Total Positive Points</span>'
      + '<div class="value">' + escapeHtml(String(payload.totalPositivePoints)) + "</div>"
      + '<div class="sub">Recognition 1pt · Celebration 5pts</div>'
      + "</div>"
      + '<div class="whs-bulletin-metric-tile whs-bulletin-metric-tile--incidents">'
      + '<span class="label">Total Incidents</span>'
      + '<div class="value">' + escapeHtml(String(payload.totalIncidents)) + "</div>"
      + '<div class="sub">Disruptive + Wandering + Unsafe</div>'
      + "</div>"
      + '<div class="whs-bulletin-metric-tile whs-bulletin-metric-tile--ratio">'
      + '<span class="label">Positive-to-Behavior Ratio</span>'
      + '<div class="value">' + escapeHtml(String(payload.ratioLabel)) + "</div>"
      + '<div class="sub">Points : incidents</div>'
      + "</div>"
      + '<div class="whs-bulletin-metric-tile whs-bulletin-metric-tile--attendance">'
      + '<span class="label">Average Attendance</span>'
      + '<div class="value">' + escapeHtml(String(payload.averageAttendanceLabel)) + "</div>"
      + '<div class="sub">Parsed attendance dataset</div>'
      + "</div>"
      + "</div>"
      + '<div class="whs-bulletin-charts whs-bulletin-charts--triple">'
      + '<div class="whs-bulletin-chart-card">'
      + "<h3>A · Incident &amp; Positive Breakdown</h3>"
      + '<div class="whs-bulletin-chart-wrap">'
      + '<canvas data-bulletin-chart="breakdown" width="300" height="210" aria-label="Incident and positive breakdown chart"></canvas>'
      + "</div>"
      + '<div class="sub" style="margin-top:0.35rem;font-size:0.7rem;color:#627d98;">'
      + "Positive Points " + escapeHtml(String(culture.positives || 0))
      + " · Wandering " + escapeHtml(String(culture.wandering || 0))
      + " · Disruptive " + escapeHtml(String(culture.disruptive || 0))
      + " · Unsafe " + escapeHtml(String(culture.unsafe || 0))
      + "</div>"
      + "</div>"
      + '<div class="whs-bulletin-chart-card">'
      + "<h3>B · Positive Points by Year Level</h3>"
      + '<div class="whs-bulletin-chart-wrap">'
      + '<canvas data-bulletin-chart="positives-by-year" width="300" height="210" aria-label="Positive points by year level chart"></canvas>'
      + "</div>"
      + "</div>"
      + '<div class="whs-bulletin-chart-card">'
      + "<h3>C · Attendance Rate by Year Level</h3>"
      + '<div class="whs-bulletin-chart-wrap">'
      + '<canvas data-bulletin-chart="attendance-by-year" width="300" height="210" aria-label="Attendance rate by year level chart"></canvas>'
      + "</div>"
      + "</div>"
      + "</div>"
      + '<div class="whs-bulletin-highlights">'
      + "<h3>Key Culture &amp; Attendance Highlights</h3>"
      + "<ul>"
      + (payload.highlights || []).map((line) => "<li>" + escapeHtml(line) + "</li>").join("")
      + "</ul>"
      + "</div>"
      + "</div>"
      + "</article>"
    );
  }

  function renderSnapshotBulletinCharts(rootEl, payload) {
    if (!rootEl || typeof Chart === "undefined") return [];
    const created = [];
    const totals = (payload && payload.snapshotTotals) || getSnapshotTotals([]);
    const datasets = (payload && payload.chartDatasets) || totals.chartDatasets || {};
    const culture = (payload && payload.cultureBreakdown) || totals.cultureBreakdown || {};
    const breakdownData = Array.isArray(datasets.breakdown)
      ? datasets.breakdown
      : [
        Number(culture.positives || 0),
        Number(culture.wandering || 0),
        Number(culture.disruptive || 0),
        Number(culture.unsafe || 0),
      ];

    const breakdownCanvas = rootEl.querySelector('[data-bulletin-chart="breakdown"]');
    if (breakdownCanvas) {
      created.push(createChart(breakdownCanvas, {
        type: "doughnut",
        data: {
          labels: ["Positive Points", "Wandering", "Disruptive", "Unsafe"],
          datasets: [{
            data: breakdownData.map((n) => Number(n || 0)),
            backgroundColor: ["#16a34a", "#7c3aed", "#ea580c", "#dc2626"],
            borderColor: "#ffffff",
            borderWidth: 2,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: {
              position: "bottom",
              labels: {
                boxWidth: 11,
                font: { size: 10 },
                generateLabels: (chart) => {
                  const data = chart.data;
                  if (!data.labels || !data.datasets || !data.datasets.length) return [];
                  const values = data.datasets[0].data || [];
                  return data.labels.map((label, i) => ({
                    text: label + ": " + Number(values[i] || 0),
                    fillStyle: data.datasets[0].backgroundColor[i],
                    strokeStyle: "#ffffff",
                    lineWidth: 1,
                    hidden: false,
                    index: i,
                  }));
                },
              },
            },
            tooltip: {
              callbacks: {
                label: (ctx) => " " + ctx.label + ": " + Number(ctx.raw || 0),
              },
            },
          },
        },
      }));
    }

    const positivesYearCanvas = rootEl.querySelector('[data-bulletin-chart="positives-by-year"]');
    if (positivesYearCanvas) {
      const rows = (payload && payload.positivePointsByYear) || totals.positivePointsByYear || [];
      const yearValues = Array.isArray(datasets.positivesByYear)
        ? datasets.positivesByYear
        : rows.map((row) => Number(row.points || 0));
      created.push(createChart(positivesYearCanvas, {
        type: "bar",
        data: {
          labels: rows.map((row) => row.label),
          datasets: [{
            label: "Positive Points",
            data: yearValues.map((n) => Number(n || 0)),
            backgroundColor: "rgba(22, 163, 74, 0.82)",
            borderColor: "#166534",
            borderWidth: 1,
            borderRadius: 4,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => " " + Number(ctx.raw || 0) + " positive points",
              },
            },
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { precision: 0 },
              grid: { color: "rgba(148, 163, 184, 0.35)" },
            },
            x: {
              grid: { display: false },
              ticks: { font: { size: 10, weight: "600" } },
            },
          },
        },
      }));
    }

    const attendanceYearCanvas = rootEl.querySelector('[data-bulletin-chart="attendance-by-year"]');
    if (attendanceYearCanvas) {
      const rows = (payload && payload.attendanceRateByYear) || totals.attendanceRateByYear || [];
      const rates = Array.isArray(datasets.attendanceByYear)
        ? datasets.attendanceByYear
        : rows.map((row) => (row.rate == null ? 0 : Number(row.rate)));
      const hasAttendance = rows.some((row) => row.rate != null);
      created.push(createChart(attendanceYearCanvas, {
        type: "line",
        data: {
          labels: rows.map((row) => row.label),
          datasets: [{
            label: "Avg Attendance %",
            data: rates.map((n) => Number(n || 0)),
            borderColor: "#0891b2",
            backgroundColor: "rgba(8, 145, 178, 0.18)",
            borderWidth: 2,
            pointBackgroundColor: "#0e7490",
            pointRadius: 4,
            fill: true,
            tension: 0.25,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  if (!hasAttendance) return " No attendance data";
                  return " " + Number(ctx.raw || 0).toFixed(1) + "%";
                },
              },
            },
          },
          scales: {
            y: {
              beginAtZero: true,
              max: 100,
              ticks: {
                callback: (value) => value + "%",
              },
              grid: { color: "rgba(148, 163, 184, 0.35)" },
            },
            x: {
              grid: { display: false },
              ticks: { font: { size: 10, weight: "600" } },
            },
          },
        },
      }));
    }

    snapshotBulletinChartInstances = snapshotBulletinChartInstances.concat(created);
    return created;
  }

  function waitForBulletinChartsReady() {
    return new Promise((resolve) => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          window.setTimeout(resolve, 380);
        });
      });
    });
  }

  function buildSnapshotBulletinWordDocument(payload) {
    const culture = payload.cultureBreakdown || {};
    const positivesYearHtml = ((payload.positivePointsByYear || []).map((row) => (
      "<li><strong>" + escapeHtml(row.label) + "</strong> — "
      + escapeHtml(String(row.points)) + " positive points</li>"
    )).join("")) || "<li>No year-level positive points available.</li>";
    const attendanceYearHtml = ((payload.attendanceRateByYear || []).map((row) => (
      "<li><strong>" + escapeHtml(row.label) + "</strong> — "
      + (row.rate == null ? "No attendance data" : escapeHtml(String(row.rate)) + "%")
      + "</li>"
    )).join("")) || "<li>No attendance data available.</li>";

    return `
      <article class="executive-briefing-sheet" style="-webkit-print-color-adjust:exact;print-color-adjust:exact;">
        <header class="briefing-header-banner" style="background:#0b3a66;color:#fff;padding:12px 16px;">
          <p class="briefing-kicker" style="margin:0;opacity:0.9;">WHS Staff Bulletin</p>
          <h1 class="briefing-title" style="margin:4px 0;color:#fff;">Weekly Culture &amp; Performance Snapshot</h1>
          <p class="briefing-meta" style="margin:0;opacity:0.92;">${escapeHtml(payload.scopeLabel)} · ${escapeHtml(payload.generatedAt || "")}</p>
        </header>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:0.55rem;margin:0.75rem 0;">
          <div style="border:1px solid #9fb3c8;padding:0.55rem;background:#ecfdf3;"><span>Total Positive Points</span><div style="font-size:1.3rem;font-weight:700;color:#166534;">${payload.totalPositivePoints}</div></div>
          <div style="border:1px solid #9fb3c8;padding:0.55rem;background:#ffedd5;"><span>Total Incidents</span><div style="font-size:1.3rem;font-weight:700;color:#9a3412;">${payload.totalIncidents}</div></div>
          <div style="border:1px solid #9fb3c8;padding:0.55rem;background:#e0e7ff;"><span>Positive-to-Behavior Ratio</span><div style="font-size:1.3rem;font-weight:700;color:#1e3a8a;">${escapeHtml(payload.ratioLabel)}</div></div>
          <div style="border:1px solid #9fb3c8;padding:0.55rem;background:#ecfeff;"><span>Average Attendance</span><div style="font-size:1.3rem;font-weight:700;color:#0e7490;">${escapeHtml(payload.averageAttendanceLabel)}</div></div>
        </div>
        <h2 style="font-size:1rem;color:#0b3a66;">Incident &amp; Positive Breakdown</h2>
        <ul>
          <li>Positive Points: ${culture.positives || 0}</li>
          <li>Wandering: ${culture.wandering || 0}</li>
          <li>Disruptive: ${culture.disruptive || 0}</li>
          <li>Unsafe: ${culture.unsafe || 0}</li>
        </ul>
        <h2 style="font-size:1rem;color:#0b3a66;">Positive Points by Year Level</h2>
        <ul>${positivesYearHtml}</ul>
        <h2 style="font-size:1rem;color:#0b3a66;">Attendance Rate by Year Level</h2>
        <ul>${attendanceYearHtml}</ul>
        <h2 style="font-size:1rem;color:#0b3a66;">Key Culture &amp; Attendance Highlights</h2>
        <ul>${(payload.highlights || []).map((line) => "<li>" + escapeHtml(line) + "</li>").join("")}</ul>
      </article>`;
  }

  function buildSnapshotBulletinCopy(payload, chartImages) {
    const images = chartImages || {};
    const plain = [
      "📸 WHS WEEKLY CULTURE & PERFORMANCE SNAPSHOT — STAFF BULLETIN",
      "Scope: " + payload.scopeLabel,
      "",
      "Total Positive Points: " + payload.totalPositivePoints,
      "Total Incidents: " + payload.totalIncidents,
      "Positive-to-Behavior Ratio: " + payload.ratioLabel,
      "Average Attendance: " + payload.averageAttendanceLabel,
      "",
      "Incident & Positive Breakdown:",
      "- Positive Points: " + ((payload.cultureBreakdown && payload.cultureBreakdown.positives) || 0),
      "- Wandering: " + ((payload.cultureBreakdown && payload.cultureBreakdown.wandering) || 0),
      "- Disruptive: " + ((payload.cultureBreakdown && payload.cultureBreakdown.disruptive) || 0),
      "- Unsafe: " + ((payload.cultureBreakdown && payload.cultureBreakdown.unsafe) || 0),
      "",
      "Positive Points by Year Level:",
    ];
    (payload.positivePointsByYear || []).forEach((row) => {
      plain.push("- " + row.label + ": " + row.points + " points");
    });
    plain.push("", "Attendance Rate by Year Level:");
    (payload.attendanceRateByYear || []).forEach((row) => {
      plain.push("- " + row.label + ": " + (row.rate == null ? "No data" : row.rate + "%"));
    });
    plain.push("", "Key Culture & Attendance Highlights:");
    (payload.highlights || []).forEach((line) => plain.push("- " + line));

    const chartHtml = ""
      + (images.breakdown
        ? '<div style="margin:0 0 12px 0;"><div style="font-weight:700;color:#1e3a8a;margin:0 0 6px 0;">Incident &amp; Positive Breakdown</div>'
          + '<img src="' + images.breakdown + '" alt="Incident and positive breakdown chart" style="max-width:100%;height:auto;border:1px solid #cbd5e1;border-radius:6px;" /></div>'
        : "")
      + (images.positivesByYear
        ? '<div style="margin:0 0 12px 0;"><div style="font-weight:700;color:#1e3a8a;margin:0 0 6px 0;">Positive Points by Year Level</div>'
          + '<img src="' + images.positivesByYear + '" alt="Positive points by year level chart" style="max-width:100%;height:auto;border:1px solid #cbd5e1;border-radius:6px;" /></div>'
        : "")
      + (images.attendanceByYear
        ? '<div style="margin:0 0 12px 0;"><div style="font-weight:700;color:#1e3a8a;margin:0 0 6px 0;">Attendance Rate by Year Level</div>'
          + '<img src="' + images.attendanceByYear + '" alt="Attendance rate by year level chart" style="max-width:100%;height:auto;border:1px solid #cbd5e1;border-radius:6px;" /></div>'
        : "");

    const bodyHtml = ""
      + '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px 0;">'
      + '<div style="flex:1;min-width:120px;background:#dcfce7;border:1px solid #16a34a;border-radius:6px;padding:10px;">'
      + '<div style="font-size:11px;color:#166534;font-weight:700;">Total Positive Points</div>'
      + '<div style="font-size:22px;font-weight:700;color:#166534;">' + payload.totalPositivePoints + "</div></div>"
      + '<div style="flex:1;min-width:120px;background:#ffedd5;border:1px solid #ea580c;border-radius:6px;padding:10px;">'
      + '<div style="font-size:11px;color:#9a3412;font-weight:700;">Total Incidents</div>'
      + '<div style="font-size:22px;font-weight:700;color:#9a3412;">' + payload.totalIncidents + "</div></div>"
      + '<div style="flex:1;min-width:120px;background:#e0e7ff;border:1px solid #1e3a8a;border-radius:6px;padding:10px;">'
      + '<div style="font-size:11px;color:#1e3a8a;font-weight:700;">Positive-to-Behavior Ratio</div>'
      + '<div style="font-size:22px;font-weight:700;color:#1e3a8a;">' + escapeHtml(payload.ratioLabel) + "</div></div>"
      + '<div style="flex:1;min-width:120px;background:#ecfeff;border:1px solid #0891b2;border-radius:6px;padding:10px;">'
      + '<div style="font-size:11px;color:#0e7490;font-weight:700;">Average Attendance</div>'
      + '<div style="font-size:22px;font-weight:700;color:#0e7490;">'
      + escapeHtml(payload.averageAttendanceLabel) + "</div></div>"
      + "</div>"
      + chartHtml
      + '<div style="font-weight:700;margin:0 0 6px 0;color:#1e3a8a;">Key Culture &amp; Attendance Highlights</div>'
      + '<ul style="margin:0;padding-left:18px;">'
      + (payload.highlights || []).map((line) => (
        '<li style="margin:4px 0;">' + escapeHtml(line) + "</li>"
      )).join("")
      + "</ul>";

    return {
      plainText: plain.join("\n"),
      htmlText: richEmailShell("Weekly Culture & Performance Snapshot", payload.scopeLabel, bodyHtml),
    };
  }

  function captureSnapshotBulletinChartImages(rootEl) {
    if (!rootEl) return {};
    const images = {};
    const map = {
      breakdown: "breakdown",
      "positives-by-year": "positivesByYear",
      "attendance-by-year": "attendanceByYear",
    };
    Object.keys(map).forEach((selector) => {
      const canvas = rootEl.querySelector('[data-bulletin-chart="' + selector + '"]');
      try {
        if (canvas && canvas.toDataURL) {
          images[map[selector]] = canvas.toDataURL("image/png");
        }
      } catch (err) {
        /* ignore tainted canvas */
      }
    });
    return images;
  }

  async function downloadSnapshotBulletinInfographicPng(payload) {
    const html = buildSnapshotBulletinDocument(payload);
    const tempContainer = mountIsolatedExportCaptureContainer(html, { widthPx: 950 });
    const bulletinRoot = tempContainer.querySelector("[data-bulletin-root]") || tempContainer;
    const captureCharts = renderSnapshotBulletinCharts(bulletinRoot, payload);
    await waitForBulletinChartsReady();

    const loaded = await loadHtml2CanvasLibrary();
    if (!loaded || typeof window.html2canvas !== "function") {
      captureCharts.forEach((chart) => {
        try { chart.destroy(); } catch (err) { /* ignore */ }
      });
      snapshotBulletinChartInstances = snapshotBulletinChartInstances.filter((c) => captureCharts.indexOf(c) === -1);
      removeExportCaptureContainer();
      window.alert("Image export requires html2canvas. Check your network connection and try again.");
      return false;
    }

    try {
      const canvas = await window.html2canvas(bulletinRoot, {
        scale: 3,
        useCORS: true,
        backgroundColor: "#f8fafc",
        windowWidth: 950,
        scrollX: 0,
        scrollY: 0,
        logging: false,
      });
      const dataUrl = canvas.toDataURL("image/png");
      triggerBrowserFileDownload("Weekly_Staff_Bulletin_Snapshot.png", dataUrl);
      showExportToast("Infographic image download started");
      return true;
    } catch (err) {
      console.warn("Staff bulletin PNG export failed:", err);
      window.alert("Unable to generate the staff bulletin infographic. Please try again.");
      return false;
    } finally {
      captureCharts.forEach((chart) => {
        try { chart.destroy(); } catch (e) { /* ignore */ }
      });
      snapshotBulletinChartInstances = snapshotBulletinChartInstances.filter((c) => captureCharts.indexOf(c) === -1);
      removeExportCaptureContainer();
    }
  }

  function openSnapshotBulletinExport() {
    const students = getActiveData();
    if (!students.length || !schema) {
      window.alert("Upload behaviour data before exporting the school snapshot.");
      return;
    }

    const payload = compileSnapshotBulletinPayload(students);
    const previewHtml = buildSnapshotBulletinDocument(payload);
    const wordHtml = buildSnapshotBulletinWordDocument(payload);

    openExportModal({
      title: "Staff Bulletin Snapshot",
      subtitle: "Infographic culture card with Positive Points, behaviour trends, and attendance charts.",
      actionsFirst: true,
      previewHtml,
      actions: [
        {
          label: "🖼️ Download Infographic Image (PNG)",
          onClick: async () => {
            await downloadSnapshotBulletinInfographicPng(payload);
          },
        },
        {
          label: "📄 Download Word Doc (.doc)",
          onClick: () => {
            downloadAsWordDoc("Weekly_Staff_Bulletin_Snapshot.doc", wordHtml);
          },
        },
        {
          label: "📋 Copy Email Text & Charts",
          secondary: true,
          onClick: async () => {
            const modalRoot = document.querySelector("#whs-export-modal-backdrop [data-bulletin-root]");
            const chartImages = captureSnapshotBulletinChartImages(modalRoot);
            const copyPayload = buildSnapshotBulletinCopy(payload, chartImages);
            await copyTextToClipboard(copyPayload.plainText, copyPayload.htmlText);
          },
        },
        {
          label: "Close",
          secondary: true,
          onClick: () => closeExportModal(),
        },
      ],
    });

    const modalRoot = document.querySelector("#whs-export-modal-backdrop [data-bulletin-root]");
    if (modalRoot) {
      renderSnapshotBulletinCharts(modalRoot, payload);
    }
  }


  function getStudentPositiveRecognitionCount(student) {
    const keys = getBehaviourFieldKeys();
    const entries = (student && student.behaviourEntries) || [];
    if (!keys.primaryCategoryKey) {
      return Number((student && student.positives) || 0);
    }
    let count = 0;
    entries.forEach((entry) => {
      const templateText = getChronicleTemplateText(entry, keys);
      if (isPositiveCelebrationCategory(templateText) || isPositiveRecognitionCategory(templateText)) {
        count += 1;
        return;
      }
      const raw = entry[keys.primaryCategoryKey] != null ? String(entry[keys.primaryCategoryKey]) : "";
      if (/positive|celebration|recognition/i.test(raw)) count += 1;
    });
    return count;
  }

  function compileWeeklyPositiveChampions(students) {
    const YEAR_LEVELS = [7, 8, 9, 10, 11, 12];
    const enriched = (students || []).map((student) => attachChronicleCompliance({ ...student }));
    return YEAR_LEVELS.map((yearNumber) => {
      const yearStudents = enriched
        .map((student) => {
          const year = normalizeBriefingYearLevel(student.yearLevel || student.year);
          if (year !== yearNumber) return null;
          return {
            name: student.name,
            yearLevel: yearNumber,
            positives: getStudentPositiveRecognitionCount(student),
          };
        })
        .filter(Boolean)
        .sort((a, b) => (
          b.positives - a.positives
          || a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
        ));

      const champion = yearStudents.find((row) => row.positives > 0) || null;
      return {
        yearLevel: yearNumber,
        champion,
      };
    });
  }

  function buildPositiveChampionsPreview(champions) {
    const rows = champions.map((row) => {
      if (!row.champion) {
        return "<div class=\"champion-row\"><span>Year " + row.yearLevel + "</span><strong>No positives logged</strong></div>";
      }
      return (
        "<div class=\"champion-row\">"
        + "<span><strong>Year " + row.yearLevel + ":</strong> " + escapeHtml(row.champion.name) + "</span>"
        + "<strong>" + row.champion.positives + " Positives</strong>"
        + "</div>"
      );
    }).join("");
    return (
      "<div class=\"champions-bulletin-card\">"
      + "<p style=\"margin:0 0 0.65rem;font-weight:700;color:#067647;\">🏆 THIS WEEK'S POSITIVE RECOGNITION CHAMPIONS</p>"
      + rows
      + "</div>"
    );
  }

  function buildPositiveChampionsCopy(champions) {
    const parts = ["🎉 THIS WEEK'S POSITIVE RECOGNITION CHAMPIONS:"];
    let bodyHtml = '<div style="margin:0 0 8px 0;font-weight:700;color:#166534;font-size:15px;">🎉 THIS WEEK\'S POSITIVE RECOGNITION CHAMPIONS</div>';

    champions.forEach((row) => {
      if (!row.champion) {
        parts.push("Year " + row.yearLevel + ": No positives logged");
        bodyHtml += '<div style="margin:0 0 8px 0;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;">'
          + richYearPill("Year " + row.yearLevel)
          + ' <span style="margin-left:8px;color:#64748b;">No positives logged</span></div>';
        return;
      }
      parts.push(
        "Year " + row.yearLevel + ": " + row.champion.name + " (" + row.champion.positives + " Positives)"
      );
      bodyHtml += '<div style="margin:0 0 8px 0;padding:8px 10px;border:1px solid #16a34a;border-radius:8px;background:#ecfdf3;">'
        + richYearPill("Year " + row.yearLevel)
        + ' <strong style="margin-left:8px;font-family:Segoe UI,Arial,sans-serif;">'
        + escapeHtml(row.champion.name) + "</strong> "
        + richMetricBadge(row.champion.positives + " Positives")
        + "</div>";
    });

    return {
      plainText: parts.join("\n"),
      htmlText: richEmailShell("Weekly Positive Champions", "Staff Bulletin Announcement", bodyHtml),
    };
  }

  function openPositiveChampionsExport() {
    const students = getActiveData();
    if (!students.length || !schema) {
      window.alert("Upload behaviour data before exporting weekly positive champions.");
      return;
    }
    const champions = compileWeeklyPositiveChampions(students);
    const previewHtml = buildPositiveChampionsPreview(champions);
    const copyPayload = buildPositiveChampionsCopy(champions);
    const championsHtml = `
      <article class="executive-briefing-sheet">
        <header class="briefing-header-banner">
          <p class="briefing-kicker">WHS Positive Behaviour</p>
          <h1 class="briefing-title">Weekly Positive Champions</h1>
        </header>
        ${previewHtml}
      </article>`;
    openExportModal({
      title: "Weekly Positive Champions",
      subtitle: "Celebratory year-level #1 recognition champions for the staff bulletin.",
      previewHtml,
      actions: buildStandardExportActions(
        championsHtml,
        "Weekly_Positive_Champions",
        copyPayload
      ),
    });
  }

  function ensureDashboardExportButtons() {
    ensureExportUiStyles();

    const macroView = document.getElementById("macro-dashboard-view");
    if (macroView && !document.getElementById("btn-export-snapshot-bulletin")) {
      const title = document.getElementById("macro-dashboard-title");
      const desc = macroView.querySelector(".macro-dashboard-desc");
      const headerRow = document.createElement("div");
      headerRow.className = "macro-dashboard-title-row";
      const copyWrap = document.createElement("div");
      if (title && title.parentNode === macroView) {
        macroView.insertBefore(headerRow, title);
        copyWrap.appendChild(title);
        if (desc) copyWrap.appendChild(desc);
        headerRow.appendChild(copyWrap);
      } else {
        macroView.insertBefore(headerRow, macroView.firstChild);
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "btn-export-snapshot-bulletin";
      btn.className = "whs-export-inline-btn";
      btn.textContent = "📸 Export Snapshot for Staff Bulletin";
      btn.addEventListener("click", openSnapshotBulletinExport);
      headerRow.appendChild(btn);
    }

    const positiveView = document.getElementById("group-summary-positive");
    if (positiveView && !document.getElementById("btn-export-positive-champions")) {
      const title = document.getElementById("group-summary-positive-title");
      const headerRow = document.createElement("div");
      headerRow.className = "positive-export-header-row";
      if (title && title.parentNode === positiveView) {
        positiveView.insertBefore(headerRow, title);
        headerRow.appendChild(title);
      } else {
        positiveView.insertBefore(headerRow, positiveView.firstChild);
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "btn-export-positive-champions";
      btn.className = "whs-export-inline-btn";
      btn.textContent = "🏆 Export Weekly Positive Champions";
      btn.addEventListener("click", openPositiveChampionsExport);
      headerRow.appendChild(btn);
    }
  }

  function wireExecutiveBriefingExport() {
    if (executiveBriefingExportBtn) {
      executiveBriefingExportBtn.addEventListener("click", exportWeeklyExecutiveBriefing);
    }
    ensureDashboardExportButtons();
  }

  function renderActionCentreView(students) {
    if (!actionCentreHost || currentView !== "action-centre") return;

    if (!students || !students.length || !schema) {
      actionCentreHost.innerHTML = "<p class=\"ews-matrix-placeholder\">No student data in scope. Upload a behaviour CSV to populate the action centre status matrix.</p>";
      return;
    }

    const rows = compileActionCentreStudentRows(students);
    if (!rows.length) {
      actionCentreHost.innerHTML = "<p class=\"ews-matrix-placeholder\">No high-priority student profiles in the current scope. Adjust filters or upload broader behaviour data.</p>";
      return;
    }

    const bodyHtml = rows.map((row) => `
      <tr>
        <th scope="row" class="col-name">
          <button type="button" class="tier-name-btn leadership-student-link" data-student-name="${escapeHtml(row.studentName)}">${escapeHtml(row.studentName)}</button>
        </th>
        <td class="action-centre-metric-cell" title="Disruptive + Unsafe incident counts (Behavioural Analysis formula)">
          <span class="action-centre-metric-primary">${row.behaviorCounts.total}</span>
          <span class="action-centre-metric-detail">Disruptive: ${row.behaviorCounts.disruptive} · Unsafe: ${row.behaviorCounts.unsafe}</span>
        </td>
        <td class="action-centre-metric-cell" title="Wandering sub-metric counts">
          <span class="action-centre-metric-primary">${row.wanderingCounts.total}</span>
          <span class="action-centre-metric-detail">Prev Class: ${row.wanderingCounts.prevClass} · No Perm: ${row.wanderingCounts.noPerm}</span>
        </td>
        <td class="action-centre-metric-cell" title="External suspension days (Days Suspended) and incident count">
          <span class="action-centre-metric-primary">${row.externalSuspensionDays} days</span>
          <span class="action-centre-metric-detail">${row.suspensionCount} incident${row.suspensionCount === 1 ? "" : "s"}</span>
        </td>
        <td class="action-centre-numeric-cell ews-cell-numeric" title="NCCD / Educational / Classroom adjustments">${row.adjustmentCount}</td>
        <td class="action-centre-badge-cell">${row.iepStatusHtml}</td>
        <td class="action-centre-badge-cell">${row.bspStatusHtml}</td>
        <td class="action-centre-badge-cell">${row.safetyStatusHtml}</td>
        <td class="action-centre-numeric-cell ews-cell-numeric">${row.ssgCount}</td>
        <td class="action-centre-numeric-cell ews-cell-numeric">${row.parentCommsCount}</td>
      </tr>
    `).join("");

    actionCentreHost.innerHTML = `
      <style id="action-centre-fullwidth-layout">
        #action-centre-host,
        #action-centre-host .action-centre-table-wrap,
        #action-centre-view .action-centre-workspace {
          width: 100%;
          max-width: none;
        }
        #action-centre-host .action-centre-matrix {
          width: 100%;
          table-layout: fixed;
          min-width: 0;
        }
        #action-centre-host .action-centre-matrix th,
        #action-centre-host .action-centre-matrix td {
          white-space: normal;
          vertical-align: middle;
          padding: 0.55rem 0.4rem;
          font-size: 0.82rem;
          line-height: 1.3;
          word-break: break-word;
          overflow-wrap: anywhere;
        }
        #action-centre-host .action-centre-matrix thead th {
          font-size: 0.72rem;
          letter-spacing: 0.01em;
          text-transform: none;
        }
        #action-centre-host .action-centre-matrix .col-name {
          width: 12%;
          min-width: 7rem;
        }
        #action-centre-host .action-centre-metric-primary {
          font-size: 0.95rem;
        }
        #action-centre-host .action-centre-metric-detail {
          max-width: none;
          font-size: 0.7rem;
          white-space: normal;
        }
        #action-centre-host .action-centre-badge-cell .leadership-doc-badge {
          display: inline-block;
          max-width: 100%;
          white-space: normal;
          font-size: 0.68rem;
          line-height: 1.25;
          padding: 0.2rem 0.35rem;
        }
        #action-centre-host .action-centre-numeric-cell {
          text-align: center;
          font-size: 0.95rem;
        }
      </style>
      <table class="ews-matrix-table action-centre-table action-centre-matrix" aria-label="Leadership action centre status matrix">
        <caption>${rows.length} high-priority student profile${rows.length === 1 ? "" : "s"} — objective status matrix sorted by combined incident frequency</caption>
        <thead>
          <tr>
            <th scope="col">Student Name</th>
            <th scope="col">Behavior Counts</th>
            <th scope="col">Wandering Counts</th>
            <th scope="col">Suspensions</th>
            <th scope="col">Adjustments Logged</th>
            <th scope="col">IEP Status</th>
            <th scope="col">BSP Status</th>
            <th scope="col">Safety Plan Status</th>
            <th scope="col">SSG Meetings Logged</th>
            <th scope="col">Parent Comm. Logs</th>
          </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
      </table>`;

    attachTierNameListeners(actionCentreHost);
  }

  function setSchoolMacroPanelsVisible(visible) {
    if (macroYearInsightsSection) macroYearInsightsSection.classList.toggle("hidden", !visible);
  }

  function renderSchoolMacroAnalytics(students) {
    const isSchoolScope = schoolState.currentScope.level === "school"
      && layoutPhase === "dashboard"
      && currentView === "dashboard";

    if (!isSchoolScope) {
      destroySchoolMacroAnalytics();
      setSchoolMacroPanelsVisible(false);
      return;
    }

    setSchoolMacroPanelsVisible(true);
    destroySchoolMacroAnalytics();

    if (!students.length || !schema) {
      renderMacroYearLevelBarChart(chartWanderingByYearCanvas, ["—"], [0], "wandering");
      renderMacroYearLevelBarChart(chartDisruptiveByYearCanvas, ["—"], [0], "disruptive");
      renderMacroYearLevelBarChart(chartPositiveByYearCanvas, ["—"], [0], "positive");
      syncAttendanceTimelineNotices();
      return;
    }

    const yearBreakdown = aggregateBehaviorCountsByYearLevel(students);
    const labels = yearBreakdown.labels.length ? yearBreakdown.labels : ["No year data"];
    renderMacroYearLevelBarChart(
      chartWanderingByYearCanvas,
      labels,
      yearBreakdown.labels.length ? yearBreakdown.wandering : [0],
      "wandering"
    );
    renderMacroYearLevelBarChart(
      chartDisruptiveByYearCanvas,
      labels,
      yearBreakdown.labels.length ? yearBreakdown.disruptive : [0],
      "disruptive"
    );
    renderMacroYearLevelBarChart(
      chartPositiveByYearCanvas,
      labels,
      yearBreakdown.labels.length ? yearBreakdown.positive : [0],
      "positive"
    );

    syncAttendanceTimelineNotices();
  }

  function renderForensicDashboard(students) {
    renderMacroAttendanceDowChart(students);
    renderMacroWanderingTimelineChart(students);
    renderAttendanceEWS(students);
    renderBehaviourEWS(students);
    syncAttendanceTimelineNotices();
  }

  function normalizeHomeroomTextField(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function normalizeHomeroomClassGroup(value) {
    return normalizeHomeroomTextField(value);
  }

  function isExcludedHomeroomClass(classGroup) {
    const code = normalizeHomeroomClassGroup(classGroup).toLowerCase();
    if (!code) return true;
    if (code === "unassigned") return true;
    if (/^z{3,}$/.test(code)) return true;
    return false;
  }

  function filterMasterDirectoryForScope() {
    const scope = schoolState.currentScope;
    const filtered = new Map();
    masterStudentDirectory.forEach((record, studentKey) => {
      if (isExcludedHomeroomClass(record.classGroup)) return;
      if (scope.level === "year" && scope.year) {
        if (String(record.yearLevel || "") !== String(scope.year)) return;
      }
      if (scope.level === "class" && scope.class) {
        if (normalizeHomeroomClassGroup(record.classGroup).toLowerCase()
          !== normalizeHomeroomClassGroup(scope.class).toLowerCase()) return;
      }
      filtered.set(studentKey, record);
    });
    return filtered;
  }

  function filterBehaviourEntriesForTimeFrame(entries) {
    const { term, week } = getActiveTimeFrameSelection();
    if (!term && !week) return entries || [];
    return (entries || []).filter((entry) => entryMatchesTimeFrame(entry, "behaviour", term, week));
  }

  function createHomeroomClassBucket() {
    return {
      studentSet: new Set(),
      positivePoints: 0,
      disruptions: 0,
      unsafe: 0,
      wandering: 0,
      attendanceSum: 0,
      attendanceCount: 0,
    };
  }

  function aggregateHomeroomLeaderboard() {
    const scopedDirectory = filterMasterDirectoryForScope();
    const classDict = {};

    scopedDirectory.forEach((record, studentKey) => {
      const className = normalizeHomeroomClassGroup(record.classGroup);
      if (isExcludedHomeroomClass(className)) return;
      if (!classDict[className]) {
        classDict[className] = createHomeroomClassBucket();
      }
      const bucket = classDict[className];
      bucket.studentSet.add(studentKey);

      const behaviourEntries = filterBehaviourEntriesForTimeFrame(record.behaviourEntries);
      if (behaviourEntries.length) {
        const metrics = countGranularBehaviourMetrics({ behaviourEntries });
        bucket.positivePoints += Number(metrics.positivePoints || 0);
        bucket.disruptions += Number(metrics.disruptionCount || 0);
        bucket.unsafe += Number(metrics.unsafeCount || 0);
        bucket.wandering += Number(metrics.wanderingCount || 0);
      }

      let attendanceRate = record.attendanceRate;
      if ((attendanceRate == null || isNaN(attendanceRate)) && record.attendanceEntries && record.attendanceEntries.length) {
        attendanceRate = getStudentAttendanceRate({
          attendanceEntries: record.attendanceEntries,
        });
      }
      if (attendanceRate != null && !isNaN(attendanceRate)) {
        bucket.attendanceSum += attendanceRate;
        bucket.attendanceCount += 1;
      }
    });

    return Object.entries(classDict)
      .filter(([className]) => !isExcludedHomeroomClass(className))
      .map(([name, bucket]) => {
        const disruptions = Number(bucket.disruptions || 0);
        const unsafe = Number(bucket.unsafe || 0);
        const wandering = Number(bucket.wandering || 0);
        const positivePoints = Number(bucket.positivePoints || 0);
        const negativeTotal = disruptions + unsafe + wandering;
        const totalBehaviorActivity = positivePoints + negativeTotal;
        return {
          name,
          totalStudents: bucket.studentSet.size,
          positivePoints,
          disruptions,
          unsafe,
          wandering,
          negativeTotal,
          totalBehaviorActivity,
          avgAttendance: bucket.attendanceCount > 0
            ? Math.round((bucket.attendanceSum / bucket.attendanceCount) * 10) / 10
            : null,
        };
      })
      .sort((a, b) => (
        b.totalBehaviorActivity - a.totalBehaviorActivity
        || b.negativeTotal - a.negativeTotal
        || a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
      ));
  }

  function destroyHomeroomCharts() {
    destroyAll(homeroomChartInstances);
    homeroomChartInstances = [];
  }

  const SUSPENSION_REGISTRY_LIMIT = 40;
  const SUSPENSION_YEAR_LEVELS = [7, 8, 9, 10, 11, 12];

  function setInterventionBadge(el, text, variant) {
    if (!el) return;
    el.textContent = text;
    el.classList.remove(
      "status-active",
      "status-missing",
      "status-alert",
      "is-active",
      "is-neutral",
      "is-warning",
      "hidden"
    );
    if (variant) el.classList.add(variant);
  }

  function updateSsgStatusBadge(student) {
    const viewStudent = buildStudentViewRecord(student);

    const ssgBadge = document.getElementById("stud-ssg-status");
    if (ssgBadge) {
      ssgBadge.innerText = `${viewStudent.ssgCount || 0} Meetings`;
      if ((viewStudent.ssgCount || 0) > 0) {
        ssgBadge.className = "status-badge status-active";
      } else if ((viewStudent.disruptions || 0) + (viewStudent.unsafe || 0) > 5) {
        ssgBadge.className = "status-badge status-alert";
      } else {
        ssgBadge.className = "status-badge";
      }
    }
  }

  function studentNeedsComplianceAuditAlert(student) {
    const viewStudent = buildStudentViewRecord(student);
    const negativeTotal = Number(viewStudent.disruptions || 0)
      + Number(viewStudent.unsafe || 0)
      + Number(viewStudent.wandering || 0);
    return negativeTotal > 5 && (Number(viewStudent.parentCommsCount || 0) === 0 || !viewStudent.hasBSP);
  }

  function renderStudentInterventionMatrix(student) {
    const viewStudent = buildStudentViewRecord(student);
    const auditAlert = studentNeedsComplianceAuditAlert(viewStudent);

    setInterventionBadge(
      studIepStatusEl,
      viewStudent.hasIEP ? "✓ Active IEP On File" : "⚠️ Missing IEP",
      viewStudent.hasIEP ? "status-active" : "status-missing"
    );

    updateSsgStatusBadge(viewStudent);

    setInterventionBadge(
      studBspStatusEl,
      viewStudent.hasBSP ? "✓ Active BSP On File" : "⚠️ Missing BSP",
      viewStudent.hasBSP ? "status-active" : (auditAlert && !viewStudent.hasBSP ? "status-alert" : "status-missing")
    );

    setInterventionBadge(
      studSafetyStatusEl,
      viewStudent.hasSafetyPlan ? "✓ Active Safety Plan On File" : "⚠️ Missing Safety Plan",
      viewStudent.hasSafetyPlan ? "status-active" : "status-missing"
    );

    setInterventionBadge(
      studTimetableStatusEl,
      viewStudent.isModifiedTimetable ? "Modified" : "Standard",
      viewStudent.isModifiedTimetable ? "status-active" : "status-missing"
    );

    const commsCount = Number(viewStudent.parentCommsCount || 0);
    setInterventionBadge(
      studCommsCountEl,
      commsCount + " Contacts",
      commsCount > 0 ? "status-active" : (auditAlert && commsCount === 0 ? "status-alert" : "status-missing")
    );
  }

  function getSuspensionRegistryStudents(students) {
    return (students || [])
      .filter((student) => Number(student.suspensionCount || 0) > 0)
      .sort((a, b) => (
        Number(b.suspensionDays || 0) - Number(a.suspensionDays || 0)
        || Number(b.suspensionCount || 0) - Number(a.suspensionCount || 0)
        || (
          b.lastSuspensionDate && a.lastSuspensionDate
            ? b.lastSuspensionDate - a.lastSuspensionDate
            : b.lastSuspensionDate
              ? 1
              : a.lastSuspensionDate
                ? -1
                : 0
        )
        || String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base" })
      ))
      .slice(0, SUSPENSION_REGISTRY_LIMIT);
  }

  function formatSuspensionDaysCell(student) {
    const summary = formatSuspensionSummary(
      getStudentSuspensionColumnCount(student),
      getStudentSuspensionDays(student)
    );
    return summary.dayLabel;
  }

  function formatLastSuspensionDateCell(student) {
    const lastDate = student && student.lastSuspensionDate;
    if (!lastDate || (lastDate instanceof Date && isNaN(lastDate.getTime()))) return "—";
    return lastDate.toLocaleDateString("en-AU");
  }

  function buildSuspensionDaysByYearChart(students) {
    const daysByYear = {};
    SUSPENSION_YEAR_LEVELS.forEach((year) => {
      daysByYear[String(year)] = 0;
    });

    (students || []).forEach((student) => {
      if (Number(student.suspensionCount || 0) <= 0) return;
      const rawYear = String(student.yearLevel || student.year || "").trim();
      const numericYear = parseInt(rawYear.replace(/[^\d]/g, ""), 10);
      const yearKey = !isNaN(numericYear) ? String(numericYear) : rawYear || "Unknown";
      if (!daysByYear[yearKey] && yearKey !== "Unknown") daysByYear[yearKey] = 0;
      daysByYear[yearKey] = (daysByYear[yearKey] || 0) + Number(student.suspensionDays || 0);
    });

    const yearLabels = SUSPENSION_YEAR_LEVELS.map(String);
    if (daysByYear.Unknown) {
      yearLabels.push("Unknown");
    } else {
      Object.keys(daysByYear).forEach((yearKey) => {
        if (!yearLabels.includes(yearKey)) yearLabels.push(yearKey);
      });
    }

    return {
      labels: yearLabels,
      values: yearLabels.map((label) => daysByYear[label] || 0),
    };
  }

  function destroySuspensionsCharts() {
    destroyAll(suspensionsChartInstances);
    suspensionsChartInstances = [];
  }

  function renderSuspensionsHub() {
    destroySuspensionsCharts();

    const emptyMessage = !schema
      ? "Upload behaviour data to populate external suspension analytics."
      : !getActiveData().length
        ? "No students in the active scope."
        : "";

    const students = emptyMessage ? [] : getActiveData().map((student) => buildStudentViewRecord(student));
    const registryStudents = emptyMessage ? [] : getSuspensionRegistryStudents(students);

    if (suspensionsMatrixTableBody) {
      if (emptyMessage) {
        suspensionsMatrixTableBody.innerHTML =
          '<tr><td colspan="6" class="suspensions-matrix-empty">' + escapeHtml(emptyMessage) + "</td></tr>";
      } else if (!registryStudents.length) {
        suspensionsMatrixTableBody.innerHTML =
          "<tr><td colspan=\"6\" class=\"suspensions-matrix-empty\">No external suspension entries found in the active scope.</td></tr>";
      } else {
        // Column order: Student Name | Year Level | Homeroom | Suspension Incidents | Total Days Excluded | Last Suspension Date
        suspensionsMatrixTableBody.innerHTML = registryStudents.map((student) => {
          const summary = formatSuspensionSummary(
            getStudentSuspensionColumnCount(student),
            getStudentSuspensionDays(student)
          );
          return (
            "<tr>"
            + "<td>" + escapeHtml(String(student.name || "—")) + "</td>"
            + "<td>" + escapeHtml(String(student.yearLevel || student.year || "—")) + "</td>"
            + "<td>" + escapeHtml(String(student.classGroup || student.class || "—")) + "</td>"
            + "<td>" + escapeHtml(summary.incidentLabel) + "</td>"
            + "<td><strong>" + escapeHtml(summary.dayLabel) + "</strong></td>"
            + "<td>" + escapeHtml(formatLastSuspensionDateCell(student)) + "</td>"
            + "</tr>"
          );
        }).join("");
      }
    }

    if (emptyMessage || !registryStudents.length || typeof Chart === "undefined") return;

    const yearChart = buildSuspensionDaysByYearChart(students);

    if (chartSuspensionsByYearCanvas) {
      const byYearChart = createChart(chartSuspensionsByYearCanvas, {
        type: "bar",
        data: {
          labels: yearChart.labels,
          datasets: [{
            label: "Days Excluded",
            data: yearChart.values,
            backgroundColor: "rgba(198, 40, 40, 0.82)",
            borderColor: "#c62828",
            borderWidth: 1,
            borderRadius: 4,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { precision: 0 } },
          },
        },
      });
      suspensionsChartInstances.push(byYearChart);
    }

    const trendByPeriod = {};
    const fieldKeys = getBehaviourFieldKeys();
    students.forEach((student) => {
      (student.behaviourEntries || []).filter((entry) => isExternalSuspensionEntry(entry, fieldKeys)).forEach((entry) => {
        const period = schema && schema.dateKey ? getPeriodFromEntry(entry, schema.dateKey) : null;
        if (!period) return;
        trendByPeriod[period] = (trendByPeriod[period] || 0) + 1;
      });
    });
    const trendLabels = Object.keys(trendByPeriod).sort();
    const trendValues = trendLabels.map((label) => trendByPeriod[label]);

    if (chartSuspensionsTrendCanvas && trendLabels.length) {
      const trendChart = createChart(chartSuspensionsTrendCanvas, {
        type: "line",
        data: {
          labels: trendLabels,
          datasets: [{
            label: "Suspension Incidents",
            data: trendValues,
            borderColor: "#c62828",
            backgroundColor: "rgba(198, 40, 40, 0.12)",
            fill: true,
            tension: 0.25,
            pointRadius: 3,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { precision: 0 } },
          },
        },
      });
      suspensionsChartInstances.push(trendChart);
    }
  }

  function renderHomeroomComparison() {
    destroyHomeroomCharts();

    const yearLevelActive = isYearLevelScopeActive();
    const scopedDirectory = filterMasterDirectoryForScope();
    const emptyMessage = !yearLevelActive
      ? "Select a Year Level from the scope navigation to unlock the Homeroom Leaderboard."
      : !masterStudentDirectory.size
        ? "Upload the attendance CSV first to build the master student directory (one row per student)."
        : !scopedDirectory.size
          ? "No students in the master directory for this year level."
          : !schema
            ? "Upload behaviour data to populate homeroom behaviour metrics."
            : "";

    const rows = !emptyMessage ? aggregateHomeroomLeaderboard() : [];

    if (homeroomMatrixTableBody) {
      if (emptyMessage) {
        homeroomMatrixTableBody.innerHTML =
          '<tr><td colspan="7" class="homeroom-matrix-empty">' + escapeHtml(emptyMessage) + "</td></tr>";
      } else if (!rows.length) {
        homeroomMatrixTableBody.innerHTML =
          '<tr><td colspan="7" class="homeroom-matrix-empty">No homeroom / class groups found for this year level.</td></tr>';
      } else {
        homeroomMatrixTableBody.innerHTML = rows.map((row) => (
          "<tr>"
          + '<td class="col-name">' + escapeHtml(row.name) + "</td>"
          + "<td>" + escapeHtml(String(row.totalStudents)) + "</td>"
          + "<td>" + escapeHtml(String(row.positivePoints)) + "</td>"
          + "<td>" + escapeHtml(String(row.disruptions)) + "</td>"
          + "<td>" + escapeHtml(String(row.unsafe)) + "</td>"
          + "<td>" + escapeHtml(String(row.wandering)) + "</td>"
          + "<td>" + escapeHtml(row.avgAttendance != null ? row.avgAttendance + "%" : "—") + "</td>"
          + "</tr>"
        )).join("");
      }
    }

    if (emptyMessage || !rows.length || typeof Chart === "undefined") return;

    const labels = rows.map((r) => r.name);
    const positiveData = rows.map((r) => Number(r.positivePoints || 0));
    const negativeData = rows.map((r) => Number(r.negativeTotal || 0));

    const wanderingRows = [...rows].sort((a, b) => (
      b.wandering - a.wandering
      || b.totalBehaviorActivity - a.totalBehaviorActivity
      || a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    ));
    const wanderingLabels = wanderingRows.map((r) => r.name);
    const wanderingData = wanderingRows.map((r) => Number(r.wandering || 0));

    if (chartHomeroomBalanceCanvas) {
      const balanceChart = createChart(chartHomeroomBalanceCanvas, {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "Positive Points",
              data: positiveData,
              backgroundColor: "rgba(46, 196, 182, 0.88)",
              borderColor: "#2ec4b6",
              borderWidth: 1,
              borderRadius: 4,
            },
            {
              label: "Negative Logs",
              data: negativeData,
              backgroundColor: "rgba(239, 108, 0, 0.82)",
              borderColor: "#e65100",
              borderWidth: 1,
              borderRadius: 4,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { bottom: 12 } },
          plugins: {
            legend: { position: "bottom" },
            tooltip: {
              callbacks: {
                label: (ctx) => ctx.dataset.label + ": " + Number(ctx.raw || 0),
              },
            },
          },
          scales: {
            x: {
              ticks: {
                maxRotation: 0,
                minRotation: 0,
                autoSkip: false,
                font: { size: 11, family: "'DM Sans', sans-serif" },
              },
            },
            y: { beginAtZero: true, ticks: { precision: 0 } },
          },
        },
      });
      homeroomChartInstances.push(balanceChart);
    }

    if (chartHomeroomWanderingCanvas) {
      const wanderingChart = createChart(chartHomeroomWanderingCanvas, {
        type: "bar",
        data: {
          labels: wanderingLabels,
          datasets: [{
            label: "Wandering Logs",
            data: wanderingData,
            backgroundColor: "rgba(106, 27, 154, 0.85)",
            borderColor: "#6a1b9a",
            borderWidth: 1,
            borderRadius: 4,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          indexAxis: "y",
          layout: { padding: { left: 4, right: 12 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => "Wandering: " + Number(ctx.raw || 0),
              },
            },
          },
          scales: {
            x: { beginAtZero: true, ticks: { precision: 0 } },
            y: {
              ticks: {
                autoSkip: false,
                font: { size: 11, family: "'DM Sans', sans-serif" },
              },
            },
          },
        },
      });
      homeroomChartInstances.push(wanderingChart);
    }
  }

  function destroyForensicCharts() {
    destroySchoolMacroAnalytics();
    if (macroAttendanceChartInstance) {
      macroAttendanceChartInstance.destroy();
      macroAttendanceChartInstance = null;
    }
    if (macroWanderingChartInstance) {
      macroWanderingChartInstance.destroy();
      macroWanderingChartInstance = null;
    }
    destroyAll(forensicChartInstances);
    forensicChartInstances = [];
  }

  function registerForensicChart(chart) {
    if (chart) forensicChartInstances.push(chart);
    return chart;
  }

  function defaultChartOptions() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } },
    };
  }

  function renderMacroAttendanceDowChart(students) {
    if (!macroAttendanceCanvas || typeof Chart === "undefined") return;
    const absenceCounts = aggregateAbsencesByWeekday(students);
    const wanderingCounts = aggregateWanderingByWeekday(students);
    if (macroAttendanceChartInstance) macroAttendanceChartInstance.destroy();
    macroAttendanceChartInstance = createChart(macroAttendanceCanvas, {
      type: "bar",
      data: {
        labels: WEEKDAY_LABELS,
        datasets: [
          {
            label: "Unexcused absences",
            data: absenceCounts,
            backgroundColor: "rgba(198, 40, 40, 0.75)",
            borderRadius: 4,
          },
          {
            label: "Wandering incidents",
            data: wanderingCounts,
            backgroundColor: "rgba(106, 27, 154, 0.75)",
            borderRadius: 4,
          },
        ],
      },
      options: {
        ...defaultChartOptions(),
        scales: {
          x: { stacked: false },
          y: { beginAtZero: true, ticks: { precision: 0 } },
        },
      },
    });
  }

  function renderMacroWanderingTimelineChart(students) {
    if (!macroWanderingCanvas || typeof Chart === "undefined") return;
    const periodCounts = aggregateWanderingBySchoolPeriod(students);
    const labels = HEATMAP_PERIODS.map((p) => p.label);
    if (macroWanderingChartInstance) macroWanderingChartInstance.destroy();
    macroWanderingChartInstance = createChart(macroWanderingCanvas, {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: "Wandering incidents",
          data: periodCounts,
          borderColor: "#6a1b9a",
          backgroundColor: "rgba(106, 27, 154, 0.15)",
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointHoverRadius: 6,
        }],
      },
      options: {
        ...defaultChartOptions(),
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              afterLabel(ctx) {
                const max = Math.max(...periodCounts);
                if (periodCounts[ctx.dataIndex] === max && max > 0) return "Peak session";
                return "";
              },
            },
          },
        },
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0 } },
        },
      },
    });
  }

  function ensurePbisGaugeTrack(positive, negative) {
    if (!pbisRatioGaugeEl) return;
    let track = pbisRatioGaugeEl.querySelector(".ratio-gauge__track");
    if (!track) {
      track = document.createElement("div");
      track.className = "ratio-gauge__track";
      track.setAttribute("role", "img");
      track.setAttribute("aria-label", "Positive versus negative behaviour balance");
      pbisRatioGaugeEl.appendChild(track);
    }
    const total = positive + negative;
    const posPct = total > 0 ? (positive / total) * 100 : 50;
    const negPct = total > 0 ? 100 - posPct : 50;
    track.innerHTML =
      '<span class="ratio-gauge__segment ratio-gauge__segment--positive" style="width:' + posPct + '%"></span>'
      + '<span class="ratio-gauge__segment ratio-gauge__segment--negative" style="width:' + negPct + '%"></span>';
    pbisRatioGaugeEl.classList.add("ratio-gauge");
  }

  function renderPbisRatioGauge(students) {
    if (!pbisRatioGaugeValue) return;
    const { positive, negative, ratio, meetsTarget } = computeScopePbisRatio(students);
    ensurePbisGaugeTrack(positive, negative);
    if (positive === 0 && negative === 0) {
      pbisRatioGaugeValue.textContent = "N/A";
      pbisRatioGaugeValue.classList.remove("ratio-gauge__value--below-target");
      if (pbisRatioGaugeHint) {
        pbisRatioGaugeHint.textContent = "No positive or disruptive/unsafe entries in this scope.";
      }
      return;
    }
    if (negative === 0) {
      pbisRatioGaugeValue.textContent = positive + " : 0";
      pbisRatioGaugeValue.classList.toggle("ratio-gauge__value--below-target", false);
      if (pbisRatioGaugeHint) {
        pbisRatioGaugeHint.textContent = positive + " positive entries · no disruptive/unsafe logs (target ≥ 4:1)";
      }
      return;
    }
    pbisRatioGaugeValue.textContent = ratio.toFixed(1) + " : 1";
    pbisRatioGaugeValue.classList.toggle("ratio-gauge__value--below-target", !meetsTarget);
    if (pbisRatioGaugeHint) {
      pbisRatioGaugeHint.textContent = positive + " positive · " + negative + " disruptive/unsafe"
        + (meetsTarget ? " · Meets PBIS 4:1 target" : " · Below PBIS 4:1 target");
    }
  }

  function renderStudentAbsenceDowChart(student) {
    if (!studentAbsenceDowCanvas || typeof Chart === "undefined") return;
    const counts = aggregateAbsencesByWeekday([student]);
    const existing = forensicChartInstances.find((c) => c.canvas === studentAbsenceDowCanvas);
    if (existing) {
      existing.destroy();
      forensicChartInstances = forensicChartInstances.filter((c) => c !== existing);
    }
    registerForensicChart(createChart(studentAbsenceDowCanvas, {
      type: "bar",
      data: {
        labels: WEEKDAY_LABELS,
        datasets: [{
          label: "Unexcused absences",
          data: counts,
          backgroundColor: "rgba(198, 40, 40, 0.8)",
          borderRadius: 4,
        }],
      },
      options: {
        ...defaultChartOptions(),
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    }));
  }

  function renderStudentWanderingTimeline(student) {
    if (!studentWanderingTimelineCanvas || typeof Chart === "undefined") return;
    const periodCounts = aggregateWanderingBySchoolPeriod([student]);
    const labels = HEATMAP_PERIODS.map((p) => p.label);
    const existing = forensicChartInstances.find((c) => c.canvas === studentWanderingTimelineCanvas);
    if (existing) {
      existing.destroy();
      forensicChartInstances = forensicChartInstances.filter((c) => c !== existing);
    }
    registerForensicChart(createChart(studentWanderingTimelineCanvas, {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: "Wandering",
          data: periodCounts,
          borderColor: "#6a1b9a",
          backgroundColor: "rgba(106, 27, 154, 0.12)",
          fill: true,
          tension: 0.35,
        }],
      },
      options: {
        ...defaultChartOptions(),
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    }));
  }

  function renderStudentForensicCharts(student) {
    if (!student) return;
    renderStudentAbsenceDowChart(student);
    if (countWanderingIncidents(student.behaviourEntries || []) > 0) {
      renderStudentWanderingTimeline(student);
    }
  }

  function getHeatmapMatrix(entries, occuredKey) {
    const matrix = {};
    for (let day = 1; day <= 5; day++) matrix[day] = {};
    for (let day = 1; day <= 5; day++) for (let p = 0; p < HEATMAP_PERIODS.length; p++) matrix[day][p] = 0;
    // Entries with no usable time are counted here rather than silently dropped.
    // Both callers iterate days 1-5 explicitly, so this extra key is safe.
    matrix.noTime = 0;
    entries.forEach((e) => {
      const parsed = parseOccuredToDayAndPeriod(e[occuredKey]);
      if (!parsed) {
        matrix.noTime += 1;
        return;
      }
      matrix[parsed.day][parsed.period] = (matrix[parsed.day][parsed.period] || 0) + 1;
    });
    return matrix;
  }

  /** Same as overall summary: entries grouped by when they occurred, with counts per entry type. Hidden types excluded. Entries without valid time go into noTimeCell so heatmap total matches summary. */
  function getHeatmapMatrixByType(entries, occuredKey, primaryCategoryKey) {
    const allTypes = getCountsByValue(entries, primaryCategoryKey).map((d) => d[0]);
    const typeOrder = allTypes.filter((t) => !isHiddenEntryType(t));
    const matrix = {};
    for (let day = 1; day <= 5; day++) {
      matrix[day] = {};
      for (let p = 0; p < HEATMAP_PERIODS.length; p++) {
        matrix[day][p] = {};
        typeOrder.forEach((t) => { matrix[day][p][t] = 0; });
      }
    }
    const noTimeCell = {};
    typeOrder.forEach((t) => { noTimeCell[t] = 0; });
    entries.forEach((e) => {
      const type = (e[primaryCategoryKey] != null ? String(e[primaryCategoryKey]) : "").trim() || "(blank)";
      if (isHiddenEntryType(type)) return;
      const parsed = parseOccuredToDayAndPeriod(e[occuredKey]);
      if (!parsed) {
        noTimeCell[type] = (noTimeCell[type] || 0) + 1;
        return;
      }
      if (!matrix[parsed.day][parsed.period][type]) matrix[parsed.day][parsed.period][type] = 0;
      matrix[parsed.day][parsed.period][type] += 1;
    });
    return { matrix, typeOrder, noTimeCell };
  }

  function renderHeatmap(entries) {
    if (!heatmapSection || !heatmapEl || !schema) return;
    const { occuredTimestampKey, primaryCategoryKey } = schema;
    if (!occuredTimestampKey) {
      heatmapSection.classList.add("hidden");
      return;
    }
    const dayNames = ["", "Mon", "Tue", "Wed", "Thu", "Fri"];

    if (!primaryCategoryKey) {
      const matrix = getHeatmapMatrix(entries, occuredTimestampKey);
      let maxCount = 0;
      for (let d = 1; d <= 5; d++) for (let p = 0; p < HEATMAP_PERIODS.length; p++) if (matrix[d][p] > maxCount) maxCount = matrix[d][p];
      if (maxCount === 0) {
        heatmapSection.classList.remove("hidden");
        heatmapEl.innerHTML = "<p class=\"heatmap-empty\">No OccuredTimestamp data in school hours (Mon–Fri) for heatmap.</p>";
        return;
      }
      const r = 255, g = 224, b = 178, r2 = 239, g2 = 108, b2 = 0;
      let table = "<table class=\"heatmap-table\" role=\"img\" aria-label=\"Entries by day and school period\"><thead><tr><th></th>";
      HEATMAP_PERIODS.forEach((per) => { table += "<th>" + escapeHtml(per.label) + "</th>"; });
      table += "</tr></thead><tbody>";
      for (let d = 1; d <= 5; d++) {
        table += "<tr><th class=\"heatmap-row-label\">" + dayNames[d] + "</th>";
        for (let p = 0; p < HEATMAP_PERIODS.length; p++) {
          const count = matrix[d][p] || 0;
          const intensity = maxCount > 0 ? count / maxCount : 0;
          const rr = Math.round(r + (r2 - r) * intensity);
          const gg = Math.round(g + (g2 - g) * intensity);
          const bb = Math.round(b + (b2 - b) * intensity);
          const bg = count > 0 ? "rgb(" + rr + "," + gg + "," + bb + ")" : "var(--bg)";
          table += "<td class=\"heatmap-cell\" style=\"background:" + bg + "\" title=\"" + dayNames[d] + " " + HEATMAP_PERIODS[p].label + ": " + count + "\">" + (count > 0 ? count : "") + "</td>";
        }
        table += "</tr>";
      }
      table += "</tbody></table>";
      if (matrix.noTime > 0) {
        table += "<p class=\"heatmap-empty\">" + matrix.noTime
          + " entr" + (matrix.noTime === 1 ? "y has" : "ies have")
          + " a date but no recorded time, so " + (matrix.noTime === 1 ? "it is" : "they are")
          + " not shown above.</p>";
      }
      heatmapEl.innerHTML = table;
      heatmapSection.classList.remove("hidden");
      return;
    }

    const { matrix, typeOrder, noTimeCell } = getHeatmapMatrixByType(entries, occuredTimestampKey, primaryCategoryKey);
    const typeColors = {};
    typeOrder.forEach((t, i) => { typeColors[t] = CHART_COLORS[i % CHART_COLORS.length]; });

    let totalAny = 0;
    for (let d = 1; d <= 5; d++) for (let p = 0; p < HEATMAP_PERIODS.length; p++) {
      const cell = matrix[d][p];
      typeOrder.forEach((t) => { totalAny += cell[t] || 0; });
    }
    typeOrder.forEach((t) => { totalAny += noTimeCell[t] || 0; });
    if (totalAny === 0) {
      heatmapSection.classList.remove("hidden");
      heatmapEl.innerHTML = "<p class=\"heatmap-empty\">No OccuredTimestamp data in school hours (Mon–Fri) for heatmap.</p>";
      return;
    }

    let legendHtml = "<div class=\"heatmap-legend\">";
    typeOrder.forEach((t) => {
      legendHtml += "<span class=\"heatmap-legend-item\" style=\"background:" + typeColors[t] + "\"></span> " + escapeHtml(getEntryTypeDisplayLabel(t)) + " &nbsp; ";
    });
    legendHtml += "</div>";

    let table = "<table class=\"heatmap-table\" role=\"img\" aria-label=\"Entries by day and period, coloured by entry type\"><thead><tr><th></th>";
    HEATMAP_PERIODS.forEach((per) => { table += "<th>" + escapeHtml(per.label) + "</th>"; });
    table += "</tr></thead><tbody>";
    for (let d = 1; d <= 5; d++) {
      table += "<tr><th class=\"heatmap-row-label\">" + dayNames[d] + "</th>";
      for (let p = 0; p < HEATMAP_PERIODS.length; p++) {
        const cell = matrix[d][p];
        let cellTotal = 0;
        typeOrder.forEach((t) => { cellTotal += cell[t] || 0; });
        let title = dayNames[d] + " " + HEATMAP_PERIODS[p].label;
        if (cellTotal > 0) {
          typeOrder.forEach((t) => {
            const n = cell[t] || 0;
            if (n > 0) title += ": " + getEntryTypeDisplayLabel(t) + " " + n;
          });
        } else title += ": 0";
        let cellHtml = "";
        if (cellTotal > 0) {
          cellHtml = "<div class=\"heatmap-cell-stack\">";
          typeOrder.forEach((t) => {
            const n = cell[t] || 0;
            if (n > 0) {
              const pct = (n / cellTotal) * 100;
              cellHtml += "<span class=\"heatmap-cell-segment\" style=\"width:" + pct + "%;background:" + typeColors[t] + "\" title=\"" + escapeHtml(getEntryTypeDisplayLabel(t)) + " " + n + "\"></span>";
            }
          });
          cellHtml += "</div><span class=\"heatmap-cell-total\">" + cellTotal + "</span>";
        }
        table += "<td class=\"heatmap-cell heatmap-cell-by-type\" title=\"" + escapeHtml(title) + "\">" + cellHtml + "</td>";
      }
      table += "</tr>";
    }
    let noTimeTotal = 0;
    typeOrder.forEach((t) => { noTimeTotal += noTimeCell[t] || 0; });
    if (noTimeTotal > 0) {
      table += "<tr><th class=\"heatmap-row-label\">No time / outside hours</th>";
      let noTimeTitle = "No time / outside hours: ";
      typeOrder.forEach((t) => {
        const n = noTimeCell[t] || 0;
        if (n > 0) noTimeTitle += getEntryTypeDisplayLabel(t) + " " + n + "; ";
      });
      let noTimeHtml = "";
      if (noTimeTotal > 0) {
        noTimeHtml = "<div class=\"heatmap-cell-stack\">";
        typeOrder.forEach((t) => {
          const n = noTimeCell[t] || 0;
          if (n > 0) {
            const pct = (n / noTimeTotal) * 100;
            noTimeHtml += "<span class=\"heatmap-cell-segment\" style=\"width:" + pct + "%;background:" + typeColors[t] + "\" title=\"" + escapeHtml(getEntryTypeDisplayLabel(t)) + " " + n + "\"></span>";
          }
        });
        noTimeHtml += "</div><span class=\"heatmap-cell-total\">" + noTimeTotal + "</span>";
      }
      table += "<td class=\"heatmap-cell heatmap-cell-by-type\" colspan=\"" + HEATMAP_PERIODS.length + "\" title=\"" + escapeHtml(noTimeTitle.trim()) + "\">" + noTimeHtml + "</td></tr>";
    }
    table += "</tbody></table>";
    heatmapEl.innerHTML = legendHtml + table;
    heatmapSection.classList.remove("hidden");
  }

  function renderAttendance(entries, attSchema) {
    if (!attendanceContainer || !attSchema) return;
    const keyMap = getAttendanceKeyMap(attSchema);
    const row = entries.length ? entries[entries.length - 1] : null;
    if (!row) {
      attendanceContainer.innerHTML = "<p class=\"section-empty\">No attendance records to display.</p>";
      return;
    }
    let html = "<div class=\"attendance-stats-card\"><table class=\"attendance-stats-table\"><tbody>";
    ATTENDANCE_KEYS.forEach(({ patterns, label }) => {
      const val = getAttendanceRowValue(row, keyMap, patterns[0]);
      html += "<tr><th scope=\"row\">" + escapeHtml(label) + "</th><td>" + (val !== "" ? escapeHtml(val) : "—") + "</td></tr>";
    });
    html += "</tbody></table></div>";
    attendanceContainer.innerHTML = html;
  }

  function findMergedStudentByName(name) {
    if (!name) return null;
    const filters = getActiveScopeFilters();
    const scoped = getScopedStudent(name, { allowGlobalFallback: !filters.class });
    if (scoped) return scoped;
    return lookupStudentByKey(name) || null;
  }

  function attachTierNameListeners(container, fromAttendanceSummary) {
    if (!container) return;
    container.querySelectorAll(".tier-name-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.getAttribute("data-student-name");
        const filters = getActiveScopeFilters();
        const student = getScopedStudent(name, { allowGlobalFallback: !filters.class }) || findMergedStudentByName(name);
        if (student) selectStudent(student, { scrollToAttendance: !!fromAttendanceSummary });
      });
    });
  }

  function renderGroupSummary() {
    const contextualData = getActiveData();

    if (contextualData.length === 0) {
      if (groupSummaryStatsBehaviourEl) groupSummaryStatsBehaviourEl.innerHTML = "";
      if (groupSummaryStatsPositiveEl) groupSummaryStatsPositiveEl.innerHTML = "";
      if (groupSummaryStatsWanderingEl) groupSummaryStatsWanderingEl.innerHTML = "";
      if (groupSummaryStatsAttendanceEl) groupSummaryStatsAttendanceEl.innerHTML = "";
      if (tierPyramidsBehaviourEl) tierPyramidsBehaviourEl.innerHTML = "";
      if (tierPyramidsPositiveEl) tierPyramidsPositiveEl.innerHTML = "";
      if (tierPyramidsWanderingEl) tierPyramidsWanderingEl.innerHTML = "";
      if (tierPyramidsAttendanceEl) tierPyramidsAttendanceEl.innerHTML = "";
      return;
    }

    const totalBehaviour = contextualData.reduce((sum, s) => sum + (s.behaviourEntries || []).length, 0);
    const scopedAttendanceStudents = toAttendanceTierStudents(contextualData);
    const totalAttendance = scopedAttendanceStudents.reduce((sum, s) => sum + s.entries.length, 0);
    const avgBehaviour = contextualData.length ? Math.round((totalBehaviour / contextualData.length) * 100) / 100 : 0;
    const avgAttendance = scopedAttendanceStudents.length ? Math.round((totalAttendance / scopedAttendanceStudents.length) * 100) / 100 : 0;

    const behaviourStatsHtml = `<div class="group-stats-grid"><div class="group-stat"><span class="group-stat-value">${contextualData.length}</span><span class="group-stat-label">Students</span></div>${contextualData.length ? `<div class="group-stat"><span class="group-stat-value">${totalBehaviour}</span><span class="group-stat-label">Total behaviour entries</span></div><div class="group-stat"><span class="group-stat-value">${avgBehaviour}</span><span class="group-stat-label">Avg behaviour per student</span></div>` : ""}</div>`;
    if (groupSummaryStatsPositiveEl) groupSummaryStatsPositiveEl.innerHTML = behaviourStatsHtml;
    if (groupSummaryStatsWanderingEl) groupSummaryStatsWanderingEl.innerHTML = behaviourStatsHtml;

    if (groupSummaryStatsAttendanceEl) {
      let attendanceStatsHtml = `<div class="group-stats-grid"><div class="group-stat"><span class="group-stat-value">${contextualData.length}</span><span class="group-stat-label">Students</span></div>`;
      if (scopedAttendanceStudents.length) attendanceStatsHtml += `<div class="group-stat"><span class="group-stat-value">${totalAttendance}</span><span class="group-stat-label">Total attendance entries</span></div><div class="group-stat"><span class="group-stat-value">${avgAttendance}</span><span class="group-stat-label">Avg attendance per student</span></div>`;
      attendanceStatsHtml += "</div>";
      groupSummaryStatsAttendanceEl.innerHTML = attendanceStatsHtml;
    }

    const studentsForBehaviourTiers = contextualData.map((s) => ({ name: s.name, entries: s.behaviourEntries || [] }));
    if (studentsForBehaviourTiers.length) {
      const primaryCategoryKey = schema ? schema.primaryCategoryKey : null;
      const detailColumnKey = schema ? schema.detailColumnKey : null;
      function behaviourCount(s) {
        const disruptive = TREND_FOCUS.find((f) => f.key === "disruptive");
        const unsafe = TREND_FOCUS.find((f) => f.key === "unsafe");
        if (!primaryCategoryKey || !disruptive || !unsafe) return 0;
        return (s.entries || []).filter((e) => {
          const cat = (e[primaryCategoryKey] != null ? String(e[primaryCategoryKey]) : "").trim();
          const detail = (detailColumnKey && e[detailColumnKey] != null ? String(e[detailColumnKey]) : "").trim();
          return disruptive.match(cat) || disruptive.match(detail) || unsafe.match(cat) || unsafe.match(detail);
        }).length;
      }
      function positiveCount(s) {
        if (!primaryCategoryKey) return 0;
        return (s.entries || []).filter((e) => /positive|celebration|recognition/i.test((e[primaryCategoryKey] != null ? String(e[primaryCategoryKey]) : "").trim())).length;
      }
      function wanderingCount(s) {
        const wander = TREND_FOCUS.find((f) => f.key === "wandering");
        if (!wander) return 0;
        return (s.entries || []).filter((e) => {
          const cat = (e[primaryCategoryKey] != null ? String(e[primaryCategoryKey]) : "").trim();
          const detail = (detailColumnKey && e[detailColumnKey] != null ? String(e[detailColumnKey]) : "").trim();
          return wander.match(cat) || wander.match(detail);
        }).length;
      }
      const behaviourTiers = computeTiers(studentsForBehaviourTiers, behaviourCount);
      const totalDisruptiveUnsafe = studentsForBehaviourTiers.reduce((sum, s) => sum + behaviourCount(s), 0);
      const avgDisruptiveUnsafe = studentsForBehaviourTiers.length ? Math.round((totalDisruptiveUnsafe / studentsForBehaviourTiers.length) * 100) / 100 : 0;
      const behaviourStatsHtmlBehaviourTab = `<div class="group-stats-grid"><div class="group-stat"><span class="group-stat-value">${contextualData.length}</span><span class="group-stat-label">Students</span></div><div class="group-stat"><span class="group-stat-value">${totalDisruptiveUnsafe}</span><span class="group-stat-label">Total disruptive &amp; unsafe entries</span></div><div class="group-stat"><span class="group-stat-value">${avgDisruptiveUnsafe}</span><span class="group-stat-label">Avg disruptive &amp; unsafe per student</span></div></div>`;
      if (groupSummaryStatsBehaviourEl) groupSummaryStatsBehaviourEl.innerHTML = behaviourStatsHtmlBehaviourTab;
      const positiveTiers = computeTiers(studentsForBehaviourTiers, positiveCount);
      const wanderingTiers = computeTiers(studentsForBehaviourTiers, wanderingCount);
      function renderPyramid(title, tiers, meanVal, pyramidOptions) {
        const opts = pyramidOptions || {};
        const sortByCountDesc = (list) => [...list].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
        const rows = opts.positiveView
          ? [
            { label: "Top performers (top 10)", class: "tier-4", students: sortByCountDesc(tiers.tier4) },
            { label: "Above average recognition", class: "tier-3", students: sortByCountDesc(tiers.tier3) },
            { label: "Around average recognition", class: "tier-2", students: sortByCountDesc(tiers.tier2) },
            { label: "Minimal positive tracking", class: "tier-1", students: sortByCountDesc(tiers.tier1) },
          ]
          : [
            { label: "Tier 4 (highest need)", class: "tier-4", students: sortByCountDesc(tiers.tier4) },
            { label: "Tier 3 (above average)", class: "tier-3", students: sortByCountDesc(tiers.tier3) },
            { label: "Tier 2 (around average)", class: "tier-2", students: sortByCountDesc(tiers.tier2) },
            { label: "Tier 1 (below average)", class: "tier-1", students: sortByCountDesc(tiers.tier1) },
          ];
        let html = `<div class="tier-pyramid-block"><h3 class="tier-pyramid-title">${escapeHtml(title)}</h3><p class="tier-pyramid-mean">Group average: ${meanVal.toFixed(2)}</p><div class="tier-pyramid-shape">`;
        const totalStudents = rows.reduce((sum, r) => sum + r.students.length, 0);
        rows.forEach((row) => {
          const count = row.students.length;
          const namesHtml = count
            ? row.students.map((x) => `<button type="button" class="tier-name-btn" data-student-name="${escapeHtml(x.name)}">${escapeHtml(x.name)} <span class="tier-name-count">(${x.count})</span></button>`).join("")
            : "<span class=\"tier-empty\">—</span>";
          const minH = totalStudents > 0 ? Math.max(60, 50 + Math.round((count / totalStudents) * 220)) : 80;
          html += `<div class="tier-band ${row.class}" data-count="${count}" style="--tier-count: ${count}; min-height: ${minH}px"><div class="tier-band-inner"><span class="tier-band-label">${escapeHtml(row.label)} <span class="tier-band-n">(${count})</span></span><div class="tier-band-names">${namesHtml}</div></div></div>`;
        });
        html += "</div></div>";
        return html;
      }
      const behaviourHtml = renderPyramid("Disruptive & unsafe entries", behaviourTiers, behaviourTiers.mean);
      const positiveHtml = renderPyramid("Positive entries", positiveTiers, positiveTiers.mean, { positiveView: true });
      const wanderingHtml = renderPyramid("Wandering", wanderingTiers, wanderingTiers.mean);
      if (tierPyramidsBehaviourEl) {
        tierPyramidsBehaviourEl.innerHTML = behaviourHtml;
        attachTierNameListeners(tierPyramidsBehaviourEl);
      }
      if (tierPyramidsPositiveEl) {
        tierPyramidsPositiveEl.innerHTML = positiveHtml;
        attachTierNameListeners(tierPyramidsPositiveEl);
      }
      if (tierPyramidsWanderingEl) {
        tierPyramidsWanderingEl.innerHTML = wanderingHtml;
        attachTierNameListeners(tierPyramidsWanderingEl);
      }
    } else {
      if (groupSummaryStatsBehaviourEl) groupSummaryStatsBehaviourEl.innerHTML = `<div class="group-stats-grid"><div class="group-stat"><span class="group-stat-value">${contextualData.length}</span><span class="group-stat-label">Students</span></div><div class="group-stat"><span class="group-stat-value">0</span><span class="group-stat-label">Total disruptive &amp; unsafe entries</span></div><div class="group-stat"><span class="group-stat-value">0</span><span class="group-stat-label">Avg disruptive &amp; unsafe per student</span></div></div>`;
    }

    let attendancePyramidsHtml = "";
    if (scopedAttendanceStudents.length && tierPyramidsAttendanceEl) {
      const attKeyMap = getAttendanceKeyMap(attendanceData.schema);
      const lowRunStudents = getAttendanceLowRunStudents(scopedAttendanceStudents, attKeyMap);
      let attHtml = "";
      if (lowRunStudents.length > 0) {
        const lowRunNamesHtml = lowRunStudents.map((x) => `<button type="button" class="tier-name-btn" data-student-name="${escapeHtml(x.name)}">${escapeHtml(x.name)} <span class="tier-name-count">(Run: ${escapeHtml(x.run)})</span></button>`).join("");
        attHtml += `<div class="tier-pyramid-block attendance-flagged-block"><h3 class="tier-pyramid-title">Students not enrolled in classes (Run &lt; 10)</h3><p class="tier-pyramid-mean">These students have a Run (Classes Run) value less than 10 and are flagged as not enrolled in classes.</p><div class="tier-band-names tier-band-names-flagged">${lowRunNamesHtml}</div></div>`;
      }
      const attendanceTiers = computeAttendanceTiersByPercentage(scopedAttendanceStudents, attKeyMap);
      const attRows = [
        { label: "Tier 4 (below 40%)", class: "tier-4", students: attendanceTiers.tier4 },
        { label: "Tier 3 (above 40%)", class: "tier-3", students: attendanceTiers.tier3 },
        { label: "Tier 2 (above 60%)", class: "tier-2", students: attendanceTiers.tier2 },
        { label: "Tier 1 (above 80%)", class: "tier-1", students: attendanceTiers.tier1 },
      ];
      attHtml += `<div class="tier-pyramid-block"><h3 class="tier-pyramid-title">Attendance (by SchlPercentage)</h3><p class="tier-pyramid-mean">Tiers based on school attendance percentage.</p><div class="tier-pyramid-shape">`;
      const totalAtt = attRows.reduce((sum, r) => sum + r.students.length, 0);
      attRows.forEach((row) => {
        const count = row.students.length;
        const namesHtml = count
          ? row.students.map((x) => `<button type="button" class="tier-name-btn" data-student-name="${escapeHtml(x.name)}">${escapeHtml(x.name)} <span class="tier-name-count">(${typeof x.pct === "number" ? x.pct.toFixed(1) + "%" : x.pct})</span></button>`).join("")
          : "<span class=\"tier-empty\">—</span>";
        const minH = totalAtt > 0 ? Math.max(60, 50 + Math.round((count / totalAtt) * 220)) : 80;
        attHtml += `<div class="tier-band ${row.class}" data-count="${count}" style="--tier-count: ${count}; min-height: ${minH}px"><div class="tier-band-inner"><span class="tier-band-label">${escapeHtml(row.label)} <span class="tier-band-n">(${count})</span></span><div class="tier-band-names">${namesHtml}</div></div></div>`;
      });
      attHtml += "</div></div>";
      attendancePyramidsHtml = attHtml;
    }
    if (tierPyramidsAttendanceEl) {
      tierPyramidsAttendanceEl.innerHTML = attendancePyramidsHtml;
      attachTierNameListeners(tierPyramidsAttendanceEl, true);
    }
  }

  if (viewDashboardBtn) viewDashboardBtn.addEventListener("click", () => {
    rosterBrowseMode = false;
    switchView("dashboard");
  });
  if (viewActionCentreBtn) {
    viewActionCentreBtn.addEventListener("click", () => {
      rosterBrowseMode = false;
      switchView("action-centre");
    });
  }
  if (viewHomeroomComparisonBtn) {
    viewHomeroomComparisonBtn.addEventListener("click", () => {
      if (!isYearLevelScopeActive()) return;
      rosterBrowseMode = false;
      switchView("homeroom-comparison");
    });
  }
  if (viewIndividualBtn) viewIndividualBtn.addEventListener("click", () => {
    rosterBrowseMode = true;
    switchView("individual");
  });
  if (viewBehaviourBtn) viewBehaviourBtn.addEventListener("click", () => switchView("behaviour"));
  if (viewPositiveBtn) viewPositiveBtn.addEventListener("click", () => switchView("positive"));
  if (viewWanderingBtn) viewWanderingBtn.addEventListener("click", () => switchView("wandering"));
  if (viewAttendanceBtn) viewAttendanceBtn.addEventListener("click", () => switchView("attendance"));
  if (viewSuspensionsHubBtn) {
    viewSuspensionsHubBtn.addEventListener("click", () => {
      rosterBrowseMode = false;
      switchView("suspensions-hub");
    });
  }
  if (viewPbisBtn) viewPbisBtn.addEventListener("click", () => switchView("pbis"));

  function initAppState() {
    showUploadGuide();
  }

  searchInput.addEventListener("input", debounce(() => {
    renderStudentList(searchInput.value);
  }, 175));
  // Debounce Chart.js resize work during window resizing (avoids thrashing on large datasets).
  const debouncedChartResize = debounce(() => {
    if (typeof Chart === "undefined" || !Chart.instances) return;
    try {
      Chart.instances.forEach((chart) => {
        if (chart && typeof chart.resize === "function") chart.resize();
      });
    } catch (err) {
      /* ignore */
    }
  }, 175);
  window.addEventListener("resize", debouncedChartResize);
  wireDrilldownHandlers();
  wireLandingPageHandlers();
  activeDataTimeframeFilter = applyTimeframeFilterToStudents;
  normalizeActiveStudentRecord = normalizeStudentRecordWithOperationalTiers;
  wireOperationalTrackingHandlers();
  wireExecutiveBriefingExport();
  initAppState();
})();
