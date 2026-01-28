import fs from 'node:fs';
import path from 'node:path';
const LOG_DIR = path.resolve('logs');
const LOG_FILE = path.join(LOG_DIR, 'blueprint.log');
function ensureLogDir() {
    if (!fs.existsSync(LOG_DIR)) {
        fs.mkdirSync(LOG_DIR, { recursive: true });
    }
}
export function logEvent(message, meta = {}) {
    ensureLogDir();
    const entry = {
        time: new Date().toISOString(),
        message,
        ...meta,
    };
    fs.appendFileSync(LOG_FILE, `${JSON.stringify(entry)}\n`, 'utf8');
}
export { LOG_FILE };
