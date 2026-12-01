// The hash selects a view. Dialogs and filters update the same in-memory planner.
const D = StudyData;
const $ = selector => document.querySelector(selector);
const labels = { dashboard: 'Dashboard', tasks: 'My Tasks', calendar: 'Calendar', analytics: 'Analytics', settings: 'Settings' };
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
  return `<span class="badge" style="${courseStyle(course)}"><span class="dot"></span>${escape(course.name)}</span>`;
}

function options(items, selected) {
  return items.map(([value, label]) => `<option value="${escape(value)}"${value === selected ? ' selected' : ''}>${escape(label)}</option>`).join('');
}

function courseChoices() {
  return [D.uncategorized, ...state.courses].map(course => [course.id, course.name]);
}

function pageHeading(title, subtitle, action = '') {
  return `<header class="page-heading"><div><p class="eyebrow">${subtitle}</p><h1 tabindex="-1">${title}</h1></div>${action}</header>`;
}

const addButton = '<button class="primary desktop-add" data-action="add">＋ Add Task</button>';
const empty = message => `<p class="empty">${message}</p>`;
const dueOrder = (first, second) => (first.deadline || '9999-99-99').localeCompare(second.deadline || '9999-99-99');

function taskRows(tasks, message, today) {
  if (!tasks.length) return empty(message);
  return `<ul class="task-list">${tasks.map(task => `
    <li class="task-row" data-done="${task.done}">
      <label class="task-check"><input type="checkbox" data-toggle="${escape(task.id)}" ${task.done ? 'checked' : ''} aria-label="${task.done ? 'Reopen' : 'Complete'} ${escape(task.name)}"></label>
      <button class="task-detail" data-action="edit" data-id="${escape(task.id)}">
        <strong>${escape(task.name)}</strong><span class="task-meta">${courseBadge(task.courseId)}
        <span>${task.deadline ? D.format(task.deadline, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No deadline'}</span>
        <span class="priority ${task.priority.toLowerCase().replaceAll(' ', '-')}">${task.priority}</span>
        ${D.overdue(task, today) ? '<span class="overdue">Overdue</span>' : ''}</span>
      </button>
    </li>`).join('')}</ul>`;
}

function card(title, body, extra = '') {
  return `<section class="card ${extra}"><h2>${title}</h2>${body}</section>`;
}

function trend(days) {
  const counts = D.completionCounts(state.tasks, days);
  if (!counts.some(Boolean)) return empty('No recorded completions in this period.');
  const peak = Math.max(...counts, 1);
  return `<div class="chart" style="--columns:${days.length}">${days.map((date, index) => `
    <div class="chart-column" aria-label="${D.format(date)}: ${counts[index]} completed">
      <div class="chart-track"><div class="chart-bar" style="--height:${counts[index] / peak * 100}%"></div></div>
      <strong>${counts[index]}</strong><span>${D.format(date, { weekday: 'short' })}</span>
    </div>`).join('')}</div>`;
}

function dashboard(today) {
  const tasks = state.tasks;
  const daily = D.report(tasks, today, today, today);
  const pending = tasks.filter(task => !task.done);
  const late = pending.filter(task => D.overdue(task, today)).sort(dueOrder);
  const upcoming = pending.filter(task => task.deadline > today).sort(dueOrder);
  return pageHeading('My Study Space', D.format(today, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), addButton) +
    `<div class="bento">
      <section class="card progress-card"><div><h2>Today's Progress</h2><p class="muted">${daily.completed} of ${daily.due.length} tasks due today completed</p></div>
      <div class="ring" style="--value:${daily.rate ?? 0}%" role="img" aria-label="${daily.rate === null ? 'No tasks due today' : daily.rate + '% complete'}"><span>${daily.rate === null ? '—' : daily.rate + '%'}</span></div></section>
      ${card('Pending Tasks', `<strong class="metric">${pending.length}</strong><p class="muted">${late.length} overdue</p>`, 'pending-card')}
      ${card("Today's Tasks", taskRows(daily.due, 'Nothing is due today.', today))}
      ${card('Upcoming Deadlines', taskRows(upcoming, 'No upcoming deadlines.', today))}
      ${card('Overdue Tasks', taskRows(late, 'You’re all caught up.', today))}
      ${card('This Week', '<p class="muted">Tasks by actual completion date</p>' + trend(D.week(today)))}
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
  return pageHeading('My Tasks', `${state.tasks.length} total tasks`, addButton) +
    `<section class="card"><div class="filters">
    ${filterField('Course', 'course', [['*', 'All courses'], ...courseChoices(), [addCourseOption, '＋ Add Course…']])}
    ${filterField('Deadline', 'deadline', [['*', 'Any deadline'], ['today', 'Due today'], ['future', 'Upcoming'], ['past', 'Past deadline'], ['none', 'No deadline']])}
    ${filterField('Priority', 'priority', [['*', 'All priorities'], ...D.priorities.map(value => [value, value])])}
    ${filterField('Status', 'status', [['*', 'All statuses'], ['pending', 'Pending'], ['done', 'Completed'], ['late', 'Overdue']])}
    ${filterField('Sort by', 'sort', [['deadline', 'Earliest deadline'], ['latest', 'Recently created'], ['priority', 'Highest priority'], ['course', 'Course name'], ['status', 'Pending first']])}
    </div><p class="muted result-count">${tasks.length} shown</p>
    ${taskRows(tasks, state.tasks.length ? 'No tasks match these filters.' : 'Add a task to get started.', today)}</section>`;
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
  const label = calendarMode === 'month' ? D.format(calendarDay, { month: 'long', year: 'numeric' }) : periodLabel(days);
  return pageHeading('Calendar', 'Plan around your deadlines') + `
    <section class="card calendar-card">
      <div class="heading calendar-toolbar"><h2>${label}</h2><div class="control-group">
      <button data-action="cal-move" data-step="-1" aria-label="Previous ${calendarMode}">‹</button>
      <button data-action="cal-today">Today</button>
      <button data-action="cal-move" data-step="1" aria-label="Next ${calendarMode}">›</button>
      <label class="sr-only" for="cal-mode">Calendar view</label>
      <select id="cal-mode">${options([['month', 'Month View'], ['week', 'Week View']], calendarMode)}</select>
      <label class="sr-only" for="cal-jump">Jump to a date</label><input id="cal-jump" type="date" min="0001-01-01" max="9999-12-31" value="${calendarDay}">
      </div></div>
      <div class="calendar-grid">
      ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(name => `<span class="weekday">${name}</span>`).join('')}
      ${days.map(value => {
        const items = scheduled.get(value) ?? [];
        return `<div class="calendar-cell ${value.slice(0, 7) !== month ? 'outside' : ''}">
          <button class="date-button" data-action="cal-day" data-date="${value}" aria-label="${D.format(value, { dateStyle: 'full' })}, ${items.length} tasks" ${value === today ? 'aria-current="date"' : ''} aria-pressed="${value === calendarDay}">${Number(value.slice(-2))}</button>
          <div class="calendar-events">${items.slice(0, 2).map(task => `<button class="event" title="${escape(task.name)}" style="${courseStyle(courseFor(task.courseId))}" data-action="edit" data-id="${escape(task.id)}"><span class="dot"></span><span class="event-name">${escape(task.name)}</span></button>`).join('')}
          ${items.length > 2 ? `<span class="more">+${items.length - 2}</span>` : ''}</div></div>`;
      }).join('')}
      </div>
    </section>
    <section class="card day-panel"><div class="heading"><h2>${D.format(calendarDay, { weekday: 'long', month: 'long', day: 'numeric' })}</h2><button class="primary" data-action="add" data-date="${calendarDay}">＋ Add Task</button></div>
    ${taskRows(scheduled.get(calendarDay) ?? [], 'No tasks are due on this date.', today)}</section>`;
}

function periodLabel(days) {
  return D.format(days[0]) + ' – ' + D.format(days.at(-1), { month: 'short', day: 'numeric', year: 'numeric' });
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
      <div>${courseBadge(id)}<span>${done} / ${tasks.length} completed</span></div>
      <div class="horizontal-track"><span style="width:${done / tasks.length * 100}%"></span></div>
    </div>`;
  }).join('');
  return pageHeading('Analytics', 'Review your study progress') +
    `<section class="card report-header"><div class="heading"><h2>${reportMode === 'week' ? periodLabel(days) : D.format(reportDay, { dateStyle: 'full' })}</h2>
    <div class="control-group"><button data-action="report-move" data-step="-1" aria-label="Previous reporting period">‹</button>
    <button data-action="report-today">${reportMode === 'week' ? 'This Week' : 'Today'}</button>
    <button data-action="report-move" data-step="1" aria-label="Next reporting period">›</button>
    <label class="sr-only" for="report-mode">Report type</label><select id="report-mode">${options([['day', 'Daily Overview'], ['week', 'Weekly Report']], reportMode)}</select></div></div>
    <p class="muted">The cards below show current statuses for tasks due in this period.</p></section>
    <div class="metrics">${[
      ['Total Tasks', stats.due.length], ['Completed Tasks', stats.completed], ['Pending Tasks', stats.pending],
      ['Overdue Tasks', stats.overdue], ['Completion Rate', stats.rate === null ? '—' : stats.rate + '%'],
    ].map(([title, value]) => card(title, `<strong class="metric">${value}</strong>`)).join('')}</div>
    <div class="bento report-grid">
      ${card('Daily Completed Tasks', `<p class="muted">${counts.reduce((sum, count) => sum + count, 0)} completed on recorded dates in this period</p>` + trend(days))}
      ${card('Course Breakdown', '<p class="muted">Completion of tasks due in this period</p>' + (courseRows || empty('No course deadlines in this period.')))}
    </div>`;
}

