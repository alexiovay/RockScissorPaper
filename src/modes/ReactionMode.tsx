import type { CSSProperties } from 'react';
import type { Outcome } from '../../shared/rules';
import { MovePad } from '../components/MovePad';
import { RoundResult } from '../components/RoundResult';
import { MOVE_GLYPH, MOVE_LABEL } from '../game/moves';
import { REACTION_WINDOW_MS } from '../game/reaction';
import { useMoveHotkeys } from '../hooks/useMoveHotkeys';
import { useReactionGame } from '../hooks/useReactionGame';

export function ReactionMode({ onOutcome }: { onOutcome: (outcome: Outcome) => void }) {
  const { state, start, stop, play } = useReactionGame(onOutcome);
  useMoveHotkeys(play, state.phase === 'reveal');

  const target = state.phase === 'idle' ? null : state.target;
  const timerStyle = { '--window': `${REACTION_WINDOW_MS}ms` } as CSSProperties;

  return (
    <div className="mode">
      <p className="mode-intro">
        The computer shows its move. Beat it within {REACTION_WINDOW_MS / 1000} seconds. Keys are faster than the mouse.
      </p>

      <div className="target" aria-live="assertive">
        {target ? (
          <span className="target-glyph" role="img" aria-label={`Beat ${MOVE_LABEL[target]}`}>
            {MOVE_GLYPH[target]}
          </span>
        ) : (
          <button type="button" className="primary" onClick={start}>
            Start
          </button>
        )}
      </div>

      <div className="timer" aria-hidden="true">
        {state.phase === 'reveal' && <span key={state.round} style={timerStyle} />}
      </div>

      <MovePad
        onPick={play}
        picked={state.phase === 'result' ? state.played : null}
        disabled={state.phase !== 'reveal'}
      />

      <RoundResult
        duel={state.phase === 'result' ? { mine: state.played, theirs: state.target, outcome: state.outcome } : null}
        hint={state.phase === 'reveal' ? 'Quick!' : 'Press Start when you are ready.'}
      />

      {state.phase !== 'idle' && (
        <button type="button" className="link-button" onClick={stop}>
          Stop
        </button>
      )}
    </div>
  );
}
