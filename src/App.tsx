import { useCallback, useState } from 'react';
import type { Outcome } from '../shared/rules';
import { Leaderboard } from './components/Leaderboard';
import { Scoreboard } from './components/Scoreboard';
import { Tabs } from './components/Tabs';
import { EMPTY_SCORE, addOutcome, scoreSchema } from './game/moves';
import { useSessionState } from './hooks/useSessionState';
import { ComputerMode } from './modes/ComputerMode';
import { OnlineMode } from './modes/OnlineMode';
import { ReactionMode } from './modes/ReactionMode';

const MODES = [
  { id: 'computer', label: 'Vs computer' },
  { id: 'reaction', label: 'Reaction' },
  { id: 'online', label: 'Online' },
] as const;

type ModeId = (typeof MODES)[number]['id'];

export function App() {
  const [mode, setMode] = useState<ModeId>('computer');
  const [score, setScore] = useSessionState('rps.score', EMPTY_SCORE, scoreSchema);
  const record = useCallback((outcome: Outcome) => setScore((current) => addOutcome(current, outcome)), [setScore]);

  return (
    <main className="app">
      <header className="masthead">
        <h1>Rock Paper Scissors</h1>
      </header>

      <Tabs label="Game mode" tabs={MODES} selected={mode} onSelect={setMode} panelId="mode-panel" />

      <section id="mode-panel" role="tabpanel" className="panel">
        {mode === 'computer' && <ComputerMode onOutcome={record} />}
        {mode === 'reaction' && <ReactionMode onOutcome={record} />}
        {mode === 'online' && <OnlineMode />}
        {mode !== 'online' && <Scoreboard score={score} onReset={() => setScore(EMPTY_SCORE)} />}
      </section>

      <Leaderboard />
    </main>
  );
}
