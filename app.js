// The hash selects a view. Dialogs and filters update the same in-memory planner.
const D = StudyData;
const $ = selector => document.querySelector(selector);
const labels = { dashboard: "Dashboard", tasks: "My Tasks", calendar: "Calendar", analytics: "Analytics", settings: "Settings" };
const view = $('#view');
const taskDialog = $('#task-dialog');
const courseDialog = $('#course-dialog');
const removeDialog = $('#remove-dialog');
const taskForm = $('#task-form');
const courseForm = $('#course-form');
const removeForm = $('#remove-form');
const status = $('#status');
const systemTheme = window.matchMedia?.('(prefers-color-scheme: dark)');
const addCourseOption = ':add-course';
const filter = { course: '*', deadline: '*', priority: '*', status: '*', sort: 'deadline' };
let calendarDay = D.day();
let calendarMode = 'month';
let reportDay = D.day();
let reportMode = 'week';
let editingTask;
let editingCourse;
let removingCourse;
let state;
let route;
let pickerHsv;
try {
  const loaded = D.load(localStorage);
  state = loaded.state;
  if (loaded.migrated) save();
} catch {
  state = D.migrate();
  $('#storage-warning').hidden = false;
}

function save() {
  try {
    localStorage.setItem(D.key, JSON.stringify(state));
    $('#storage-warning').hidden = true;
  } catch {
    $('#storage-warning').hidden = false;
  }
}

// Values inserted into markup can include names typed by the user.
function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function courseFor(id) {
  return state.courses.find(course => course.id === id) ?? D.uncategorized;
}

