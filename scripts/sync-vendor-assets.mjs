// Copies the Monaco editor runtime out of node_modules into public/ so the
// game serves the exact version pinned in package.json instead of pulling it
// from jsdelivr at runtime (which takes the terminal down whenever the CDN is
// unreachable). Runs automatically via the predev/prebuild npm hooks.
import { cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const monacoSrc = join(root, 'node_modules', 'monaco-editor', 'min', 'vs');
const monacoDest = join(root, 'public', 'vendor', 'monaco', 'vs');
cpSync(monacoSrc, monacoDest, { recursive: true });
console.log(`Copied monaco-editor runtime to ${monacoDest}`);
