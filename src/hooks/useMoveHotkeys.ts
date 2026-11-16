import { useEffect, useEffectEvent } from 'react';
import type { Move } from '../../shared/rules';

const MOVE_BY_KEY: Readonly<Record<string, Move>> = { q: 'rock', w: 'paper', e: 'scissors' };

/** Q, W and E play rock, paper and scissors, except while the player types in a field. */
export function useMoveHotkeys(onMove: (move: Move) => void, enabled: boolean): void {
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return;

    const move = MOVE_BY_KEY[event.key.toLowerCase()];
    if (move === undefined) return;
    event.preventDefault();
    onMove(move);
  });

  useEffect(() => {
    if (!enabled) return;
    const listener = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [enabled]);
}
