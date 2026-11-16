import { useCallback, useEffect, useRef, useState } from 'react';
import { matchStateSchema, type MatchState, type MatchView } from '../../shared/protocol';
import type { Move } from '../../shared/rules';
import { api, messageOf } from '../lib/api';
import { guessCountry } from '../lib/browser';

export type OnlineState =
  | { connection: 'offline'; error: string | null }
  | { connection: 'joining' }
  | { connection: 'online'; match: MatchState; error: string | null };

/**
 * One online match: join over HTTP, then the server pushes every change over
 * Server-Sent Events. Responses and events can overtake each other, so each
 * state carries a revision and only a newer one replaces what is on screen.
 */
export function useOnlineMatch() {
  const [state, setState] = useState<OnlineState>({ connection: 'offline', error: null });
  const sourceRef = useRef<EventSource | null>(null);
  const nameRef = useRef('');

  const apply = useCallback((match: MatchState) => {
    setState((current) =>
      current.connection === 'online' && current.match.revision > match.revision
        ? current
        : { connection: 'online', match, error: null },
    );
  }, []);

  const fail = useCallback((error: unknown) => {
    setState((current) => (current.connection === 'online' ? { ...current, error: messageOf(error) } : current));
  }, []);

  const closeStream = useCallback(() => {
    sourceRef.current?.close();
    sourceRef.current = null;
  }, []);

  const openStream = useCallback(() => {
    if (sourceRef.current) return;
    const source = api.events();
    source.addEventListener('state', (event) => {
      const parsed = matchStateSchema.safeParse(safeJson((event as MessageEvent<string>).data));
      if (parsed.success) apply(parsed.data);
    });
    source.onerror = () => {
      // EventSource reconnects by itself; CLOSED means the server refused us for good.
      if (source.readyState !== EventSource.CLOSED) return;
      sourceRef.current = null;
      setState({ connection: 'offline', error: 'The connection to the game was lost. Join again to keep playing.' });
    };
    sourceRef.current = source;
  }, [apply]);

  const join = useCallback(
    async (name: string) => {
      nameRef.current = name;
      setState((current) => (current.connection === 'online' ? current : { connection: 'joining' }));
      try {
        apply(await api.join({ name, country: guessCountry() }));
        openStream();
      } catch (error) {
        setState({ connection: 'offline', error: messageOf(error) });
      }
    },
    [apply, openStream],
  );

  const playAgain = useCallback(() => join(nameRef.current), [join]);

  const move = useCallback(
    async (move: Move) => {
      // Show the pick at once; the server confirms (or rejects) in the background.
      setState((current) =>
        current.connection === 'online' && current.match.view.status === 'playing' && current.match.view.myMove === null
          ? { ...current, match: { ...current.match, view: { ...current.match.view, myMove: move } } }
          : current,
      );
      try {
        apply(await api.move(move));
      } catch (error) {
        setState((current) => withoutPendingMove(current, move));
        fail(error);
      }
    },
    [apply, fail],
  );

  const leave = useCallback(async () => {
    closeStream();
    setState({ connection: 'offline', error: null });
    await api.leave().catch(() => undefined);
  }, [closeStream]);

  // Leaving the page or this mode frees the opponent instead of leaving them waiting.
  useEffect(() => {
    const onPageHide = () => {
      if (sourceRef.current) api.leaveOnUnload();
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      if (sourceRef.current) {
        closeStream();
        api.leaveOnUnload();
      }
    };
  }, [closeStream]);

  return { state, join, playAgain, move, leave };
}

function withoutPendingMove(state: OnlineState, move: Move): OnlineState {
  if (state.connection !== 'online') return state;
  const view: MatchView = state.match.view;
  if (view.status !== 'playing' || view.myMove !== move) return state;
  return { ...state, match: { ...state.match, view: { ...view, myMove: null } } };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
