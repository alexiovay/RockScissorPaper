import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** Reads a JSON file. A missing file is `undefined`, any other failure throws. */
export async function readJson(file: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as unknown;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
    throw error;
  }
}

/**
 * Writes to a temporary file first and renames it into place, so a crash
 * mid-write leaves the previous snapshot intact instead of half a file.
 */
export async function writeJsonAtomic(file: string, data: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(data));
  await rename(temporary, file);
}

/**
 * Coalesces bursts of changes into one write and never runs two writes at
 * once. `flush` writes whatever is pending, for a clean shutdown.
 */
export function createSaver(save: () => Promise<void>, delayMs: number) {
  let timer: NodeJS.Timeout | undefined;
  let queue: Promise<void> = Promise.resolve();

  const run = (): Promise<void> => {
    timer = undefined;
    queue = queue.then(save).catch((error: unknown) => {
      console.error('[persistence] save failed', error);
    });
    return queue;
  };

  return {
    schedule(): void {
      timer ??= setTimeout(run, delayMs);
    },
    async flush(): Promise<void> {
      if (timer === undefined) return queue;
      clearTimeout(timer);
      return run();
    },
  };
}