function appearance() {
  const { color, mode, palette } = StudyTheme.preferences(state, systemTheme?.matches);
  const swatches = [...Object.entries(StudyTheme.palettes), ['custom', ['Custom']]].map(([id, [name, primary]]) => `
    <label class="theme-choice">
      <input type="radio" name="theme-color" value="${id}" ${id === color ? 'checked' : ''}>
      <span class="theme-swatch ${id === 'custom' ? 'custom-swatch' : ''}" ${primary ? `style="--swatch:${primary}"` : ''} aria-hidden="true"><span>✓</span></span>
      <span>${name}</span>
    </label>`).join('');
  return `<section class="card appearance" aria-labelledby="appearance-title">
    <div class="heading"><h2 id="appearance-title">Appearance</h2>
      <label class="display-mode">Display mode<select id="appearance">${options(StudyTheme.modes, mode)}</select></label>
    </div>
    <fieldset class="theme-picker"><legend>Theme color</legend><div class="theme-grid">${swatches}</div></fieldset>
    ${customPicker(color === 'custom')}
    <div class="theme-preview">
      <div class="heading"><h3>Theme Preview</h3><span id="preview-theme" class="muted">${palette[0]}</span></div>
      <div class="preview-samples" aria-hidden="true">
        <span class="preview-nav">Dashboard</span>
        <div class="preview-progress"><span>Today's progress</span><span class="preview-track"><span></span></span></div>
        <span class="primary preview-button">＋ Add Task</span>
        <label class="preview-checkbox"><input type="checkbox" checked tabindex="-1"> Completed</label>
      </div>
    </div>
  </section>`;
}

