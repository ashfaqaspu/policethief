// ============================================================
// Round Manager — Paper Lots Game Engine
// Manages round lifecycle, role assignment, and transitions.
// ============================================================

import { GameState, ALLOWED_ROUNDS, MIN_PLAYERS, MAX_PLAYERS, Role } from '@police-thief/shared';
import { distributeFairRoles, clearRoomHistory } from './roleDistributor';
import { GameStateMachine } from './gameState';
import { PlayerData, processPoliceGuess, processTimerExpiry, calculateFinalResults } from './scoreManager';

export interface RoundContext {
  roomCode: string;
  currentRound: number;
  maxRounds: number;
  players: PlayerData[];
  stateMachine: GameStateMachine;
}

/**
 * Start a new game — initialize round 1 and assign roles.
 */
export function startGame(ctx: RoundContext): {
  roles: Role[];
  playerRoles: Map<string, Role>;
} {
  const activePlayers = ctx.players.filter(p => !p.isDisconnected);

  if (activePlayers.length < MIN_PLAYERS) {
    throw new Error(`Need at least ${MIN_PLAYERS} players to start.`);
  }
  if (activePlayers.length > MAX_PLAYERS) {
    throw new Error(`Too many players (max ${MAX_PLAYERS}).`);
  }

  ctx.currentRound = 1;
  ctx.stateMachine.transition(GameState.LOBBY);
  ctx.stateMachine.transition(GameState.ROLE_ASSIGNMENT);

  const playerIds = activePlayers.map(p => p.id);
  const roles = distributeFairRoles(playerIds, ctx.roomCode);

  const playerRoles = new Map<string, Role>();
  for (let i = 0; i < activePlayers.length; i++) {
    activePlayers[i].role = roles[i];
    playerRoles.set(activePlayers[i].id, roles[i]);
  }

  ctx.stateMachine.transition(GameState.ROLE_REVEAL);

  return { roles, playerRoles };
}

/**
 * Advance to the next round — reassign roles.
 */
export function nextRound(ctx: RoundContext): {
  roles: Role[];
  playerRoles: Map<string, Role>;
} | null {
  const activePlayers = ctx.players.filter(p => !p.isDisconnected);

  if (activePlayers.length < MIN_PLAYERS) {
    ctx.stateMachine.forceState(GameState.GAME_FINISHED);
    clearRoomHistory(ctx.roomCode);
    return null;
  }

  if (ctx.currentRound >= ctx.maxRounds) {
    return null;
  }

  ctx.currentRound += 1;

  // Transition through the state machine
  if (ctx.stateMachine.getState() === GameState.ROUND_RESULT) {
    ctx.stateMachine.transition(GameState.NEXT_ROUND);
  }
  ctx.stateMachine.transition(GameState.ROLE_ASSIGNMENT);

  const playerIds = activePlayers.map(p => p.id);
  const roles = distributeFairRoles(playerIds, ctx.roomCode);

  const playerRoles = new Map<string, Role>();
  for (let i = 0; i < activePlayers.length; i++) {
    activePlayers[i].role = roles[i];
    playerRoles.set(activePlayers[i].id, roles[i]);
  }

  ctx.stateMachine.transition(GameState.ROLE_REVEAL);

  return { roles, playerRoles };
}

/**
 * Handle the guess phase — transition state for police guessing.
 */
export function enterGuessPhase(ctx: RoundContext): void {
  ctx.stateMachine.transition(GameState.GUESS_PHASE);
}

/**
 * Process a police guess in the current round.
 */
export function handlePoliceGuess(
  ctx: RoundContext,
  guessedPlayerId: string,
  policePlayerId: string,
) {
  const result = processPoliceGuess(
    ctx.players,
    guessedPlayerId,
    policePlayerId,
    ctx.currentRound,
  );

  if (result) {
    if (ctx.currentRound >= ctx.maxRounds) {
      ctx.stateMachine.forceState(GameState.ROUND_RESULT);
    } else {
      ctx.stateMachine.forceState(GameState.ROUND_RESULT);
    }
  }

  return result;
}

/**
 * Process timer expiry for the current round.
 */
export function handleTimerExpiry(
  ctx: RoundContext,
  policePlayerId: string,
) {
  const result = processTimerExpiry(
    ctx.players,
    policePlayerId,
    ctx.currentRound,
  );

  if (result) {
    ctx.stateMachine.forceState(GameState.ROUND_RESULT);
  }

  return result;
}

/**
 * Finalize the game and calculate results.
 */
export function finalizeGame(ctx: RoundContext) {
  ctx.stateMachine.forceState(GameState.GAME_FINISHED);
  clearRoomHistory(ctx.roomCode);
  return calculateFinalResults(ctx.players);
}

/**
 * Check if max rounds have been exceeded.
 */
export function isGameComplete(ctx: RoundContext): boolean {
  return ctx.currentRound >= ctx.maxRounds;
}

/**
 * Validate round count setting.
 */
export function isValidRoundCount(rounds: number): boolean {
  return (ALLOWED_ROUNDS as readonly number[]).includes(rounds);
}
