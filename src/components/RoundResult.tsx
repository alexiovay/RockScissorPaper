import { MOVE_GLYPH, MOVE_LABEL, OUTCOME_LABEL, type Duel } from '../game/moves';

interface RoundResultProps {
  duel: Duel | null;
  /** Shown while there is no result yet, in the same space so nothing jumps. */
  hint: string;
}

export function RoundResult({ duel, hint }: RoundResultProps) {
  return (
    <div className="round-result" aria-live="polite">
      {duel ? (
        <>
          <p className="outcome" data-outcome={duel.outcome}>
            {OUTCOME_LABEL[duel.outcome]}
          </p>
          <p className="duel">
            <span aria-label={duel.mine ? MOVE_LABEL[duel.mine] : 'Too slow'}>{duel.mine ? MOVE_GLYPH[duel.mine] : '⏱️'}</span>
            <span className="versus">vs</span>
            <span aria-label={MOVE_LABEL[duel.theirs]}>{MOVE_GLYPH[duel.theirs]}</span>
          </p>
        </>
      ) : (
        <p className="hint">{hint}</p>
      )}
    </div>
  );
}
