import type { Score } from '../game/moves';

interface ScoreboardProps {
  score: Score;
  onReset: () => void;
}

export function Scoreboard({ score, onReset }: ScoreboardProps) {
  const played = score.wins + score.draws + score.losses;
  return (
    <div className="scoreboard">
      <dl className="score">
        <div>
          <dt>Wins</dt>
          <dd>{score.wins}</dd>
        </div>
        <div>
          <dt>Draws</dt>
          <dd>{score.draws}</dd>
        </div>
        <div>
          <dt>Losses</dt>
          <dd>{score.losses}</dd>
        </div>
      </dl>
      <button type="button" className="link-button" onClick={onReset} disabled={played === 0}>
        Reset score
      </button>
    </div>
  );
}
