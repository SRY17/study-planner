import { mkdir, readFile, writeFile } from 'node:fs/promises';

const files = ['index.html', 'styles.css', 'data.js', 'theme.js', 'sync.js', 'app.js'];
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript' };
const assets = {};
for (const name of files) {
  assets['/' + name] = {
    type: types[name.split('.').at(-1)] + '; charset=utf-8',
    body: await readFile(name, 'utf8'),
  };
}
assets['/'] = assets['/index.html'];
const worker = await readFile('server/worker.mjs', 'utf8');
await mkdir('dist/server', { recursive: true });
await writeFile('dist/server/index.js', worker + '\nexport default createWorker(' + JSON.stringify(assets) + ');\n');
