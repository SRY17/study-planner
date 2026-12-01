# Study. — Student Planner

A browser-based planner with a dashboard, task management, a monthly and weekly calendar, progress reports, and course and theme settings. The application uses plain HTML, CSS, and JavaScript.

## Preview

Open the [private Study site](https://study-planner-wjcz93.youngcamel21.chatgpt.site) with the authorized ChatGPT account. This is also the address to use to access any tasks saved by the original site.

For development, serve this folder with any static web server, such as `python3 -m http.server 8000`, and open `http://localhost:8000`. The development URL has its own browser storage.

## Files

- `index.html` defines navigation, the application container, and native dialog forms.
- `styles.css` defines design tokens, themes, layout, charts, and responsive styles.
- `data.js` handles local dates, the storage format, migration, and report calculations.
- `app.js` renders the views, handles form submissions, and saves user changes.
- `tests/data.test.cjs` checks migration, calendar boundaries, and reporting with Node's built-in test runner.

## Storage and reports
New planners start with an empty course list. Add courses in **Settings → Courses** or enter a new course when creating a task.

The first visit reads `study-planner-v1` and writes the upgraded copy to `study-planner-v2`. The original key stays in place. Migrated tasks keep their names, courses, and completion statuses. Legacy dates remain unknown, and missing priorities default to Medium.

Tasks are overdue starting the day after their deadline, using the browser's local date. Reports count the current status of tasks due in the selected period. The completion chart counts recorded completion dates independently of deadlines. A week starts on Monday. Reopening a task clears its completion date, and completing it again records the new time.

## Test

Run `node --test tests/data.test.cjs`. To test the browser flow, add a task due today, complete it, and verify the dashboard and analytics. Edit its course color in Settings, then check the course badge, calendar, and course breakdown. Refresh to verify persistence. Review each screen at a narrow mobile width and use the keyboard to navigate the dialogs.
