(() => {
  const STORAGE_KEY = "studip_tracker_items_v2";
  const DONE_STATE_KEY = "studip_tracker_done_v2";
  const THEME_KEY = "ecampus_tracker_theme_v1";

  const MODULES = [
    {
      name: "Mathematik für Wirtschaftswissenschaften",
      code: "MATHE",
      color: "#dc2626", // Rot
      keywords: ["mathe", "mathematik", "wirtschaftsmathe", "analysis", "lineare algebra"],
    },
    {
      name: "Informatik 1",
      code: "INF1",
      color: "#2563eb", // Blau
      keywords: ["informatik", "inf1", "inf 1", "programmieren", "java", "python"],
    },
    {
      name: "Grundlagen der Digitalisierung und digitalen Transformation",
      code: "DIGI",
      color: "#7c3aed", // Lila
      keywords: ["digitalisierung", "transformation", "digi", "gddt"],
    },
    {
      name: "Einführung in das betriebswirtschaftliche Denken",
      code: "BWL",
      color: "#eab308", // Gelb
      keywords: ["bwl", "betriebswirtschaft", "ebwd"],
    },
  ];

  const CATEGORIES = {
    Abgabe: { icon: "📄", label: "Abgabe" },
    Anmeldung: { icon: "📝", label: "Anmeldung" },
    Termin: { icon: "📅", label: "Termin" },
    Ankündigung: { icon: "📢", label: "Ankündigung" },
  };

  function getModuleInfo(name) {
    const found = MODULES.find(
      (m) => m.name.toLowerCase() === String(name).toLowerCase() || m.code.toLowerCase() === String(name).toLowerCase()
    );
    if (found) return found;

    let hash = 0;
    const str = String(name || "Stud.IP");
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    const code = str
      .replace(/[^A-Za-z0-9ÄÖÜäöü ]/g, "")
      .trim()
      .slice(0, 5)
      .toUpperCase() || "STUD";
    return { name: str, code, color: `hsl(${hue}, 65%, 48%)`, keywords: [] };
  }

  function matchModuleFromText(text) {
    const lower = String(text || "").toLowerCase();
    for (const m of MODULES) {
      if (lower.includes(m.name.toLowerCase()) || m.keywords.some((kw) => lower.includes(kw))) {
        return m.name;
      }
    }
    return "Stud.IP Import";
  }

  function detectCategoryFromText(text) {
    const lower = String(text || "").toLowerCase();
    if (/anmeld|einschreib|registrier|prüfungsanmeldung|klausuranmeldung/.test(lower)) return "Anmeldung";
    if (/abgabe|übungsblatt|hausaufgabe|aufgabe|submission|deadline|quiz|projekt/.test(lower)) return "Abgabe";
    if (/ankündigung|news|info|ausfall|raumänderung/.test(lower)) return "Ankündigung";
    return "Termin";
  }

  function hoursFromNow(hours) {
    return new Date(Date.now() + hours * 3600 * 1000).toISOString();
  }

  function createDemoTasks() {
    return [
      {
        id: "demo-1",
        title: "Übungsblatt 08 – Rekursion & Datenstrukturen",
        module: "Informatik 1",
        category: "Abgabe",
        due: hoursFromNow(7.5),
        createdAt: hoursFromNow(-48),
        notes: "Abgabe als ZIP/PDF im Stud.IP-Aufgabenordner vor 23:59 Uhr.",
        done: false,
      },
      {
        id: "demo-2",
        title: "Anmeldung für Übungsgruppen & Tutorium",
        module: "Mathematik für Wirtschaftswissenschaften",
        category: "Anmeldung",
        due: hoursFromNow(30),
        createdAt: hoursFromNow(-24),
        notes: "Einschreibung über Stud.IP → Teilnehmer → Gruppen. Plätze nach Reihenfolge.",
        done: false,
      },
      {
        id: "demo-3",
        title: "Raumänderung & neue Folien für Donnerstag",
        module: "Grundlagen der Digitalisierung und digitalen Transformation",
        category: "Ankündigung",
        due: "",
        createdAt: hoursFromNow(-3),
        notes: "Die Vorlesung findet diese Woche ausnahmsweise im Audimax statt. Folien zu Kapitel 4 sind online.",
        done: false,
      },
      {
        id: "demo-4",
        title: "Gastvortrag: Geschäftsmodelle im Wandel",
        module: "Einführung in das betriebswirtschaftliche Denken",
        category: "Termin",
        due: hoursFromNow(56),
        createdAt: hoursFromNow(-72),
        notes: "Hörsaal H2, klausurrelevant laut Dozent.",
        done: false,
      },
      {
        id: "demo-5",
        title: "Übungsserie 6 – Lineare Algebra & Matrizen",
        module: "Mathematik für Wirtschaftswissenschaften",
        category: "Abgabe",
        due: hoursFromNow(110),
        createdAt: hoursFromNow(-36),
        notes: "Aufgaben 1–4 als PDF in Stud.IP hochladen.",
        done: false,
      },
      {
        id: "demo-6",
        title: "Hinweis: Probeklausur-Termin steht fest",
        module: "Einführung in das betriebswirtschaftliche Denken",
        category: "Ankündigung",
        due: "",
        createdAt: hoursFromNow(-12),
        notes: "Die freiwillige Probeklausur findet nächste Woche im Tutorium statt. Hilfsmittel: nicht-programmierbarer Taschenrechner.",
        done: false,
      },
      {
        id: "demo-7",
        title: "Übungsblatt 07 – Funktionen & Schleifen",
        module: "Informatik 1",
        category: "Abgabe",
        due: hoursFromNow(-18),
        createdAt: hoursFromNow(-120),
        notes: "Bereits in Stud.IP hochgeladen und bestätigt.",
        done: true,
      },
    ];
  }

  // State
  let tasks = loadTasks();
  let selectedModule = "ALL";
  let categoryFilter = "ALL";
  let statusFilter = "open";
  let sortMode = "dueAsc";
  let searchQuery = "";

  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    const demo = createDemoTasks();
    saveTasks(demo);
    return demo;
  }

  function saveTasks(list = tasks) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  // Urgency calculation
  function getUrgency(task, now = Date.now()) {
    if (task.done) {
      return {
        level: "done",
        label: task.category === "Ankündigung" ? "Gelesen" : "Erledigt",
        rank: 99,
      };
    }

    if (task.category === "Ankündigung" && !task.due) {
      return { level: "news", label: "Neue Info", rank: 1.5 };
    }

    if (!task.due) {
      return { level: "relaxed", label: "Ohne Frist", rank: 5 };
    }

    const diffMs = new Date(task.due).getTime() - now;
    const hours = diffMs / (1000 * 60 * 60);

    if (diffMs < 0) return { level: "overdue", label: "Überfällig", rank: 0 };
    if (hours < 24) return { level: "critical", label: "Kritisch (< 24h)", rank: 1 };
    if (hours < 72) return { level: "urgent", label: "Dringend", rank: 2 };
    if (hours < 168) return { level: "soon", label: "Diese Woche", rank: 3 };
    return { level: "relaxed", label: "Entspannt", rank: 4 };
  }

  function formatCountdown(dueIso, now = Date.now()) {
    const diffMs = new Date(dueIso).getTime() - now;
    const absMs = Math.abs(diffMs);

    const totalSecs = Math.floor(absMs / 1000);
    const days = Math.floor(totalSecs / 86400);
    const hours = Math.floor((totalSecs % 86400) / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;

    if (diffMs < 0) {
      if (days > 0) return `Seit ${days}T ${hours}Std überfällig`;
      if (hours > 0) return `Seit ${hours}Std ${mins}Min überfällig`;
      return `Seit ${mins}Min überfällig`;
    }

    if (days >= 2) return `Noch ${days} Tage, ${hours} Std`;
    if (days === 1) return `Noch 1 Tag, ${hours} Std ${mins} Min`;
    return `Noch ${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function formatRelativePast(iso, now = Date.now()) {
    if (!iso) return "Gerade eben";
    const diffMins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
    if (diffMins < 1) return "Gerade eben";
    if (diffMins < 60) return `Vor ${diffMins} Min`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `Vor ${diffHours} Std`;
    const diffDays = Math.floor(diffHours / 24);
    return `Vor ${diffDays} ${diffDays === 1 ? "Tag" : "Tagen"}`;
  }

  function formatDueDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return (
      new Intl.DateTimeFormat("de-DE", {
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(d) + " Uhr"
    );
  }

  function toDatetimeLocalValue(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - offset * 60000);
    return local.toISOString().slice(0, 16);
  }

  // DOM refs
  const els = {
    spotlightLabel: document.getElementById("spotlightLabel"),
    spotlightTitle: document.getElementById("spotlightTitle"),
    spotlightMeta: document.getElementById("spotlightMeta"),
    spotlightBadge: document.getElementById("spotlightBadge"),
    cdDays: document.getElementById("cdDays"),
    cdHours: document.getElementById("cdHours"),
    cdMins: document.getElementById("cdMins"),
    cdSecs: document.getElementById("cdSecs"),
    kpiCritical: document.getElementById("kpiCritical"),
    kpiUrgent: document.getElementById("kpiUrgent"),
    kpiNews: document.getElementById("kpiNews"),
    kpiNewsCard: document.querySelector(".kpi-news"),
    kpiProgressText: document.getElementById("kpiProgressText"),
    kpiProgressBar: document.getElementById("kpiProgressBar"),
    moduleChips: document.getElementById("moduleChips"),
    moduleSuggestions: document.getElementById("moduleSuggestions"),
    deadlinesList: document.getElementById("deadlinesList"),
    emptyState: document.getElementById("emptyState"),
    listHeading: document.getElementById("listHeading"),
    resultCount: document.getElementById("resultCount"),
    searchInput: document.getElementById("searchInput"),
    categoryFilter: document.getElementById("categoryFilter"),
    statusFilter: document.getElementById("statusFilter"),
    sortSelect: document.getElementById("sortSelect"),
    taskModal: document.getElementById("taskModal"),
    taskModalTitle: document.getElementById("taskModalTitle"),
    taskForm: document.getElementById("taskForm"),
    taskId: document.getElementById("taskId"),
    taskTitle: document.getElementById("taskTitle"),
    taskModule: document.getElementById("taskModule"),
    taskCategory: document.getElementById("taskCategory"),
    taskDue: document.getElementById("taskDue"),
    taskDueLabel: document.getElementById("taskDueLabel"),
    taskNotes: document.getElementById("taskNotes"),
    icsModal: document.getElementById("icsModal"),
    icsDropzone: document.getElementById("icsDropzone"),
    icsFileInput: document.getElementById("icsFileInput"),
    btnNewTask: document.getElementById("btnNewTask"),
    btnIcsModal: document.getElementById("btnIcsModal"),
    btnTheme: document.getElementById("btnTheme"),
    btnResetDemo: document.getElementById("btnResetDemo"),
    dataModePill: document.getElementById("dataModePill"),
    toast: document.getElementById("toast"),
  };

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 2800);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Render Overview & Spotlight
  function renderOverview() {
    const now = Date.now();
    const openTimed = tasks
      .filter((t) => !t.done && t.due)
      .sort((a, b) => new Date(a.due) - new Date(b.due));

    let criticalCount = 0;
    let urgentCount = 0;

    openTimed.forEach((t) => {
      const diffHours = (new Date(t.due).getTime() - now) / 3600000;
      if (diffHours < 24) criticalCount++;
      else if (diffHours < 72) urgentCount++;
    });

    const unreadNewsCount = tasks.filter((t) => !t.done && t.category === "Ankündigung").length;
    const doneCount = tasks.filter((t) => t.done).length;
    const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

    els.kpiCritical.textContent = criticalCount;
    els.kpiUrgent.textContent = urgentCount;
    els.kpiNews.textContent = unreadNewsCount;
    els.kpiProgressText.textContent = `${doneCount} / ${tasks.length}`;
    els.kpiProgressBar.style.width = `${pct}%`;

    const next = openTimed[0];
    if (!next) {
      els.spotlightLabel.textContent = "NÄCHSTE FRIST / TERMIN";
      els.spotlightTitle.textContent = "Keine offenen Fristen";
      els.spotlightMeta.textContent = "Alles erledigt – du bist komplett im Plan!";
      els.spotlightBadge.textContent = "Entspannt";
      els.spotlightBadge.className = "urgency-badge badge-relaxed";
      els.cdDays.textContent = "00";
      els.cdHours.textContent = "00";
      els.cdMins.textContent = "00";
      els.cdSecs.textContent = "00";
      return;
    }

    const urg = getUrgency(next, now);
    const mod = getModuleInfo(next.module);
    const cat = CATEGORIES[next.category] || CATEGORIES.Abgabe;

    els.spotlightLabel.textContent = `NÄCHSTE ${cat.label.toUpperCase()} · ${mod.code}`;
    els.spotlightTitle.textContent = next.title;
    els.spotlightMeta.textContent = `${mod.name} · ${formatDueDate(next.due)}`;
    els.spotlightBadge.textContent = urg.label;
    els.spotlightBadge.className = `urgency-badge badge-${urg.level}`;

    const diffMs = Math.max(0, new Date(next.due).getTime() - now);
    const totalSecs = Math.floor(diffMs / 1000);
    els.cdDays.textContent = String(Math.floor(totalSecs / 86400)).padStart(2, "0");
    els.cdHours.textContent = String(Math.floor((totalSecs % 86400) / 3600)).padStart(2, "0");
    els.cdMins.textContent = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, "0");
    els.cdSecs.textContent = String(totalSecs % 60).padStart(2, "0");
  }

  // Render Module Chips
  function renderModuleChips() {
    const knownNames = MODULES.map((m) => m.name);
    const extraNames = [...new Set(tasks.map((t) => t.module))].filter((m) => !knownNames.includes(m));
    const allModules = [...knownNames, ...extraNames];

    els.moduleSuggestions.innerHTML = allModules.map((m) => `<option value="${escapeHtml(m)}"></option>`).join("");

    if (selectedModule !== "ALL" && !allModules.includes(selectedModule)) {
      selectedModule = "ALL";
    }

    const openTotal = tasks.filter((t) => !t.done).length;
    const chips = [
      `<button class="chip ${selectedModule === "ALL" ? "active" : ""}" data-module="ALL">Alle Module (${openTotal})</button>`,
      ...allModules.map((mName) => {
        const info = getModuleInfo(mName);
        const count = tasks.filter((t) => t.module === mName && !t.done).length;
        return `
          <button class="chip ${selectedModule === mName ? "active" : ""}" data-module="${escapeHtml(mName)}" title="${escapeHtml(mName)}">
            <span class="chip-dot" style="background:${info.color}"></span>
            ${escapeHtml(info.code)} (${count})
          </button>
        `;
      }),
    ];

    els.moduleChips.innerHTML = chips.join("");
  }

  // Filter & Sort
  function getFilteredTasks() {
    const now = Date.now();
    const q = searchQuery.trim().toLowerCase();

    return tasks
      .filter((t) => {
        if (selectedModule !== "ALL" && t.module !== selectedModule) return false;
        if (categoryFilter !== "ALL" && t.category !== categoryFilter) return false;
        if (statusFilter === "open" && t.done) return false;
        if (statusFilter === "done" && !t.done) return false;
        if (statusFilter === "urgent") {
          if (t.done || !t.due) return false;
          const hours = (new Date(t.due).getTime() - now) / 3600000;
          if (hours >= 72) return false;
        }
        if (q) {
          const mod = getModuleInfo(t.module);
          const hay = `${t.title} ${t.module} ${mod.code} ${t.category} ${t.notes || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const timeA = a.due ? new Date(a.due).getTime() : Number.MAX_SAFE_INTEGER;
        const timeB = b.due ? new Date(b.due).getTime() : Number.MAX_SAFE_INTEGER;

        if (sortMode === "dueAsc") {
          const rankA = getUrgency(a, now).rank;
          const rankB = getUrgency(b, now).rank;
          if (rankA !== rankB) return rankA - rankB;
          if (timeA !== timeB) return timeA - timeB;
          return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        }
        if (sortMode === "dueDesc") {
          return timeB - timeA;
        }
        return a.module.localeCompare(b.module, "de") || timeA - timeB;
      });
  }

  function renderList() {
    const now = Date.now();
    const filtered = getFilteredTasks();

    const headingMap = {
      open: "Offene Einträge & Neuigkeiten",
      urgent: "Dringende Fristen (< 3 Tage)",
      all: "Alle Einträge",
      done: "Erledigte & gelesene Einträge",
    };
    const catSuffix = categoryFilter !== "ALL" ? ` · ${categoryFilter}` : "";
    els.listHeading.textContent = (headingMap[statusFilter] || "Einträge") + catSuffix;
    els.resultCount.textContent = `${filtered.length} ${filtered.length === 1 ? "Eintrag" : "Einträge"}`;

    if (filtered.length === 0) {
      els.deadlinesList.innerHTML = "";
      els.emptyState.classList.remove("hidden");
      return;
    }

    els.emptyState.classList.add("hidden");
    els.deadlinesList.innerHTML = filtered
      .map((t) => {
        const urg = getUrgency(t, now);
        const mod = getModuleInfo(t.module);
        const cat = CATEGORIES[t.category] || CATEGORIES.Abgabe;
        const isNewsOnly = t.category === "Ankündigung" && !t.due;

        let primaryTimeText = "";
        let secondaryTimeText = "";
        if (t.done) {
          primaryTimeText = t.category === "Ankündigung" ? "Gelesen ✓" : "Erledigt ✓";
          secondaryTimeText = t.due ? formatDueDate(t.due) : formatDueDate(t.createdAt);
        } else if (isNewsOnly) {
          primaryTimeText = `📢 ${formatRelativePast(t.createdAt, now)}`;
          secondaryTimeText = formatDueDate(t.createdAt);
        } else if (t.due) {
          primaryTimeText = formatCountdown(t.due, now);
          secondaryTimeText = formatDueDate(t.due);
        } else {
          primaryTimeText = "Ohne festes Datum";
          secondaryTimeText = "";
        }

        const toggleLabel = t.done
          ? t.category === "Ankündigung"
            ? "✅ Gelesen"
            : "✅ Erledigt"
          : t.category === "Ankündigung"
          ? "⬜ Als gelesen markieren"
          : "⬜ Als erledigt markieren";

        return `
          <article class="deadline-card level-${urg.level}" data-id="${escapeHtml(t.id)}">
            <div class="card-top">
              <div class="card-tags">
                <span class="module-tag" title="${escapeHtml(mod.name)}">
                  <span class="chip-dot" style="background:${mod.color}"></span>
                  ${escapeHtml(mod.code)}
                </span>
                <span class="category-tag">${cat.icon} ${escapeHtml(cat.label)}</span>
              </div>
              <span class="urgency-badge badge-${urg.level}">${urg.label}</span>
            </div>

            <div>
              <h4 class="card-title">${escapeHtml(t.title)}</h4>
              ${t.notes ? `<p class="card-notes">${escapeHtml(t.notes)}</p>` : ""}
            </div>

            <div class="card-countdown-box">
              <span class="card-countdown-time" ${t.due && !t.done ? `data-countdown-id="${escapeHtml(t.id)}"` : ""}>${primaryTimeText}</span>
              <span class="card-due-exact">${secondaryTimeText}</span>
            </div>

            <div class="card-actions">
              <button class="check-toggle" data-action="toggle" data-id="${escapeHtml(t.id)}">
                ${toggleLabel}
              </button>
              <div class="card-action-btns">
                <button class="btn-mini" data-action="edit" data-id="${escapeHtml(t.id)}">Bearbeiten</button>
                <button class="btn-mini danger" data-action="delete" data-id="${escapeHtml(t.id)}">Löschen</button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function tickCountdowns() {
    renderOverview();
    const now = Date.now();
    document.querySelectorAll("[data-countdown-id]").forEach((el) => {
      const id = el.getAttribute("data-countdown-id");
      const task = tasks.find((t) => t.id === id);
      if (task && !task.done && task.due) {
        el.textContent = formatCountdown(task.due, now);
      }
    });
  }

  function renderAll() {
    renderOverview();
    renderModuleChips();
    renderList();
  }

  // Modals
  function openModal(id) {
    document.getElementById(id).classList.remove("hidden");
  }

  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
  }

  function updateDueFieldRequirement() {
    const isNews = els.taskCategory.value === "Ankündigung";
    els.taskDue.required = !isNews;
    els.taskDueLabel.textContent = isNews ? "Frist / Termin (optional bei Ankündigung)" : "Frist / Termin *";
  }

  function openNewTaskModal() {
    els.taskModalTitle.textContent = "Neuer Eintrag";
    els.taskForm.reset();
    els.taskId.value = "";
    els.taskCategory.value = "Abgabe";
    els.taskDue.value = toDatetimeLocalValue(hoursFromNow(48));
    updateDueFieldRequirement();
    openModal("taskModal");
    els.taskTitle.focus();
  }

  function openEditTaskModal(id) {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;
    els.taskModalTitle.textContent = "Eintrag bearbeiten";
    els.taskId.value = task.id;
    els.taskTitle.value = task.title;
    els.taskModule.value = task.module;
    els.taskCategory.value = task.category || "Abgabe";
    els.taskDue.value = task.due ? toDatetimeLocalValue(task.due) : "";
    els.taskNotes.value = task.notes || "";
    updateDueFieldRequirement();
    openModal("taskModal");
  }

  // ICS Parser (Stud.IP .ics files)
  function parseIcsDate(val) {
    const clean = val.trim();
    const m = clean.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
    if (!m) return null;
    const [, y, mo, d, h = "23", mi = "59", s = "00", z] = m;
    if (z === "Z") {
      return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)).toISOString();
    }
    return new Date(+y, +mo - 1, +d, +h, +mi, +s).toISOString();
  }

  function importIcsText(text) {
    const unfolded = text.replace(/\r?\n[ \t]/g, "");
    const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
    let added = 0;

    blocks.forEach((block, idx) => {
      const endIdx = block.indexOf("END:VEVENT");
      const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
      const lines = body.split(/\r?\n/);

      let summary = "";
      let dt = "";
      let desc = "";
      let category = "";
      let uid = "";

      lines.forEach((line) => {
        if (line.startsWith("UID")) uid = line.split(":").slice(1).join(":").trim();
        if (line.startsWith("SUMMARY")) summary = line.split(":").slice(1).join(":").trim();
        if (line.startsWith("DTEND") || (!dt && line.startsWith("DTSTART"))) {
          dt = line.split(":").slice(1).join(":").trim();
        }
        if (line.startsWith("DESCRIPTION")) desc = line.split(":").slice(1).join(":").replace(/\\n/g, " ").trim();
        if (line.startsWith("CATEGORIES")) category = line.split(":").slice(1).join(":").trim();
      });

      const dueIso = dt ? parseIcsDate(dt) : null;
      if (summary && dueIso) {
        const importId = uid ? `ics-${uid}` : `ics-${Date.now()}-${idx}`;
        const exists = tasks.some((t) => t.id === importId || (t.title === summary && t.due === dueIso));
        if (exists) return;

        const combined = `${summary} ${category} ${desc}`;
        tasks.push({
          id: importId,
          title: summary,
          module: matchModuleFromText(combined),
          category: detectCategoryFromText(combined),
          due: dueIso,
          createdAt: new Date().toISOString(),
          notes: desc.slice(0, 220),
          done: false,
        });
        added++;
      }
    });

    if (added > 0) {
      saveTasks();
      renderAll();
      closeModal("icsModal");
      showToast(`${added} Stud.IP-Termin(e) importiert!`);
    } else {
      showToast("Keine neuen gültigen Termine in der .ics-Datei gefunden.");
    }
  }

  function handleIcsFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => importIcsText(String(e.target.result || ""));
    reader.readAsText(file);
  }

  // Theme
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    const theme = saved || "light";
    document.documentElement.setAttribute("data-theme", theme);
    els.btnTheme.textContent = theme === "dark" ? "☀️" : "🌙";
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_KEY, next);
    els.btnTheme.textContent = next === "dark" ? "☀️" : "🌙";
  }

  // Event Listeners
  els.btnNewTask.addEventListener("click", openNewTaskModal);
  els.btnIcsModal.addEventListener("click", () => openModal("icsModal"));
  els.btnTheme.addEventListener("click", toggleTheme);
  els.taskCategory.addEventListener("change", updateDueFieldRequirement);

  if (els.kpiNewsCard) {
    els.kpiNewsCard.addEventListener("click", () => {
      categoryFilter = categoryFilter === "Ankündigung" ? "ALL" : "Ankündigung";
      els.categoryFilter.value = categoryFilter;
      statusFilter = "open";
      els.statusFilter.value = statusFilter;
      renderList();
    });
  }

  els.btnResetDemo.addEventListener("click", () => {
    tasks = createDemoTasks();
    selectedModule = "ALL";
    categoryFilter = "ALL";
    els.categoryFilter.value = "ALL";
    saveTasks();
    renderAll();
    showToast("Beispieldaten wiederhergestellt.");
  });

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close")));
  });

  [els.taskModal, els.icsModal].forEach((modal) => {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.add("hidden");
    });
  });

  els.searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderList();
  });

  els.categoryFilter.addEventListener("change", (e) => {
    categoryFilter = e.target.value;
    renderList();
  });

  els.statusFilter.addEventListener("change", (e) => {
    statusFilter = e.target.value;
    renderList();
  });

  els.sortSelect.addEventListener("change", (e) => {
    sortMode = e.target.value;
    renderList();
  });

  els.moduleChips.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    selectedModule = chip.getAttribute("data-module");
    renderModuleChips();
    renderList();
  });

  els.deadlinesList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    const id = btn.getAttribute("data-id");

    if (action === "toggle") {
      const t = tasks.find((x) => x.id === id);
      if (t) {
        t.done = !t.done;
        persistDoneState(t.id, t.done);
        saveTasks();
        renderAll();
        showToast(t.done ? "Abgehakt!" : "Wieder als offen markiert.");
      }
    } else if (action === "edit") {
      openEditTaskModal(id);
    } else if (action === "delete") {
      tasks = tasks.filter((x) => x.id !== id);
      saveTasks();
      renderAll();
      showToast("Eintrag gelöscht.");
    }
  });

  els.taskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = els.taskId.value;
    const dueVal = els.taskDue.value;
    const payload = {
      id: id || `task-${Date.now()}`,
      title: els.taskTitle.value.trim(),
      module: els.taskModule.value.trim(),
      category: els.taskCategory.value,
      due: dueVal ? new Date(dueVal).toISOString() : "",
      createdAt: new Date().toISOString(),
      notes: els.taskNotes.value.trim(),
      done: false,
    };

    if (id) {
      const existing = tasks.find((t) => t.id === id);
      if (existing) {
        payload.done = existing.done;
        payload.createdAt = existing.createdAt || payload.createdAt;
        Object.assign(existing, payload);
      }
      showToast("Eintrag aktualisiert.");
    } else {
      tasks.push(payload);
      showToast("Neuer Eintrag gespeichert!");
    }

    saveTasks();
    closeModal("taskModal");
    renderAll();
  });

  // ICS Dropzone
  els.icsDropzone.addEventListener("click", () => els.icsFileInput.click());
  els.icsFileInput.addEventListener("change", (e) => {
    handleIcsFile(e.target.files[0]);
    e.target.value = "";
  });
  els.icsDropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    els.icsDropzone.classList.add("dragover");
  });
  els.icsDropzone.addEventListener("dragleave", () => {
    els.icsDropzone.classList.remove("dragover");
  });
  els.icsDropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    els.icsDropzone.classList.remove("dragover");
    handleIcsFile(e.dataTransfer.files[0]);
  });

  // Live Sync from data/items.json (updated by GitHub Actions)
  function loadDoneMap() {
    try {
      return JSON.parse(localStorage.getItem(DONE_STATE_KEY) || "{}");
    } catch (_) {
      return {};
    }
  }

  function saveDoneMap(map) {
    localStorage.setItem(DONE_STATE_KEY, JSON.stringify(map));
  }

  function persistDoneState(id, isDone) {
    const map = loadDoneMap();
    map[id] = Boolean(isDone);
    saveDoneMap(map);
  }

  async function syncFromLiveFeed(silent = true) {
    try {
      const resp = await fetch(`./data/items.json?t=${Date.now()}`, { cache: "no-store" });
      if (!resp.ok) return;
      const doc = await resp.json();
      if (!doc || doc.mode !== "live" || !Array.isArray(doc.items)) return;

      const doneMap = loadDoneMap();
      const manualTasks = tasks.filter((t) => String(t.id).startsWith("task-") || String(t.id).startsWith("ics-"));
      const liveTasks = doc.items.map((it) => ({
        ...it,
        done: Object.prototype.hasOwnProperty.call(doneMap, it.id) ? Boolean(doneMap[it.id]) : Boolean(it.done),
      }));

      tasks = [...liveTasks, ...manualTasks];
      saveTasks();
      renderAll();

      if (els.dataModePill) {
        const timeStr = doc.updatedAt
          ? new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" }).format(new Date(doc.updatedAt))
          : "Live";
        els.dataModePill.classList.add("live");
        els.dataModePill.title = `Automatisch synchronisiert aus Stud.IP (${doc.updatedAt || "Live"})`;
        els.dataModePill.innerHTML = `<span class="dot"></span> Stud.IP Live · ${timeStr}`;
      }
      if (!silent) showToast("Stud.IP-Daten aktualisiert!");
    } catch (_) {
      // Lokaler file://-Modus oder offline – bleibt einfach bei lokalen Daten
    }
  }

  // Init
  initTheme();
  renderAll();
  syncFromLiveFeed(true);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncFromLiveFeed(true);
  });
  setInterval(tickCountdowns, 1000);
})();
