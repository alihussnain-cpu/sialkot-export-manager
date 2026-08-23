const fs = require('fs');
const path = require('path');

const required = [
  'dist/index.html',
  'dist-electron/main/index.js',
  'dist-electron/main/preload.js',
  'dist-electron/database/db.js',
  'dist-electron/shared/ipc-channels.js'
];

const missing = required.filter((p) => !fs.existsSync(path.join(process.cwd(), p)));
if (missing.length) {
  console.error('Build layout verification failed. Missing:');
  for (const p of missing) console.error(` - ${p}`);
  process.exit(1);
}
console.log('Build layout verified successfully.');
