// Keep recent diagnostics for inspection without copying the buffer on writes.
const MAX_BUFFER_ENTRIES = 1000;

type LogEntry = {
  ts: string;
  tag: string;
  data: unknown;
  level: 'log' | 'warn' | 'error';
};

class Logger {
  private enabled = false;
  private buffer: LogEntry[] = [];
  private nextEntry = 0;

  setEnabled(on: boolean) {
    this.enabled = on;
  }

  isEnabled() {
    return this.enabled;
  }

  clear() {
    this.buffer = [];
    this.nextEntry = 0;
  }

  getBuffer() {
    return this.buffer.slice(this.nextEntry).concat(this.buffer.slice(0, this.nextEntry));
  }

  log(tag: string, ...args: unknown[]) {
    this.write('log', tag, args);
  }

  warn(tag: string, ...args: unknown[]) {
    this.write('warn', tag, args);
  }

  error(tag: string, ...args: unknown[]) {
    this.write('error', tag, args);
  }

  private write(level: LogEntry['level'], tag: string, args: unknown[]) {
    if (!this.enabled) return;
    const data = args.length > 1 ? args : args[0];
    this.buffer[this.nextEntry] = { ts: new Date().toISOString(), tag, data, level };
    this.nextEntry = (this.nextEntry + 1) % MAX_BUFFER_ENTRIES;
    try { console[level](`[LuBirth] ${tag}`, ...args); } catch {}
  }
}

export const logger = new Logger();

export function initializeBrowserLogger(browser: Window, development: boolean, params = new URLSearchParams(browser.location.search)) {
  logger.setEnabled(development || params.get('debug') === '1');
  Object.defineProperty(browser, '__LuBirthLogs', {
    configurable: true,
    get: () => logger.getBuffer(),
  });
}