function courseStyle(course) {
  return '--course:' + (/^#[a-f0-9]{6}$/i.test(course.color) ? course.color : D.uncategorized.color);
}

function courseBadge(id) {
  const course = courseFor(id);
  return `<span class="badge" style="${courseStyle(course)}"><span class="dot"></span>${escape(course.id ? course.name : t("Uncategorized"))}</span>`;
}

function options(items, selected) {
  return items.map(([value, label]) => `<option value="${escape(value)}"${value === selected ? ' selected' : ''}>${escape(label)}</option>`).join('');
}

function courseChoices() {
  return [D.uncategorized, ...state.courses].map(course => [course.id, course.id ? course.name : t("Uncategorized")]);
}

function pageHeading(title, subtitle, action = '') {
  return `<header class="page-heading"><div><p class="eyebrow">${subtitle}</p><h1 tabindex="-1">${title}</h1></div>${action}</header>`;
}

const addButton = () => `<button class="primary desktop-add" data-action="add">${t("＋ Add Task")}</button>`;
const empty = message => `<p class="empty">${message}</p>`;
const dueOrder = (first, second) => (first.deadline || '9999-99-99').localeCompare(second.deadline || '9999-99-99');

function taskRows(tasks, message, today) {
  if (!tasks.length) return empty(message);
  return `<ul class="task-list">${tasks.map(task => `
    <li class="task-row" data-done="${task.done}">
      <label class="task-check"><input type="checkbox" data-toggle="${escape(task.id)}" ${task.done ? 'checked' : ''} aria-label="${escape(t(task.done ? "Reopen {name}" : "Complete {name}", { name: task.name }))}"></label>
      <button class="task-detail" data-action="edit" data-id="${escape(task.id)}">
        <strong>${escape(task.name)}</strong><span class="task-meta">${courseBadge(task.courseId)}
        <span>${task.deadline ? formatDate(task.deadline, { month: 'short', day: 'numeric', year: 'numeric' }) : t("No deadline")}</span>
        <span class="priority ${task.priority.toLowerCase().replaceAll(' ', '-')}">${t(task.priority)}</span>
        ${D.overdue(task, today) ? `<span class="overdue">${t("Overdue")}</span>` : ''}</span>
      </button>
    </li>`).join('')}</ul>`;
}

function card(title, body, extra = '') {
  return `<section class="card ${extra}"><h2>${title}</h2>${body}</section>`;
}

function trend(days) {
  const counts = D.completionCounts(state.tasks, days);
  if (!counts.some(Boolean)) return empty(t("No recorded completions in this period."));
  const peak = Math.max(...counts, 1);
  return `<div class="chart" style="--columns:${days.length}">${days.map((date, index) => `
    <div class="chart-column" aria-label="${t("{date}: {count} completed", { date: formatDate(date), count: counts[index] })}">
      <div class="chart-track"><div class="chart-bar" style="--height:${counts[index] / peak * 100}%"></div></div>
      <strong>${counts[index]}</strong><span>${formatDate(date, { weekday: 'short' })}</span>
    </div>`).join('')}</div>`;
}

function dashboard(today) {
  const tasks = state.tasks;
  const daily = D.report(tasks, today, today, today);
  const pending = tasks.filter(task => !task.done);
  const late = pending.filter(task => D.overdue(task, today)).sort(dueOrder);
  const upcoming = pending.filter(task => task.deadline > today).sort(dueOrder);
  return pageHeading(t("My Study Space"), formatDate(today, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), addButton()) +
    `<div class="bento">
      <section class="card progress-card"><div><h2>${t("Today's Progress")}</h2><p class="muted">${t("{done} of {total} tasks due today completed", { done: daily.completed, total: daily.due.length })}</p></div>
      <div class="ring" style="--value:${daily.rate ?? 0}%" role="img" aria-label="${daily.rate === null ? 'No tasks due today' : t("{rate}% complete", { rate: daily.rate })}"><span>${daily.rate === null ? '—' : daily.rate + '%'}</span></div></section>
      ${card(t("Pending Tasks"), `<strong class="metric">${pending.length}</strong><p class="muted">${t("{count} overdue", { count: late.length })}</p>`, 'pending-card')}
      ${card(t("Today's Tasks"), taskRows(daily.due, t("Nothing is due today."), today))}
      ${card(t("Upcoming Deadlines"), taskRows(upcoming, t("No upcoming deadlines."), today))}
      ${card(t("Overdue Tasks"), taskRows(late, t("You’re all caught up."), today))}
      ${card(t("This Week"), `<p class="muted">${t("Tasks by actual completion date")}</p>` + trend(D.week(today)))}
    </div>`;
}

function filterField(label, key, choices) {
  return `<label>${label}<select data-filter="${key}">${options(choices, filter[key])}</select></label>`;
}

function tasksPage(today) {
  const tasks = state.tasks.filter(task =>
    (filter.course === '*' || task.courseId === filter.course) &&
    (filter.priority === '*' || task.priority === filter.priority) &&
    (filter.status === '*' || (filter.status === 'done' ? task.done : filter.status === 'late' ? D.overdue(task, today) : !task.done)) &&
    (filter.deadline === '*' || (filter.deadline === 'none' ? !task.deadline :
      filter.deadline === 'today' ? task.deadline === today : filter.deadline === 'past' ? task.deadline && task.deadline < today : task.deadline > today)));
  const comparisons = {
    deadline: dueOrder,
    latest: (a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''),
    priority: (a, b) => D.priorities.indexOf(a.priority) - D.priorities.indexOf(b.priority),
    course: (a, b) => courseFor(a.courseId).name.localeCompare(courseFor(b.courseId).name),
    status: (a, b) => Number(a.done) - Number(b.done),
  };
  tasks.sort(comparisons[filter.sort]);
  return pageHeading(t("My Tasks"), t("{count} total tasks", { count: state.tasks.length }), addButton()) +
    `<section class="card"><div class="filters">
    ${filterField(t("Course"), 'course', [['*', t("All courses")], ...courseChoices(), [addCourseOption, t("＋ Add Course…")]])}
    ${filterField(t("Deadline"), 'deadline', [['*', t("Any deadline")], ['today', t("Due today")], ['future', t("Upcoming")], ['past', t("Past deadline")], ['none', t("No deadline")]])}
    ${filterField(t("Priority"), 'priority', [['*', t("All priorities")], ...D.priorities.map(value => [value, t(value)])])}
    ${filterField(t("Status"), 'status', [['*', t("All statuses")], ['pending', t("Pending")], ['done', t("Completed")], ['late', t("Overdue")]])}
    ${filterField(t("Sort by"), 'sort', [['deadline', t("Earliest deadline")], ['latest', t("Recently created")], ['priority', t("Highest priority")], ['course', t("Course name")], ['status', t("Pending first")]])}
    </div><p class="muted result-count">${t("{count} shown", { count: tasks.length })}</p>
    ${taskRows(tasks, state.tasks.length ? t("No tasks match these filters.") : t("Add a task to get started."), today)}</section>`;
}

function calendar(today) {
  const month = calendarDay.slice(0, 7);
  const start = D.monday(month + '-01');
  const date = D.fromDay(calendarDay);
  const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0, 12).getDate();
  const monthLast = month + '-' + monthEnd;
  const days = calendarMode === 'week' ? D.week(calendarDay) : [];
  if (calendarMode === 'month') {
    const end = D.shift(D.monday(monthLast), 6);
    for (let cursor = start; cursor <= end; cursor = D.shift(cursor, 1)) days.push(cursor);
  }
  const scheduled = new Map();
  for (const task of state.tasks) {
    if (!scheduled.has(task.deadline)) scheduled.set(task.deadline, []);
    scheduled.get(task.deadline).push(task);
  }
  const label = calendarMode === 'month' ? formatDate(calendarDay, { month: 'long', year: 'numeric' }) : periodLabel(days);
  return pageHeading(t("Calendar"), t("Plan around your deadlines")) + `
    <section class="card calendar-card">
      <div class="heading calendar-toolbar"><h2>${label}</h2><div class="control-group">
      <button data-action="cal-move" data-step="-1" aria-label="${t(calendarMode === "month" ? "Previous month" : "Previous week")}">‹</button>
      <button data-action="cal-today">${t("Today")}</button>
      <button data-action="cal-move" data-step="1" aria-label="${t(calendarMode === "month" ? "Next month" : "Next week")}">›</button>
      <label class="sr-only" for="cal-mode">${t("Calendar view")}</label>
      <select id="cal-mode">${options([['month', t("Month View")], ['week', t("Week View")]], calendarMode)}</select>
      <label class="sr-only" for="cal-jump">${t("Jump to a date")}</label><input id="cal-jump" type="date" min="0001-01-01" max="9999-12-31" value="${calendarDay}">
      </div></div>
      <div class="calendar-grid">
      ${D.week(calendarDay).map(date => `<span class="weekday">${formatDate(date, { weekday: "short" })}</span>`).join('')}
      ${days.map(value => {
        const items = scheduled.get(value) ?? [];
        return `<div class="calendar-cell ${value.slice(0, 7) !== month ? 'outside' : ''}">
          <button class="date-button" data-action="cal-day" data-date="${value}" aria-label="${t("{date}, {count} tasks", { date: formatDate(value, { dateStyle: "full" }), count: items.length })}" ${value === today ? 'aria-current="date"' : ''} aria-pressed="${value === calendarDay}">${Number(value.slice(-2))}</button>
          <div class="calendar-events">${items.slice(0, 2).map(task => `<button class="event" title="${escape(task.name)}" style="${courseStyle(courseFor(task.courseId))}" data-action="edit" data-id="${escape(task.id)}"><span class="dot"></span><span class="event-name">${escape(task.name)}</span></button>`).join('')}
          ${items.length > 2 ? `<span class="more">+${items.length - 2}</span>` : ''}</div></div>`;
      }).join('')}
      </div>
    </section>
    <section class="card day-panel"><div class="heading"><h2>${formatDate(calendarDay, { weekday: 'long', month: 'long', day: 'numeric' })}</h2><button class="primary" data-action="add" data-date="${calendarDay}">${t("＋ Add Task")}</button></div>
    ${taskRows(scheduled.get(calendarDay) ?? [], t("No tasks are due on this date."), today)}</section>`;
}

