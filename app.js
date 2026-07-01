/* ============================================================
   TaskFlow — vanilla JS task manager
   ============================================================ */

const COLUMNS = [
  { id: "todo", name: "To Do" },
  { id: "progress", name: "In Progress" },
  { id: "review", name: "Review" },
  { id: "done", name: "Done" },
];

const PRIORITY = { high: "High", medium: "Medium", low: "Low" };
const STORAGE_KEY = "taskflow.tasks.v1";
const THEME_KEY = "taskflow.theme";

/* ---------- State ---------- */
let tasks = [];
let searchTerm = "";
let calDate = new Date();
let firedReminders = new Set();

/* ---------- Utilities ---------- */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}
function load() {
  try {
    tasks = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    tasks = [];
  }
  if (!tasks.length) seed();
}
function seed() {
  const today = new Date();
  const d = (offset) => {
    const t = new Date(today);
    t.setDate(t.getDate() + offset);
    return t.toISOString().slice(0, 10);
  };
  tasks = [
    { id: uid(), title: "Design onboarding flow", desc: "Wireframe the new user welcome screens and empty states.", status: "todo", priority: "high", due: d(2), reminder: "", tags: ["design", "ux"], created: Date.now() },
    { id: uid(), title: "Set up analytics dashboard", desc: "Integrate charts for weekly active users.", status: "todo", priority: "medium", due: d(5), reminder: "", tags: ["data"], created: Date.now() },
    { id: uid(), title: "Refactor auth service", desc: "Split session handling into its own module.", status: "progress", priority: "high", due: d(-1), reminder: "", tags: ["backend"], created: Date.now() },
    { id: uid(), title: "Write API documentation", desc: "Document all v2 endpoints with examples.", status: "progress", priority: "low", due: d(7), reminder: "", tags: ["docs"], created: Date.now() },
    { id: uid(), title: "Review pull request #482", desc: "Check the new caching layer implementation.", status: "review", priority: "medium", due: d(1), reminder: "", tags: ["review"], created: Date.now() },
    { id: uid(), title: "Launch landing page", desc: "Ship the marketing site to production.", status: "done", priority: "high", due: d(-3), reminder: "", tags: ["marketing"], created: Date.now() },
  ];
  save();
}

function fmtDate(str) {
  if (!str) return "";
  const d = new Date(str + "T00:00:00");
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
function dueState(str) {
  if (!str) return "";
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(str + "T00:00:00");
  const diff = (d - today) / 86400000;
  if (diff < 0) return "overdue";
  if (diff <= 2) return "soon";
  return "";
}

/* ---------- Toast ---------- */
let toastTimer;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => (el.hidden = true), 250);
  }, 2400);
}

/* ---------- Board Rendering ---------- */
function filtered() {
  if (!searchTerm) return tasks;
  const q = searchTerm.toLowerCase();
  return tasks.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.desc.toLowerCase().includes(q) ||
      t.tags.some((tag) => tag.toLowerCase().includes(q))
  );
}

function renderBoard() {
  const board = $("#board");
  const list = filtered();
  board.innerHTML = "";

  COLUMNS.forEach((col) => {
    const colTasks = list.filter((t) => t.status === col.id);
    const column = document.createElement("div");
    column.className = "column";
    column.innerHTML = `
      <div class="column-head">
        <span class="status-dot ${col.id}"></span>
        ${col.name}
        <span class="count">${colTasks.length}</span>
      </div>
      <div class="column-body" data-status="${col.id}"></div>
      <button class="add-card" data-status="${col.id}">
        <svg viewBox="0 0 24 24" class="ic" style="width:16px;height:16px"><path d="M12 5v14M5 12h14"/></svg>
        Add a task
      </button>`;
    const body = column.querySelector(".column-body");

    if (!colTasks.length) {
      body.innerHTML = `<p class="empty">No tasks</p>`;
    } else {
      colTasks.forEach((t) => body.appendChild(cardEl(t)));
    }
    board.appendChild(column);
  });

  wireDnD();
  $("#boardSummary").textContent = `${tasks.length} task${tasks.length === 1 ? "" : "s"} · ${tasks.filter((t) => t.status === "done").length} done`;
}

