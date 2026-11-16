import { useState } from 'react';
import { decide, randomMove, type Move, type Outcome } from '../../shared/rules';
import { MovePad } from '../components/MovePad';
import { RoundResult } from '../components/RoundResult';
import type { Duel } from '../game/moves';
import { useMoveHotkeys } from '../hooks/useMoveHotkeys';
import { cryptoRandom } from '../lib/browser';

export function ComputerMode({ onOutcome }: { onOutcome: (outcome: Outcome) => void }) {
  const [last, setLast] = useState<Duel | null>(null);

  const play = (mine: Move) => {
    const theirs = randomMove(cryptoRandom);
    const outcome = decide(mine, theirs);
    setLast({ mine, theirs, outcome });
    onOutcome(outcome);
  };

  useMoveHotkeys(play, true);

  return (
    <div className="mode">
      <p className="mode-intro">The computer picks at random with your browser's cryptographic generator, so there is no pattern to learn.</p>
      <MovePad onPick={play} picked={last?.mine ?? null} />
      <RoundResult duel={last} hint="Pick a move, or press Q, W or E." />
    </div>
  );
}
