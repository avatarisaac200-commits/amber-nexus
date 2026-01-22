
export interface GuessResult {
  guess: string;
  dead: number;
  injured: number;
  timestamp: number;
  flagged?: boolean; // New property for marking important guesses
}

export enum GameMode {
  OFFLINE = 'OFFLINE',
  ONLINE = 'ONLINE'
}

export enum GameStatus {
  ONBOARDING = 'ONBOARDING',
  IDLE = 'IDLE',
  MATCHMAKING = 'MATCHMAKING',
  SETUP = 'SETUP',
  PLAYING = 'PLAYING',
  WON = 'WON',
  LOST = 'LOST',
  ERROR = 'ERROR'
}

export type Difficulty = 'NOOB' | 'INTERMEDIATE' | 'EXPERT';

export interface UserProfile {
  name: string;
  uid: string;
  elo: number;
  difficulty: Difficulty;
}

export interface GameState {
  playerTargetSet: boolean;
  opponentTargetSet: boolean;
  playerHistory: GuessResult[];
  opponentHistory: GuessResult[];
  status: GameStatus;
  mode: GameMode | null;
  activeTurn: 'PLAYER' | 'OPPONENT';
  playerTime: number;
  opponentTime: number;
  roomId: string | null;
  logs: string[];
  neuralLinkActive: boolean;
}
