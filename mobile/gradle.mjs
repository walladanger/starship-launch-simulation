// Runs the Android project's Gradle wrapper with the given tasks, on Windows
// or Linux: node gradle.mjs assembleDebug
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'android');
const win = process.platform === 'win32';
const r = spawnSync(win ? 'gradlew.bat' : './gradlew', process.argv.slice(2), { cwd: dir, stdio: 'inherit', shell: win });
if (r.status === 0 && process.argv.includes('assembleDebug')) {
  console.log('\nAPK: ' + path.join(dir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'));
}
process.exit(r.status ?? 1);
