import { decide, type Move, type Outcome } from '../../shared/rules';

/**
 * Reaction mode as a pure state machine: the computer shows a move and the
 * player has a fixed window to counter it. Every transition lives here, so
 * timers in the UI can only ask for one and never corrupt the state.
 */

export const REACTION_WINDOW_MS = 2_000;
export const RESULT_PAUSE_MS = 1_200;

export type ReactionState =
  | { phase: 'idle'; round: number }
  | { phase: 'reveal'; round: number; target: Move }
  | { phase: 'result'; round: number; target: Move; played: Move | null; outcome: Outcome };

export type ReactionAction =
  | { type: 'start'; target: Move }
  | { type: 'play'; move: Move }
  | { type: 'timeout'; round: number }
  | { type: 'stop' };

export const initialReactionState: ReactionState = { phase: 'idle', round: 0 };

export function reactionReducer(state: ReactionState, action: ReactionAction): ReactionState {
  switch (action.type) {
    case 'start':
      return { phase: 'reveal', round: state.round + 1, target: action.target };

    case 'play':
      if (state.phase !== 'reveal') return state;
      return { ...state, phase: 'result', played: action.move, outcome: decide(action.move, state.target) };

    case 'timeout':
      // A timer from an earlier round must not end the current one.
      if (state.phase !== 'reveal' || state.round !== action.round) return state;
      return { ...state, phase: 'result', played: null, outcome: 'lose' };

    case 'stop':
      return { phase: 'idle', round: state.round };
  }
}