function customPicker(visible) {
  return `<section class="custom-picker" id="custom-picker" aria-labelledby="custom-picker-title" ${visible ? '' : 'hidden'}>
    <div class="heading"><h3 id="custom-picker-title">Custom color</h3>
      <button type="button" id="reset-custom-color">Reset to Default</button></div>
    <div class="picker-controls">
      <button type="button" class="color-plane" id="color-plane" aria-label="Saturation and brightness" aria-describedby="color-plane-help">
        <span class="color-cursor" aria-hidden="true"></span>
      </button>
      <span id="color-plane-help" class="sr-only">Use left and right for saturation, and up and down for brightness.</span>
      <label>Hue<span class="hue-slider"><input type="range" id="color-hue" min="0" max="359" step="1"></span></label>
    </div>
    <div class="color-fields">
      <label>HEX<input type="text" id="color-hex" maxlength="7" spellcheck="false" autocomplete="off" aria-describedby="picker-error"></label>
      <div class="rgb-fields" role="group" aria-label="RGB">
        ${['Red', 'Green', 'Blue'].map((label, index) => `<label>${label}<input type="number" data-rgb="${index}" min="0" max="255" step="1" required aria-describedby="picker-error"></label>`).join('')}
      </div>
      <p id="picker-error" class="picker-error" role="status" hidden></p>
      <p class="muted"><span class="color-chip" aria-hidden="true"></span> <output id="color-value"></output></p>
    </div>
  </section>`;
}

function settings() {
  return pageHeading('Settings', 'Customize your workspace') +
    appearance() +
    `<section class="card day-panel"><div class="heading"><h2>Courses</h2><button class="primary" data-action="course-edit">＋ Add Course</button></div>
    ${state.courses.length ? `<ul class="course-list">${state.courses.map(course => `<li>${courseBadge(course.id)}
      <span class="course-color">${escape(course.color.toUpperCase())}</span>
      <button data-action="course-edit" data-id="${escape(course.id)}" aria-label="Edit ${escape(course.name)}">Edit</button>
      <button class="danger" data-action="course-remove" data-id="${escape(course.id)}" aria-label="Delete ${escape(course.name)}">Delete</button></li>`).join('')}</ul>` : empty('Add a course to group your tasks.')}</section>`;
}

