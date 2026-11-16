import { useCallback, useEffect, useEffectEvent, useReducer } from 'react';
import { decide, randomMove, type Move, type Outcome } from '../../shared/rules';
import {
  REACTION_WINDOW_MS,
  RESULT_PAUSE_MS,
  initialReactionState,
  reactionReducer,
} from '../game/reaction';
import { cryptoRandom } from '../lib/browser';

/**
 * Drives the reaction state machine with timers. Each timer belongs to one
 * round and is cleared as soon as the state moves on, so nothing fires late
 * and every round is scored exactly once.
 */
export function useReactionGame(onOutcome: (outcome: Outcome) => void) {
  const [state, dispatch] = useReducer(reactionReducer, initialReactionState);
  const reportTimeout = useEffectEvent(() => onOutcome('lose'));

  useEffect(() => {
    if (state.phase === 'reveal') {
      const round = state.round;
      const timer = setTimeout(() => {
        dispatch({ type: 'timeout', round });
        reportTimeout();
      }, REACTION_WINDOW_MS);
      return () => clearTimeout(timer);
    }
    if (state.phase === 'result') {
      const timer = setTimeout(() => dispatch({ type: 'start', target: randomMove(cryptoRandom) }), RESULT_PAUSE_MS);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [state.phase, state.round]);

  const start = useCallback(() => dispatch({ type: 'start', target: randomMove(cryptoRandom) }), []);
  const stop = useCallback(() => dispatch({ type: 'stop' }), []);

  const play = (move: Move) => {
    if (state.phase !== 'reveal') return;
    dispatch({ type: 'play', move });
    onOutcome(decide(move, state.target));
  };

  return { state, start, stop, play };
}
