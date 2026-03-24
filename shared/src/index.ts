// ============================================================
// Paper Lots — Shared Types & Constants
// All gameplay rules, roles, and scoring are PRESERVED EXACTLY
// from the original repository.
// ============================================================

// ──────────────────────────────────────────────────────
// GAME STATES — Controlled state machine
// ──────────────────────────────────────────────────────
export enum GameState {
  WAITING_FOR_PLAYERS = 'WAITING_FOR_PLAYERS',
  LOBBY = 'LOBBY',
  ROLE_ASSIGNMENT = 'ROLE_ASSIGNMENT',
  ROLE_REVEAL = 'ROLE_REVEAL',
  GUESS_PHASE = 'GUESS_PHASE',
  ROUND_RESULT = 'ROUND_RESULT',
  NEXT_ROUND = 'NEXT_ROUND',
  GAME_FINISHED = 'GAME_FINISHED',
}

// ──────────────────────────────────────────────────────
// ROLE DEFINITIONS — PRESERVED EXACTLY
// ──────────────────────────────────────────────────────
export interface Role {
  title: string;
  value: number;
}

// Exact role mappings from the original game
export const ROLES_MAPPING: Record<number, Role[]> = {
  4: [
    { title: 'King', value: 1000 },
    { title: 'Minister', value: 500 },
    { title: 'Police', value: 250 },
    { title: 'Thief', value: 0 },
  ],
  5: [
    { title: 'King', value: 1000 },
    { title: 'Queen', value: 750 },
    { title: 'Minister', value: 500 },
    { title: 'Police', value: 250 },
    { title: 'Thief', value: 0 },
  ],
  6: [
    { title: 'King', value: 1000 },
    { title: 'Queen', value: 750 },
    { title: 'Minister', value: 500 },
    { title: 'Police', value: 250 },
    { title: 'Beggar', value: 100 },
    { title: 'Thief', value: 0 },
  ],
  7: [
    { title: 'King', value: 2000 },
    { title: 'Queen', value: 1500 },
    { title: 'Prime Minister', value: 1000 },
    { title: 'Minister', value: 750 },
    { title: 'Police', value: 500 },
    { title: 'Beggar', value: 250 },
    { title: 'Thief', value: 0 },
  ],
  8: [
    { title: 'King', value: 2000 },
    { title: 'Prince', value: 1750 },
    { title: 'Queen', value: 1500 },
    { title: 'Prime Minister', value: 1000 },
    { title: 'Minister', value: 750 },
    { title: 'Police', value: 500 },
    { title: 'Beggar', value: 250 },
    { title: 'Thief', value: 0 },
  ],
  9: [
    { title: 'King', value: 2000 },
    { title: 'Prince', value: 1750 },
    { title: 'Queen', value: 1500 },
    { title: 'Princess', value: 1250 },
    { title: 'Prime Minister', value: 1000 },
    { title: 'Minister', value: 750 },
    { title: 'Police', value: 500 },
    { title: 'Beggar', value: 250 },
    { title: 'Thief', value: 0 },
  ],
  10: [
    { title: 'King', value: 2000 },
    { title: 'Prince', value: 1750 },
    { title: 'Queen', value: 1500 },
    { title: 'Princess', value: 1250 },
    { title: 'Prime Minister', value: 1000 },
    { title: 'Minister', value: 750 },
    { title: 'Police', value: 500 },
    { title: 'Beggar', value: 250 },
    { title: 'Beggar', value: 100 },
    { title: 'Thief', value: 0 },
  ],
};

// ──────────────────────────────────────────────────────
// GAME CONSTANTS — PRESERVED
// ──────────────────────────────────────────────────────
export const ALLOWED_ROUNDS = [3, 6, 9, 12, 15] as const;
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;
export const GUESS_TIMER_SECONDS = 20;
export const DISCONNECT_TIMEOUT_SECONDS = 30;
export const MATCHMAKING_CHECK_INTERVAL_MS = 3000;
export const ROLE_REVEAL_DURATION_MS = 5000;

// ──────────────────────────────────────────────────────
// PLAYER TYPES
// ──────────────────────────────────────────────────────
export interface Player {
  id: string;
  name: string;
  score: number;
  role: Role | null;
  isHost: boolean;
  isReady: boolean;
  isDisconnected: boolean;
  avatarIndex: number;
  socketId: string | null;
}

export interface SafePlayer {
  id: string;
  name: string;
  score: number;
  isHost: boolean;
  isReady: boolean;
  isDisconnected: boolean;
  avatarIndex: number;
  role: { title: string } | null; // value stripped for security
}

