// Calendar dates are local YYYY-MM-DD strings. Task timestamps are real instants.
const StudyData = (() => {
  const legacyKey = 'study-planner-v1';
  const key = 'study-planner-v2';
  const formerPresets = [
    ['calculus', 'Calculus', '#8B7BD6'], ['csw', 'CSW', '#508FC5'],
    ['economics', 'Economics', '#D9A15B'], ['toefl', 'TOEFL', '#6DA88D'],
    ['javascript', 'JavaScript', '#D98FA5'],
  ];
  const uncategorized = { id: '', name: 'Uncategorized', color: '#858593' };
  const priorities = ['Very High', 'High', 'Medium', 'Low', 'Very Low'];
  const id = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  const pad = value => String(value).padStart(2, '0');
  const day = (date = new Date()) => [String(date.getFullYear()).padStart(4, '0'), pad(date.getMonth() + 1), pad(date.getDate())].join('-');

  function fromDay(value) {
    const [year, month, date] = value.split('-').map(Number);
    const local = new Date(2000, 0, 1, 12);
    local.setFullYear(year, month - 1, date);
    return local;
  }

  function shift(value, amount) {
    const date = fromDay(value);
    date.setDate(date.getDate() + amount);
    return day(date);
  }

  const monday = value => shift(value, -((fromDay(value).getDay() + 6) % 7));
  const week = value => Array.from({ length: 7 }, (_, index) => shift(monday(value), index));
  const format = (value, options = { month: 'short', day: 'numeric' }, locale = 'en-US') =>
    fromDay(value).toLocaleDateString(locale, options);
  const overdue = (task, today) => !task.done && Boolean(task.deadline) && task.deadline < today;

  function migrate(legacy) {
    const courses = [];
    const tasks = (Array.isArray(legacy?.tasks) ? legacy.tasks : [])
      .filter(task => typeof task?.name === 'string')
      .map(task => {
        const name = typeof task.course === 'string' ? task.course.trim() : '';
        let course = courses.find(item => item.name.toLowerCase() === name.toLowerCase());
        if (!course && name) {
          course = { id: id(), name, color: '#7461C8' };
          courses.push(course);
        }
        return {
          id: id(), name: task.name, courseId: course?.id ?? '', done: Boolean(task.done),
          deadline: '', priority: 'Medium', notes: '', createdAt: null, completedAt: null,
        };
      });
    return { tasks, courses, customCoursesOnly: true, theme: legacy?.theme === 'dark' ? 'dark' : 'light' };
  }

  function load(storage) {
    const raw = storage.getItem(key);
    if (raw !== null) {
      const saved = JSON.parse(raw);
      if (!Array.isArray(saved?.tasks) || !Array.isArray(saved?.courses)) throw new Error('Invalid planner data');
      if (saved.customCoursesOnly) return { state: saved, migrated: false };

      // Preset IDs were fixed. Keep edited presets and any course linked to a task.
      const usedCourses = new Set(saved.tasks.map(task => task.courseId));
      saved.courses = saved.courses.filter(course => usedCourses.has(course.id) ||
        !formerPresets.some(([id, name, color]) =>
          course.id === id && course.name === name && course.color.toLowerCase() === color.toLowerCase()));
      saved.customCoursesOnly = true;
      return { state: saved, migrated: true };
    }
    return { state: migrate(JSON.parse(storage.getItem(legacyKey))), migrated: true };
  }

  function setDone(task, done, now = new Date()) {
    if (task.done === done) return;
    task.done = done;
    task.completedAt = done ? now.toISOString() : null;
  }

  function report(tasks, start, end, today) {
    const due = tasks.filter(task => task.deadline && task.deadline >= start && task.deadline <= end);
    const completed = due.filter(task => task.done).length;
    return {
      due, completed, pending: due.length - completed,
      overdue: due.filter(task => overdue(task, today)).length,
      rate: due.length ? Math.round(completed / due.length * 100) : null,
    };
  }

  function completionCounts(tasks, days) {
    const counts = new Map(days.map(date => [date, 0]));
    for (const task of tasks) {
      if (!task.done || !task.completedAt) continue;
      const date = new Date(task.completedAt);
      if (Number.isNaN(date.getTime())) continue;
      const localDay = day(date);
      if (counts.has(localDay)) counts.set(localDay, counts.get(localDay) + 1);
    }
    return days.map(date => counts.get(date));
  }

  return { key, id, day, fromDay, shift, monday, week, format, overdue, migrate, load, setDone,
    report, completionCounts, uncategorized, priorities };
})();
if (typeof module !== 'undefined') module.exports = StudyData;