function cardEl(t) {
  const card = document.createElement("div");
  card.className = "card";
  card.draggable = true;
  card.dataset.id = t.id;

  const ds = dueState(t.due);
  const tags = t.tags.length ? `<div class="card-tags">${t.tags.map((tg) => `<span class="tag">${escapeHtml(tg)}</span>`).join("")}</div>` : "";
  const due = t.due ? `<span class="due ${ds}"><svg viewBox="0 0 24 24" class="ic"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>${fmtDate(t.due)}</span>` : "";
  const rem = t.reminder ? `<span class="reminder-flag"><svg viewBox="0 0 24 24" class="ic"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/></svg></span>` : "";
  const desc = t.desc ? `<p class="card-desc">${escapeHtml(t.desc)}</p>` : "";

  card.innerHTML = `
    <div class="card-priority ${t.priority}"></div>
    <div class="card-title">${escapeHtml(t.title)}</div>
    ${desc}
    ${tags}
    <div class="card-meta">${due}${rem}</div>`;

  card.addEventListener("click", () => openModal(t.id));
  return card;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- Drag and Drop ---------- */
let dragId = null;
function wireDnD() {
  $$(".card").forEach((card) => {
    card.addEventListener("dragstart", (e) => {
      dragId = card.dataset.id;
      card.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
    });
    card.addEventListener("dragend", () => {
      dragId = null;
      card.classList.remove("dragging");
      $$(".column-body").forEach((b) => b.classList.remove("drag-over"));
    });
  });

  $$(".column-body").forEach((body) => {
    body.addEventListener("dragover", (e) => {
      e.preventDefault();
      body.classList.add("drag-over");
      const after = getDragAfter(body, e.clientY);
      const dragging = $(".card.dragging");
      if (!dragging) return;
      if (after == null) body.appendChild(dragging);
      else body.insertBefore(dragging, after);
    });
    body.addEventListener("dragleave", (e) => {
      if (!body.contains(e.relatedTarget)) body.classList.remove("drag-over");
    });
    body.addEventListener("drop", (e) => {
      e.preventDefault();
      body.classList.remove("drag-over");
      if (!dragId) return;
      const task = tasks.find((t) => t.id === dragId);
      const newStatus = body.dataset.status;
      // determine new order based on DOM
      const ids = [...body.querySelectorAll(".card")].map((c) => c.dataset.id);
      if (task) {
        const changed = task.status !== newStatus;
        task.status = newStatus;
        reorderWithin(newStatus, ids);
        save();
        renderBoard();
        if (changed) toast(`Moved to ${COLUMNS.find((c) => c.id === newStatus).name}`);
      }
    });
  });
}

function reorderWithin(status, orderedIds) {
  const others = tasks.filter((t) => t.status !== status);
  const inCol = orderedIds.map((id) => tasks.find((t) => t.id === id)).filter(Boolean);
  tasks = [...others, ...inCol];
}

function getDragAfter(container, y) {
  const els = [...container.querySelectorAll(".card:not(.dragging)")];
  return els.reduce(
    (closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) return { offset, element: child };
      return closest;
    },
    { offset: -Infinity, element: null }
  ).element;
}

/* ---------- Modal ---------- */
function openModal(id, presetStatus) {
  const overlay = $("#modalOverlay");
  const form = $("#taskForm");
  form.reset();
  $("#deleteTask").hidden = !id;

  if (id) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    $("#modalTitle").textContent = "Edit Task";
    $("#taskId").value = t.id;
    $("#taskTitle").value = t.title;
    $("#taskDesc").value = t.desc;
    $("#taskStatus").value = t.status;
    $("#taskPriority").value = t.priority;
    $("#taskDue").value = t.due || "";
    $("#taskReminder").value = t.reminder || "";
    $("#taskTags").value = t.tags.join(", ");
  } else {
    $("#modalTitle").textContent = "New Task";
    $("#taskId").value = "";
    $("#taskStatus").value = presetStatus || "todo";
  }
  overlay.hidden = false;
  setTimeout(() => $("#taskTitle").focus(), 50);
}