function periodLabel(days) {
  return formatDate(days[0]) + ' – ' + formatDate(days.at(-1), { month: 'short', day: 'numeric', year: 'numeric' });
}

function analytics(today) {
  const days = reportMode === 'week' ? D.week(reportDay) : [reportDay];
  const stats = D.report(state.tasks, days[0], days.at(-1), today);
  const counts = D.completionCounts(state.tasks, days);
  const courseRows = courseChoices().map(([id]) => {
    const tasks = stats.due.filter(task => task.courseId === id);
    if (!tasks.length) return '';
    const done = tasks.filter(task => task.done).length;
    return `<div class="breakdown-row" style="${courseStyle(courseFor(id))}">
      <div>${courseBadge(id)}<span>${t("{done} / {total} completed", { done, total: tasks.length })}</span></div>
      <div class="horizontal-track"><span style="width:${done / tasks.length * 100}%"></span></div>
    </div>`;
  }).join('');
  return pageHeading(t("Analytics"), t("Review your study progress")) +
    `<section class="card report-header"><div class="heading"><h2>${reportMode === 'week' ? periodLabel(days) : formatDate(reportDay, { dateStyle: 'full' })}</h2>
    <div class="control-group"><button data-action="report-move" data-step="-1" aria-label="${t("Previous reporting period")}">‹</button>
    <button data-action="report-today">${reportMode === 'week' ? t("This Week") : t("Today")}</button>
    <button data-action="report-move" data-step="1" aria-label="${t("Next reporting period")}">›</button>
    <label class="sr-only" for="report-mode">${t("Report type")}</label><select id="report-mode">${options([['day', t("Daily Overview")], ['week', t("Weekly Report")]], reportMode)}</select></div></div>
    <p class="muted">${t("The cards below show current statuses for tasks due in this period.")}</p></section>
    <div class="metrics">${[
      [t("Total Tasks"), stats.due.length], [t("Completed Tasks"), stats.completed], [t("Pending Tasks"), stats.pending],
      [t("Overdue Tasks"), stats.overdue], [t("Completion Rate"), stats.rate === null ? '—' : stats.rate + '%'],
    ].map(([title, value]) => card(title, `<strong class="metric">${value}</strong>`)).join('')}</div>
    <div class="bento report-grid">
      ${card(t("Daily Completed Tasks"), `<p class="muted">${t("{count} completed on recorded dates in this period", { count: counts.reduce((sum, count) => sum + count, 0) })}</p>` + trend(days))}
      ${card(t("Course Breakdown"), `<p class="muted">${t("Completion of tasks due in this period")}</p>` + (courseRows || empty(t("No course deadlines in this period."))))}
    </div>`;
}

