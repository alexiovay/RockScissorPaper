import type { Response } from 'express';

/**
 * Server-Sent Events, one stream per open tab. Moves are pushed the moment
 * they happen instead of every client polling the server once a second.
 */
export class EventHub {
  readonly #streams = new Map<string, Set<Response>>();

  add(playerId: string, res: Response): () => void {
    let streams = this.#streams.get(playerId);
    if (!streams) {
      streams = new Set();
      this.#streams.set(playerId, streams);
    }
    streams.add(res);

    return () => {
      streams.delete(res);
      if (streams.size === 0) this.#streams.delete(playerId);
    };
  }

  send(playerId: string, event: string, data: unknown): void {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of this.#streams.get(playerId) ?? []) res.write(payload);
  }

  closeAll(): void {
    for (const streams of this.#streams.values()) {
      for (const res of streams) res.end();
    }
    this.#streams.clear();
  }
}