function closeModal() {
  $("#modalOverlay").hidden = true;
}

function submitTask(e) {
  e.preventDefault();
  const id = $("#taskId").value;
  const data = {
    title: $("#taskTitle").value.trim(),
    desc: $("#taskDesc").value.trim(),
    status: $("#taskStatus").value,
    priority: $("#taskPriority").value,
    due: $("#taskDue").value,
    reminder: $("#taskReminder").value,
    tags: $("#taskTags").value.split(",").map((s) => s.trim()).filter(Boolean),
  };
  if (!data.title) return;

  if (id) {
    const t = tasks.find((x) => x.id === id);
    Object.assign(t, data);
    toast("Task updated");
  } else {
    tasks.push({ id: uid(), created: Date.now(), ...data });
    toast("Task created");
  }
  save();
  closeModal();
  refreshAll();
}

function deleteTask() {
  const id = $("#taskId").value;
  if (!id) return;
  tasks = tasks.filter((t) => t.id !== id);
  save();
  closeModal();
  refreshAll();
  toast("Task deleted");
}

/* ---------- Calendar ---------- */
function renderCalendar() {
  const cal = $("#calendar");
  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  $("#calTitle").textContent = calDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const first = new Date(year, month, 1);
  const startDay = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevDays = new Date(year, month, 0).getDate();
  const todayStr = new Date().toISOString().slice(0, 10);

  const dows = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  let html = `<div class="cal-grid">${dows.map((d) => `<div class="cal-dow">${d}</div>`).join("")}`;

  const cells = [];
  for (let i = startDay - 1; i >= 0; i--) cells.push({ day: prevDays - i, other: true, month: month - 1 });
  for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, other: false, month });
  while (cells.length % 7 !== 0) cells.push({ day: cells.length - (startDay + daysInMonth) + 1, other: true, month: month + 1 });

  const priColor = { high: "var(--p-high)", medium: "var(--p-medium)", low: "var(--p-low)" };

  cells.forEach((c) => {
    const cellDate = new Date(year, c.month, c.day);
    const iso = cellDate.toISOString().slice(0, 10);
    const dayTasks = tasks.filter((t) => t.due === iso);
    const isToday = iso === todayStr;
    const shown = dayTasks.slice(0, 3);
    const more = dayTasks.length - shown.length;
    html += `<div class="cal-cell ${c.other ? "other" : ""} ${isToday ? "today" : ""}">
      <span class="cal-date">${c.day}</span>
      ${shown.map((t) => `<div class="cal-task" data-id="${t.id}" style="background:${priColor[t.priority]}">${escapeHtml(t.title)}</div>`).join("")}
      ${more > 0 ? `<span class="cal-more">+${more} more</span>` : ""}
    </div>`;
  });

  html += `</div>`;
  cal.innerHTML = html;
  cal.querySelectorAll(".cal-task").forEach((el) => el.addEventListener("click", () => openModal(el.dataset.id)));
}

/* ---------- Analytics ---------- */
function renderAnalytics() {
  const total = tasks.length;
  const done = tasks.filter((t) => t.status === "done").length;
  const overdue = tasks.filter((t) => t.due && dueState(t.due) === "overdue" && t.status !== "done").length;
  const rate = total ? Math.round((done / total) * 100) : 0;

  $("#stats").innerHTML = `
    ${statCard("Total Tasks", total, "across all columns")}
    ${statCard("Completed", done, rate + "% completion rate")}
    ${statCard("In Progress", tasks.filter((t) => t.status === "progress").length, "actively being worked")}
    ${statCard("Overdue", overdue, "need attention", overdue > 0)}`;

  const statusCounts = COLUMNS.map((c) => ({ label: c.name, value: tasks.filter((t) => t.status === c.id).length, color: statusColor(c.id) }));
  drawBar($("#statusChart"), statusCounts);

  const priData = [
    { label: "High", value: tasks.filter((t) => t.priority === "high").length, color: cssVar("--p-high") },
    { label: "Medium", value: tasks.filter((t) => t.priority === "medium").length, color: cssVar("--p-medium") },
    { label: "Low", value: tasks.filter((t) => t.priority === "low").length, color: cssVar("--p-low") },
  ];
  drawDonut($("#priorityChart"), priData);
}