function render(focusHeading = false) {
  route = Object.hasOwn(labels, location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';
  const today = D.day();
  const pages = { dashboard, tasks: tasksPage, calendar, analytics, settings };
  applyAppearance();
  $('#location').textContent = labels[route];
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
  fields.priority.innerHTML = options(D.priorities.map(value => [value, value]), task?.priority ?? 'Medium');
  fields.notes.value = task?.notes ?? '';
  fields.done.checked = task?.done ?? false;
  $('#task-title').textContent = task ? 'Edit Task' : 'Add Task';
  $('#delete-task').hidden = !task;
  const timestamp = value => value ? new Date(value).toLocaleDateString('en-US') : 'Unavailable';
  $('#task-history').hidden = !task;
  $('#task-history').textContent = task ? `Created: ${timestamp(task.createdAt)} · Completed: ${task.done ? timestamp(task.completedAt) : 'Pending'}` : '';
  taskDialog.showModal();
}

function openCourse(course) {
  editingCourse = course;
  courseForm.reset();
  courseForm.elements.name.setCustomValidity('');
  courseForm.elements.name.value = course?.name ?? '';
  courseForm.elements.color.value = course?.color ?? '#7461c8';
  $('#course-title').textContent = course ? 'Edit Course' : 'Add Course';
  courseDialog.showModal();
}

function openRemove(course) {
  removingCourse = course;
  const count = state.tasks.filter(task => task.courseId === course.id).length;
  $('#remove-copy').textContent = `Delete ${course.name}? ${count === 1 ? 'Its task will be kept.' : count + ' tasks will be kept.'} Choose where to move any tasks.`;
  removeForm.elements.destination.innerHTML = options(courseChoices().filter(([id]) => id !== course.id), '');
  removeDialog.showModal();
}

function validName(field) {
  const name = field.value.trim();
  if (!name) {
    field.setCustomValidity('Enter a name.');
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
  $('#theme-toggle').textContent = dark ? 'Light mode' : 'Dark mode';
  $('meta[name="theme-color"]').content = dark ? '#191921' : '#F6F7FA';
  const display = $('#appearance');
  if (display) display.value = mode;
  const preview = $('#preview-theme');
  if (preview) preview.textContent = name;
}

function changeAppearance(key, value) {
  state[key] = value;
  save();
  applyAppearance();
  status.textContent = 'Appearance updated.';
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
  plane.setAttribute('aria-label', `Saturation ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`);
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
    if (!color) return pickerError(input, 'Enter six HEX digits, for example #6B8EB5.');
  } else if (input.matches('[data-rgb]')) {
    if (!input.validity.valid) return pickerError(input, 'Enter RGB values from 0 to 255.');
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
  commit(editingTask ? 'Task updated.' : 'Task added.');
  (view.querySelector('[data-id="' + CSS.escape(task.id) + '"]') ?? view.querySelector('h1')).focus();
});

$('#delete-task').addEventListener('click', () => {
  if (!window.confirm(`Delete “${editingTask.name}”?`)) return;
  state.tasks = state.tasks.filter(task => task.id !== editingTask.id);
  taskDialog.close();
  commit('Task deleted.');
  view.querySelector('h1').focus();
});

courseForm.addEventListener('submit', event => {
  event.preventDefault();
  const field = courseForm.elements.name;
  const name = validName(field);
  if (!name) return;
  const duplicate = findCourse(name);
  if ((duplicate && duplicate !== editingCourse) || name.toLowerCase() === 'uncategorized') {
    field.setCustomValidity('Choose a unique course name.');
    field.reportValidity();
    return;
  }
  const course = editingCourse ?? { id: D.id() };
  Object.assign(course, { name, color: courseForm.elements.color.value });
  if (!editingCourse) state.courses.push(course);
  const fromCourseFilter = route === 'tasks';
  if (fromCourseFilter) filter.course = course.id;
  courseDialog.close();
  commit('Course saved.');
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
  commit('Course deleted. Its tasks were kept.');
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
    commit(input.checked ? 'Task completed.' : 'Task reopened.');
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
