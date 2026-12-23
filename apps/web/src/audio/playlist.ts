// The order of the background music (specs/027 FR-004): shuffled rounds, every track once per
// round, and never the same one twice in a row across rounds.

export interface Playlist<T> {
  next(): T;
}

export function createPlaylist<T>(items: readonly [T, ...T[]], rng: () => number): Playlist<T> {
  let round: T[] = [];
  let last: T | null = null;

  const shuffled = (): T[] => {
    const pool = [...items];
    const order: T[] = [];
    while (pool.length > 0) order.push(...pool.splice(Math.floor(rng() * pool.length), 1));
    // The round must not open with the track that has just played.
    if (order.length > 1 && order[0] === last) order.push(...order.splice(0, 1));
    return order;
  };

  return {
    next() {
      if (round.length === 0) round = shuffled();
      last = round.shift() ?? items[0];
      return last;
    },
  };
}