function statCard(label, value, sub, danger) {
  return `<div class="stat-card">
    <div class="label">${label}</div>
    <div class="value" ${danger ? 'style="color:var(--danger)"' : ""}>${value}</div>
    <div class="sub">${sub}</div>
  </div>`;
}

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
function statusColor(id) {
  return cssVar("--s-" + id);
}

/* ---------- Canvas Charts ---------- */
function drawBar(canvas, data) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const pad = 34;
  const max = Math.max(1, ...data.map((d) => d.value));
  const chartH = H - pad * 2;
  const barW = (W - pad * 2) / data.length * 0.55;
  const gap = (W - pad * 2) / data.length;
  const muted = cssVar("--text-muted");

  // axis
  ctx.strokeStyle = cssVar("--border");
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, H - pad);
  ctx.lineTo(W - pad + 6, H - pad);
  ctx.stroke();

  data.forEach((d, i) => {
    const x = pad + gap * i + (gap - barW) / 2;
    const h = (d.value / max) * chartH;
    const y = H - pad - h;
    ctx.fillStyle = d.color || cssVar("--brand");
    roundRect(ctx, x, y, barW, h, 5);
    ctx.fill();
    ctx.fillStyle = cssVar("--text");
    ctx.font = "600 13px " + fontFamily();
    ctx.textAlign = "center";
    ctx.fillText(d.value, x + barW / 2, y - 8);
    ctx.fillStyle = muted;
    ctx.font = "500 11px " + fontFamily();
    ctx.fillText(d.label, x + barW / 2, H - pad + 16);
  });
}

function drawDonut(canvas, data) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const cx = W / 2 - 30, cy = H / 2, r = Math.min(W, H) / 2 - 24, inner = r * 0.58;
  const total = data.reduce((s, d) => s + d.value, 0);

  if (total === 0) {
    ctx.fillStyle = cssVar("--text-muted");
    ctx.font = "500 13px " + fontFamily();
    ctx.textAlign = "center";
    ctx.fillText("No data", cx, cy);
    return;
  }

  let start = -Math.PI / 2;
  data.forEach((d) => {
    if (d.value === 0) return;
    const angle = (d.value / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, start + angle);
    ctx.closePath();
    ctx.fillStyle = d.color;
    ctx.fill();
    start += angle;
  });

  // inner hole
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";

  ctx.fillStyle = cssVar("--text");
  ctx.font = "800 24px " + fontFamily();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(total, cx, cy - 4);
  ctx.fillStyle = cssVar("--text-muted");
  ctx.font = "500 11px " + fontFamily();
  ctx.fillText("tasks", cx, cy + 14);
  ctx.textBaseline = "alphabetic";

  // legend
  let ly = cy - data.length * 11;
  data.forEach((d) => {
    const lx = cx + r + 16;
    ctx.fillStyle = d.color;
    roundRect(ctx, lx, ly, 12, 12, 3);
    ctx.fill();
    ctx.fillStyle = cssVar("--text");
    ctx.font = "500 12px " + fontFamily();
    ctx.textAlign = "left";
    ctx.fillText(`${d.label} (${d.value})`, lx + 18, ly + 10);
    ly += 24;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  if (h < 0) { y += h; h = -h; }
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function fontFamily() {
  return '"Segoe UI", system-ui, sans-serif';
}

/* ---------- Reminders ---------- */
function checkReminders() {
  const now = Date.now();
  let due = 0;
  tasks.forEach((t) => {
    if (!t.reminder) return;
    const rt = new Date(t.reminder).getTime();
    if (rt <= now && t.status !== "done") {
      due++;
      if (!firedReminders.has(t.id)) {
        firedReminders.add(t.id);
        toast(`⏰ Reminder: ${t.title}`);
        notify(t.title);
      }
    }
  });
  const badge = $("#reminderCount");
  if (due > 0) { badge.hidden = false; badge.textContent = due; }
  else badge.hidden = true;
}

function notify(title) {
  if (!("Notification" in window)) return;
  if (Notification.permission === "granted") {
    new Notification("TaskFlow Reminder", { body: title });
  }
}

/* ---------- Views ---------- */
function switchView(view) {
  $$(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.view === view));
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + view));
  if (view === "calendar") renderCalendar();
  if (view === "analytics") renderAnalytics();
  closeSidebar();
}

