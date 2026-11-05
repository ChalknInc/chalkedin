// One-time project setup: installs dependencies and creates server/.env.
// Run from the repo root with: npm run setup

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

for (const folder of ['.', 'server', 'client']) {
  console.log(`\nInstalling ${folder === '.' ? 'root' : folder} dependencies...`);
  execSync('npm install', { cwd: path.join(root, folder), stdio: 'inherit' });
}

const envFile = path.join(root, 'server', '.env');
const envExample = path.join(root, 'server', '.env.example');

if (fs.existsSync(envFile)) {
  console.log('\nserver/.env already exists, leaving it unchanged.');
} else {
  fs.copyFileSync(envExample, envFile);
  console.log('\nCreated server/.env from server/.env.example.');
}

console.log(`
Setup complete. Next:
  1. Create the database (see Setup in the README) and check DATABASE_URL in server/.env
  2. Start the app:  npm run dev
  3. Open http://localhost:5173
`);