function appearance() {
  const { color, mode, palette } = StudyTheme.preferences(state, systemTheme?.matches);
  const swatches = [...Object.entries(StudyTheme.palettes), ['custom', ['Custom']]].map(([id, [name, primary]]) => `
    <label class="theme-choice">
      <input type="radio" name="theme-color" value="${id}" ${id === color ? 'checked' : ''}>
      <span class="theme-swatch ${id === 'custom' ? 'custom-swatch' : ''}" ${primary ? `style="--swatch:${primary}"` : ''} aria-hidden="true"><span>✓</span></span>
      <span>${t(name)}</span>
    </label>`).join('');
  return `<section class="card appearance" aria-labelledby="appearance-title">
    <div class="heading"><h2 id="appearance-title">${t("Appearance")}</h2>
      <label class="display-mode">${t("Display mode")}<select id="appearance">${options(StudyTheme.modes.map(([id, label]) => [id, t(label)]), mode)}</select></label>
    </div>
    <fieldset class="theme-picker"><legend>${t("Theme color")}</legend><div class="theme-grid">${swatches}</div></fieldset>
    ${customPicker(color === 'custom')}
    <div class="theme-preview">
      <div class="heading"><h3>${t("Theme Preview")}</h3><span id="preview-theme" class="muted">${t(palette[0])}</span></div>
      <div class="preview-samples" aria-hidden="true">
        <span class="preview-nav">${t("Dashboard")}</span>
        <div class="preview-progress"><span>${t("Today's progress")}</span><span class="preview-track"><span></span></span></div>
        <span class="primary preview-button">${t("＋ Add Task")}</span>
        <label class="preview-checkbox"><input type="checkbox" checked tabindex="-1"> ${t("Completed")}</label>
      </div>
    </div>
  </section>`;
}

function customPicker(visible) {
  return `<section class="custom-picker" id="custom-picker" aria-labelledby="custom-picker-title" ${visible ? '' : 'hidden'}>
    <div class="heading"><h3 id="custom-picker-title">${t("Custom color")}</h3>
      <button type="button" id="reset-custom-color">${t("Reset to Default")}</button></div>
    <div class="picker-controls">
      <button type="button" class="color-plane" id="color-plane" aria-label="${t("Saturation and brightness")}" aria-describedby="color-plane-help">
        <span class="color-cursor" aria-hidden="true"></span>
      </button>
      <span id="color-plane-help" class="sr-only">${t("Use left and right for saturation, and up and down for brightness.")}</span>
      <label>${t("Hue")}<span class="hue-slider"><input type="range" id="color-hue" min="0" max="359" step="1"></span></label>
    </div>
    <div class="color-fields">
      <label>HEX<input type="text" id="color-hex" maxlength="7" spellcheck="false" autocomplete="off" aria-describedby="picker-error"></label>
      <div class="rgb-fields" role="group" aria-label="RGB">
        ${[t("Red"), t("Green"), t("Blue")].map((label, index) => `<label>${label}<input type="number" data-rgb="${index}" min="0" max="255" step="1" required aria-describedby="picker-error"></label>`).join('')}
      </div>
      <p id="picker-error" class="picker-error" role="status" hidden></p>
      <p class="muted"><span class="color-chip" aria-hidden="true"></span> <output id="color-value"></output></p>
    </div>
  </section>`;
}

