// Interface stub for TDD (T012); implemented in T013.
export interface Route {
  home: { lat: number; lon: number };
  stops: { id: string }[];
}

export class RouteValidationError extends Error {
  readonly path: string;
  readonly reason: string;

  constructor(path: string, reason: string) {
    super(`${path}: ${reason}`);
    this.name = 'RouteValidationError';
    this.path = path;
    this.reason = reason;
  }
}

export function parseRoute(_input: unknown): Route {
  throw new Error('parseRoute: not implemented');
}
