import { cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const monacoSrc = join(root, 'node_modules', 'monaco-editor', 'min', 'vs');
const monacoDest = join(root, 'public', 'vendor', 'monaco', 'vs');
cpSync(monacoSrc, monacoDest, { recursive: true });
console.log(`Copied monaco-editor runtime to ${monacoDest}`);
