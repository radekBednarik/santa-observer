// Interface stub for TDD (T032); implemented in T033.
export interface AppConfig {
  tilesUrl: string;
  glyphsUrl: string;
  attribution: string;
}

export const DEFAULT_CONFIG: AppConfig = {
  tilesUrl: '',
  glyphsUrl: '',
  attribution: '',
};

export function loadConfig(_fetchImpl?: (url: string) => Promise<Response>): Promise<AppConfig> {
  return Promise.reject(new Error('loadConfig: not implemented'));
}