function settings() {
  return pageHeading(t("Settings"), t("Customize your workspace")) +
    `<section class="card language-card"><div class="heading">
      <h2>${t("Language")}</h2>
      <label class="sr-only" for="language">${t("Language")}</label>
      <select id="language">${options(StudyI18n.languages, language())}</select>
    </div></section>` + appearance() +
    `<section class="card day-panel"><div class="heading"><h2>${t("Courses")}</h2><button class="primary" data-action="course-edit">${t("＋ Add Course")}</button></div>
    ${state.courses.length ? `<ul class="course-list">${state.courses.map(course => `<li>${courseBadge(course.id)}
      <span class="course-color">${escape(course.color.toUpperCase())}</span>
      <button data-action="course-edit" data-id="${escape(course.id)}" aria-label="${escape(t("Edit {name}", { name: course.name }))}">${t("Edit")}</button>
      <button class="danger" data-action="course-remove" data-id="${escape(course.id)}" aria-label="${escape(t("Delete {name}", { name: course.name }))}">${t("Delete")}</button></li>`).join('')}</ul>` : empty(t("Add a course to group your tasks."))}</section>`;
}

const language = () => StudyI18n.locale(state.language);
const t = (message, values) => StudyI18n.translate(language(), message, values);
const formatDate = (date, options) => D.format(date, options, language());

function localizeShell() {
  document.documentElement.lang = language();
  for (const node of document.querySelectorAll('[data-ui]')) node.textContent = t(node.dataset.ui);
  for (const node of document.querySelectorAll('[data-ui-aria-label]')) node.setAttribute('aria-label', t(node.dataset.uiAriaLabel));
  for (const node of document.querySelectorAll('[data-ui-placeholder]')) node.setAttribute('placeholder', t(node.dataset.uiPlaceholder));
}