// ──────────────────────────────────────────────────────
// ROOM TYPES
// ──────────────────────────────────────────────────────
export interface Room {
  id: string;
  roomCode: string;
  hostId: string;
  players: Player[];
  currentRound: number;
  maxRounds: number;
  state: GameState;
  createdAt: Date;
}

export interface SafeRoom {
  id: string;
  roomCode: string;
  hostId: string;
  players: SafePlayer[];
  currentRound: number;
  maxRounds: number;
  state: GameState;
}

// ──────────────────────────────────────────────────────
// ROUND HISTORY
// ──────────────────────────────────────────────────────
export interface RoundHistoryEntry {
  roundNumber: number;
  roles: Array<{
    playerId: string;
    playerName: string;
    role: string;
    value: number;
  }>;
  policeId: string;
  policeName: string;
  thiefId: string;
  thiefName: string;
  guessedPlayerId: string | null;
  guessedPlayerName: string | null;
  isCorrect: boolean;
  timerExpired: boolean;
  scores: Record<string, number>;
}

export interface GuessResult {
  isCorrect: boolean;
  resultMessage: string;
  roundHistory: RoundHistoryEntry;
  scores: Record<string, number>;
}

// ──────────────────────────────────────────────────────
// LEADERBOARD
// ──────────────────────────────────────────────────────
export interface LeaderboardEntry {
  id: string;
  playerName: string;
  totalScore: number;
  gamesPlayed: number;
  wins: number;
}

// ──────────────────────────────────────────────────────
// SOCKET EVENTS — Client → Server
// ──────────────────────────────────────────────────────
export enum ClientEvent {
  JOIN_ROOM = 'join_room',
  PLAY_ONLINE = 'play_online',
  CANCEL_MATCHMAKING = 'cancel_matchmaking',
  PLAYER_READY = 'player_ready',
  REMOVE_PLAYER = 'remove_player',
  CHANGE_ROUNDS = 'change_rounds',
  START_GAME = 'start_game',
  NEXT_ROUND = 'next_round',
  POLICE_GUESS = 'police_guess',
  TIMER_EXPIRED = 'timer_expired',
  EMOJI_REACTION = 'emoji_reaction',
}

// ──────────────────────────────────────────────────────
// SOCKET EVENTS — Server → Client
// ──────────────────────────────────────────────────────
export enum ServerEvent {
  PLAYER_JOINED = 'player_joined',
  PLAYER_DISCONNECT = 'player_disconnect',
  PLAYER_RECONNECT = 'player_reconnect',
  PLAYER_REMOVED = 'player_removed',
  MATCH_FOUND = 'match_found',
  MATCHMAKING_STATUS = 'matchmaking_status',
  ROUNDS_CHANGED = 'rounds_changed',
  GAME_STARTED = 'game_started',
  YOUR_ROLE = 'your_role',
  ROLE_REVEAL = 'role_reveal',
  ROUND_RESULT = 'round_result',
  SCORE_UPDATE = 'score_update',
  NEXT_ROUND = 'next_round',
  GAME_OVER = 'game_over',
  HOST_CHANGED = 'host_changed',
  ERROR_EVENT = 'error_event',
  EMOJI_REACTION = 'emoji_reaction',
}

// ──────────────────────────────────────────────────────
// EMOJI REACTIONS — PRESERVED
// ──────────────────────────────────────────────────────
export const ALLOWED_EMOJIS = [
  '😂', '😮', '🤔', '👏', '😡', '🎉',
  '💀', '🔥', '👀', '❤️', '😎', '🤯',
] as const;

// ──────────────────────────────────────────────────────
// ROLE EMOJI MAPPING — for UI display
// ──────────────────────────────────────────────────────
export const ROLE_EMOJIS: Record<string, string> = {
  'King': '👑',
  'Queen': '👸',
  'Prince': '🤴',
  'Princess': '👰',
  'Prime Minister': '🏛️',
  'Minister': '📜',
  'Police': '🚔',
  'Beggar': '🥣',
  'Thief': '🦹',
};

// ──────────────────────────────────────────────────────
// ROLE COLORS — for UI display
// ──────────────────────────────────────────────────────
export const ROLE_COLORS: Record<string, string> = {
  'King': '#FFD700',
  'Queen': '#FF69B4',
  'Prince': '#4169E1',
  'Princess': '#DDA0DD',
  'Prime Minister': '#8B4513',
  'Minister': '#2E8B57',
  'Police': '#1E90FF',
  'Beggar': '#A0522D',
  'Thief': '#DC143C',
};
