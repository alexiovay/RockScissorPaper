import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { z } from 'zod';

/**
 * useState that survives a reload of the tab. What comes back from storage is
 * validated, so a stale or edited value falls back to `initial` instead of
 * breaking the page. Storage can be unavailable (private mode, quotas): the
 * state then simply lives in memory.
 */
export function useSessionState<T>(key: string, initial: T, schema: z.ZodType<T>): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = sessionStorage.getItem(key);
      if (stored !== null) {
        const parsed = schema.safeParse(JSON.parse(stored));
        if (parsed.success) return parsed.data;
      }
    } catch {
      // Unreadable or unavailable storage: start fresh.
    }
    return initial;
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Unavailable storage: keep the value in memory only.
    }
  }, [key, value]);

  return [value, setValue];
}
