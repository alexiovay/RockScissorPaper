import { MOVES, type Move } from '../../shared/rules';
import { MOVE_GLYPH, MOVE_KEY, MOVE_LABEL } from '../game/moves';

interface MovePadProps {
  onPick: (move: Move) => void;
  picked?: Move | null;
  disabled?: boolean;
}

export function MovePad({ onPick, picked = null, disabled = false }: MovePadProps) {
  return (
    <div className="move-pad" role="group" aria-label="Your move">
      {MOVES.map((move) => (
        <button
          key={move}
          type="button"
          className="move"
          data-picked={picked === move || undefined}
          data-dimmed={(picked !== null && picked !== move) || undefined}
          disabled={disabled}
          aria-keyshortcuts={MOVE_KEY[move]}
          onClick={() => onPick(move)}
        >
          <span className="move-glyph" aria-hidden="true">
            {MOVE_GLYPH[move]}
          </span>
          <span className="move-label">{MOVE_LABEL[move]}</span>
          <kbd className="move-key">{MOVE_KEY[move]}</kbd>
        </button>
      ))}
    </div>
  );
}