function render(focusHeading = false) {
  route = Object.hasOwn(labels, location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';
  const today = D.day();
  const pages = { dashboard, tasks: tasksPage, calendar, analytics, settings };
  localizeShell();
  applyAppearance();
  $('#location').textContent = t(labels[route]);
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  view.innerHTML = pages[route](today);
  if (route === 'settings') refreshPicker();
  if (focusHeading) view.querySelector('h1').focus();
}

function commit(message) {
  save();
  render();
  status.textContent = message;
}

function openTask(task, date = '') {
  editingTask = task;
  taskForm.reset();
  const fields = taskForm.elements;
  fields.name.setCustomValidity('');
  fields.name.value = task?.name ?? '';
  fields.course.value = task?.courseId ? courseFor(task.courseId).name : '';
  $('#course-options').innerHTML = options(state.courses.map(course => [course.name, course.name]));
  fields.deadline.value = task?.deadline ?? date;
  fields.priority.innerHTML = options(D.priorities.map(value => [value, t(value)]), task?.priority ?? "Medium");
  fields.notes.value = task?.notes ?? '';
  fields.done.checked = task?.done ?? false;
  $('#task-title').textContent = task ? t("Edit Task") : t("Add Task");
  $('#delete-task').hidden = !task;
  const timestamp = value => value ? new Date(value).toLocaleDateString(language()) : t("Unavailable");
  $('#task-history').hidden = !task;
  $('#task-history').textContent = task ? t("Created: {created} · Completed: {completed}", { created: timestamp(task.createdAt), completed: task.done ? timestamp(task.completedAt) : t("Pending") }) : '';
  taskDialog.showModal();
}

function openCourse(course) {
  editingCourse = course;
  courseForm.reset();
  courseForm.elements.name.setCustomValidity('');
  courseForm.elements.name.value = course?.name ?? '';
  courseForm.elements.color.value = course?.color ?? '#7461c8';
  $('#course-title').textContent = course ? t("Edit Course") : t("Add Course");
  courseDialog.showModal();
}

function openRemove(course) {
  removingCourse = course;
  const count = state.tasks.filter(task => task.courseId === course.id).length;
  $('#remove-copy').textContent = [t("Delete “{name}”?", { name: course.name }), count === 1 ? t("Its task will be kept.") : t("{count} tasks will be kept.", { count }), t("Choose where to move any tasks.")].join(" ");
  removeForm.elements.destination.innerHTML = options(courseChoices().filter(([id]) => id !== course.id), '');
  removeDialog.showModal();
}

function validName(field) {
  const name = field.value.trim();
  if (!name) {
    field.setCustomValidity(t("Enter a name."));
    field.reportValidity();
  }
  return name;
}

function findCourse(name) {
  return state.courses.find(course => course.name.toLowerCase() === name.toLowerCase());
}

function applyAppearance() {
  const { color, mode, dark, palette, overrides } = StudyTheme.preferences(state, systemTheme?.matches);
  const [name, primary, hover, background, button] = palette;
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.themeColor = color;
  root.style.setProperty('--palette-primary', primary);
  root.style.setProperty('--palette-hover', hover);
  root.style.setProperty('--palette-background', background);
  root.style.setProperty('--palette-button', button);
  for (const [key, value] of Object.entries(overrides ?? {})) root.style.setProperty(key, value);
  const picker = $('#custom-picker');
  if (picker) picker.hidden = color !== 'custom';
  $('#theme-toggle').textContent = dark ? t("Light mode") : t("Dark mode");
  $('meta[name="theme-color"]').content = dark ? '#191921' : '#F6F7FA';
  const display = $('#appearance');
  if (display) display.value = mode;
  const preview = $('#preview-theme');
  if (preview) preview.textContent = t(name);
}

function changeAppearance(key, value) {
  state[key] = value;
  save();
  applyAppearance();
  status.textContent = t("Appearance updated.");
}

function refreshPicker(source) {
  const picker = $('#custom-picker');
  const color = StudyTheme.hex(state.customThemeColor) ?? StudyTheme.defaultCustom;
  if (!source) pickerHsv = StudyTheme.hsvFromHex(color);
  const { h, s, v } = pickerHsv;
  const plane = $('#color-plane');
  picker.style.setProperty('--picker-hue', `hsl(${h} 100% 50%)`);
  plane.style.setProperty('--picker-x', `${s * 100}%`);
  plane.style.setProperty('--picker-y', `${(1 - v) * 100}%`);
  plane.setAttribute('aria-label', t("Saturation {s}%, brightness {v}%", { s: Math.round(s * 100), v: Math.round(v * 100) }));
  const hue = $('#color-hue');
  if (source !== hue) hue.value = Math.round(h) % 360;
  const hexInput = $('#color-hex');
  if (source !== hexInput) hexInput.value = color;
  const rgb = StudyTheme.rgb(color);
  for (const input of picker.querySelectorAll('[data-rgb]')) {
    if (input !== source) input.value = rgb[Number(input.dataset.rgb)];
  }
  for (const input of picker.querySelectorAll('[aria-invalid]')) input.removeAttribute('aria-invalid');
  $('#picker-error').hidden = true;
  picker.querySelector('.color-chip').style.backgroundColor = color;
  $('#color-value').value = color;
}

function setPickerColor(color, source) {
  if (state.customThemeColor !== color) {
    state.customThemeColor = color;
    save();
  }
  applyAppearance();
  refreshPicker(source);
}

function pickerError(input, message) {
  input.setAttribute('aria-invalid', 'true');
  const error = $('#picker-error');
  error.textContent = message;
  error.hidden = false;
}

function setColorFromPlane(event) {
  const plane = event.target.closest('#color-plane');
  if (!plane) return;
  const bounds = plane.getBoundingClientRect();
  const clamp = value => Math.max(0, Math.min(1, value));
  pickerHsv.s = clamp((event.clientX - bounds.left) / bounds.width);
  pickerHsv.v = 1 - clamp((event.clientY - bounds.top) / bounds.height);
  setPickerColor(StudyTheme.hexFromHsv(pickerHsv), plane);
}

view.addEventListener('pointerdown', event => {
  const plane = event.target.closest('#color-plane');
  if (!plane || event.button !== 0 || !event.isPrimary) return;
  plane.setPointerCapture(event.pointerId);
  setColorFromPlane(event);
});

view.addEventListener('pointermove', event => {
  if (event.target.closest('#color-plane')?.hasPointerCapture(event.pointerId)) setColorFromPlane(event);
});

view.addEventListener('keydown', event => {
  if (event.target.id !== 'color-plane') return;
  const adjustment = { ArrowLeft: ['s', -1], ArrowRight: ['s', 1], ArrowDown: ['v', -1], ArrowUp: ['v', 1] }[event.key];
  if (!adjustment) return;
  event.preventDefault();
  const [axis, direction] = adjustment;
  pickerHsv[axis] = Math.max(0, Math.min(1, pickerHsv[axis] + direction * (event.shiftKey ? 0.1 : 0.01)));
  setPickerColor(StudyTheme.hexFromHsv(pickerHsv), event.target);
});

view.addEventListener('input', event => {
  const input = event.target;
  if (!input.closest('#custom-picker')) return;
  if (input.id === 'color-hue') {
    pickerHsv.h = Number(input.value);
    setPickerColor(StudyTheme.hexFromHsv(pickerHsv), input);
    return;
  }
  let color;
  if (input.id === 'color-hex') {
    color = StudyTheme.hex(input.value);
    if (!color) return pickerError(input, t("Enter six HEX digits, for example #6B8EB5."));
  } else if (input.matches('[data-rgb]')) {
    if (!input.validity.valid) return pickerError(input, t("Enter RGB values from 0 to 255."));
    const channels = [...document.querySelectorAll('#custom-picker [data-rgb]')];
    if (channels.some(channel => !channel.validity.valid)) return;
    color = StudyTheme.toHex(channels.map(channel => channel.valueAsNumber));
  } else return;
  pickerHsv = StudyTheme.hsvFromHex(color, pickerHsv.h);
  setPickerColor(color, input);
});

taskForm.addEventListener('submit', event => {
  event.preventDefault();
  const fields = taskForm.elements;
  const name = validName(fields.name);
  if (!name) return;
  const courseName = fields.course.value.trim();
  let course = findCourse(courseName);
  if (!course && courseName && courseName.toLowerCase() !== 'uncategorized') {
    course = { id: D.id(), name: courseName, color: '#7461C8' };
    state.courses.push(course);
  }
  const task = editingTask ?? { id: D.id(), createdAt: new Date().toISOString(), done: false, completedAt: null };
  Object.assign(task, { name, courseId: course?.id ?? '', deadline: fields.deadline.value,
    priority: fields.priority.value, notes: fields.notes.value.trim() });
  D.setDone(task, fields.done.checked);
  if (!editingTask) state.tasks.unshift(task);
  taskDialog.close();
  commit(editingTask ? t("Task updated.") : t("Task added."));
  (view.querySelector('[data-id="' + CSS.escape(task.id) + '"]') ?? view.querySelector('h1')).focus();
});

$('#delete-task').addEventListener('click', () => {
  if (!window.confirm(t("Delete “{name}”?", { name: editingTask.name }))) return;
  state.tasks = state.tasks.filter(task => task.id !== editingTask.id);
  taskDialog.close();
  commit(t("Task deleted."));
  view.querySelector('h1').focus();
});

courseForm.addEventListener('submit', event => {
  event.preventDefault();
  const field = courseForm.elements.name;
  const name = validName(field);
  if (!name) return;
  const duplicate = findCourse(name);
  if ((duplicate && duplicate !== editingCourse) || name.toLowerCase() === 'uncategorized') {
    field.setCustomValidity(t("Choose a unique course name."));
    field.reportValidity();
    return;
  }
  const course = editingCourse ?? { id: D.id() };
  Object.assign(course, { name, color: courseForm.elements.color.value });
  if (!editingCourse) state.courses.push(course);
  const fromCourseFilter = route === 'tasks';
  if (fromCourseFilter) filter.course = course.id;
  courseDialog.close();
  commit(t("Course saved."));
  restoreControl(fromCourseFilter ? '[data-filter="course"]' : '[data-id="' + CSS.escape(course.id) + '"]');
});

removeForm.addEventListener('submit', event => {
  event.preventDefault();
  const destination = removeForm.elements.destination.value;
  for (const task of state.tasks) {
    if (task.courseId === removingCourse.id) task.courseId = destination;
  }
  state.courses = state.courses.filter(course => course.id !== removingCourse.id);
  if (filter.course === removingCourse.id) filter.course = '*';
  removeDialog.close();
  commit(t("Course deleted. Its tasks were kept."));
  view.querySelector('h1').focus();
});

for (const form of [taskForm, courseForm, removeForm]) {
  form.addEventListener('click', event => {
    if (event.target.closest('[data-close]')) form.closest('dialog').close();
  });
  form.elements.name?.addEventListener('input', event => event.target.setCustomValidity(''));
}

function restoreControl(selector) {
  (view.querySelector(selector) ?? view.querySelector('h1')).focus();
}

view.addEventListener('change', event => {
  const input = event.target;
  if (input.dataset.toggle) {
    const task = state.tasks.find(task => task.id === input.dataset.toggle);
    D.setDone(task, input.checked);
    commit(input.checked ? t("Task completed.") : t("Task reopened."));
    restoreControl('[data-toggle="' + CSS.escape(task.id) + '"]');
    return;
  }
  if (input.dataset.filter === 'course' && input.value === addCourseOption) {
    input.value = filter.course;
    openCourse();
    return;
  }
  if (input.dataset.filter) {
    filter[input.dataset.filter] = input.value;
    render();
    restoreControl('[data-filter="' + input.dataset.filter + '"]');
    return;
  }
  if (input.id === 'cal-mode') calendarMode = input.value;
  if (input.id === 'cal-jump' && input.value && input.validity.valid) calendarDay = input.value;
  if (input.id === 'report-mode') reportMode = input.value;
  if (input.id === 'language') {
    state.language = StudyI18n.locale(input.value);
    commit(t("Language updated."));
    restoreControl('#language');
    return;
  }
  if (input.id === 'appearance') return changeAppearance('theme', input.value);
  if (input.name === 'theme-color') {
    changeAppearance('themeColor', input.value);
    if (input.value === 'custom') refreshPicker();
    return;
  }
  if (input.closest('#custom-picker')) return;
  render();
  restoreControl('#' + input.id);
});

view.addEventListener('click', event => {
  if (event.target.closest('#reset-custom-color')) {
    pickerHsv = StudyTheme.hsvFromHex(StudyTheme.defaultCustom);
    setPickerColor(StudyTheme.defaultCustom);
    return;
  }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, id, date, step } = button.dataset;
  if (action === 'add') return openTask(null, date);
  if (action === 'edit') return openTask(state.tasks.find(task => task.id === id));
  if (action === 'course-edit') return openCourse(state.courses.find(course => course.id === id));
  if (action === 'course-remove') return openRemove(courseFor(id));

  if (action === 'cal-day') calendarDay = date;
  if (action === 'cal-today') calendarDay = D.day();
  if (action === 'cal-move') {
    if (calendarMode === 'week') calendarDay = D.shift(calendarDay, Number(step) * 7);
    else {
      const first = D.fromDay(calendarDay.slice(0, 7) + '-01');
      first.setMonth(first.getMonth() + Number(step));
      calendarDay = D.day(first);
    }
  }
  if (action === 'report-move') reportDay = D.shift(reportDay, Number(step) * (reportMode === 'week' ? 7 : 1));
  if (action === 'report-today') reportDay = D.day();
  render();
  restoreControl('[data-action="' + action + '"]' + (date ? '[data-date="' + date + '"]' : '') +
    (step ? '[data-step="' + step + '"]' : ''));
});

$('#floating-add').addEventListener('click', () => openTask(null, route === 'calendar' ? calendarDay : ''));
$('#theme-toggle').addEventListener('click', () => changeAppearance('theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
systemTheme?.addEventListener('change', () => {
  if (state.theme === 'system') applyAppearance();
});
window.addEventListener('hashchange', () => render(true));
window.addEventListener('storage', event => {
  if (event.key !== D.key || !event.newValue) return;
  try {
    state = D.load(localStorage).state;
    if (filter.course !== '*' && !courseChoices().some(([id]) => id === filter.course)) filter.course = '*';
    for (const dialog of [taskDialog, courseDialog, removeDialog]) if (dialog.open) dialog.close();
    render();
  } catch {
    $('#storage-warning').hidden = false;
  }
});

// Reevaluate due dates if the page stays open past local midnight.
let lastDay = D.day();
setInterval(() => {
  const today = D.day();
  if (today !== lastDay) {
    lastDay = today;
    render();
  }
}, 15000);

render();