function refreshAll() {
  renderBoard();
  if ($("#view-calendar").classList.contains("active")) renderCalendar();
  if ($("#view-analytics").classList.contains("active")) renderAnalytics();
  checkReminders();
}

/* ---------- Theme ---------- */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
  if ($("#view-analytics").classList.contains("active")) renderAnalytics();
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  applyTheme(cur);
}

/* ---------- Sidebar (mobile) ---------- */
function openSidebar() {
  $("#sidebar").classList.add("open");
  document.body.insertAdjacentHTML("beforeend", '<div class="overlay-scrim show" id="scrim"></div>');
  $("#scrim").addEventListener("click", closeSidebar);
}
function closeSidebar() {
  $("#sidebar").classList.remove("open");
  $("#scrim")?.remove();
}

/* ---------- Init ---------- */
function init() {
  applyTheme(localStorage.getItem(THEME_KEY) || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  load();
  renderBoard();

  // Nav
  $$(".nav-item").forEach((n) => n.addEventListener("click", () => switchView(n.dataset.view)));

  // Topbar
  $("#addTaskBtn").addEventListener("click", () => openModal());
  $("#themeToggle").addEventListener("click", toggleTheme);
  $("#menuToggle").addEventListener("click", openSidebar);
  $("#search").addEventListener("input", (e) => { searchTerm = e.target.value; renderBoard(); });
  $("#reminderBell").addEventListener("click", () => {
    if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
    switchView("board");
    const upcoming = tasks.filter((t) => t.reminder && t.status !== "done").length;
    toast(upcoming ? `${upcoming} task(s) have reminders set` : "No reminders set");
  });

  // Board add-card buttons (delegated)
  $("#board").addEventListener("click", (e) => {
    const btn = e.target.closest(".add-card");
    if (btn) openModal(null, btn.dataset.status);
  });

  // Modal
  $("#taskForm").addEventListener("submit", submitTask);
  $("#modalClose").addEventListener("click", closeModal);
  $("#cancelTask").addEventListener("click", closeModal);
  $("#deleteTask").addEventListener("click", deleteTask);
  $("#modalOverlay").addEventListener("click", (e) => { if (e.target.id === "modalOverlay") closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  // Calendar nav
  $("#calPrev").addEventListener("click", () => { calDate.setMonth(calDate.getMonth() - 1); renderCalendar(); });
  $("#calNext").addEventListener("click", () => { calDate.setMonth(calDate.getMonth() + 1); renderCalendar(); });
  $("#calToday").addEventListener("click", () => { calDate = new Date(); renderCalendar(); });

  // Clear data
  $("#clearAll").addEventListener("click", () => {
    if (confirm("Delete all tasks? This cannot be undone.")) {
      tasks = [];
      firedReminders.clear();
      save();
      refreshAll();
      toast("All data cleared");
    }
  });

  // Reminder polling
  checkReminders();
  setInterval(checkReminders, 30000);

  // Redraw charts on resize
  window.addEventListener("resize", () => {
    if ($("#view-analytics").classList.contains("active")) renderAnalytics();
  });
}

document.addEventListener("DOMContentLoaded", init);
