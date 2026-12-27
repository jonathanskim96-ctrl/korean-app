export interface Audio {
  source(text: string): 'clip' | 'device' | null;
  play(text: string): Promise<'clip' | 'device' | 'unavailable'>;
  flag(text: string): Promise<void>;
  stop(): void;
}
