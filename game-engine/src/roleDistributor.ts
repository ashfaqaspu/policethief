// ============================================================
// Role Distributor — Paper Lots Game Engine
// PRESERVES all original role mappings and scoring logic.
// Implements cryptographic Fisher-Yates shuffle with fairness.
// ============================================================

import crypto from 'crypto';
import { Role, ROLES_MAPPING, MIN_PLAYERS, MAX_PLAYERS } from '@police-thief/shared';

// ──────────────────────────────────────────────────────
// ROOM ROLE HISTORY — Per-room fairness tracking
// Stores { roomCode => { playerId => [role1, role2, ...] } }
// ──────────────────────────────────────────────────────
const roomRoleHistory: Record<string, Record<string, string[]>> = {};

/**
 * Cryptographic Fisher-Yates Shuffle
 * Uses crypto.randomInt for unbiased random distribution.
 * This ensures roles are truly randomly assigned each round.
 */
export function secureShuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Basic role distribution — shuffles roles for given player count.
 * Fallback method without fairness tracking.
 */
export function distributeRoles(playerCount: number): Role[] {
  if (playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) return [];
  return secureShuffle(ROLES_MAPPING[playerCount]);
}

/**
 * Fair role distribution — prevents the same player from getting
 * the same role in consecutive rounds.
 *
 * Algorithm (PRESERVED from original):
 * 1. Generate shuffled roles using Fisher-Yates
 * 2. Check each player's assignment against their history
 * 3. If any player got the same role as last round, re-shuffle (up to 10 tries)
 * 4. After max attempts, use best available assignment
 * 5. Record assignment in history
 *
 * @param playerIds - Ordered array of active player IDs
 * @param roomCode - Room identifier for tracking
 * @returns Shuffled roles array (same order as playerIds)
 */
export function distributeFairRoles(playerIds: string[], roomCode: string): Role[] {
  const playerCount = playerIds.length;
  if (playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) return [];

  const baseRoles = ROLES_MAPPING[playerCount];

  // Initialize room history if needed
  if (!roomRoleHistory[roomCode]) {
    roomRoleHistory[roomCode] = {};
  }
  const history = roomRoleHistory[roomCode];

  // Get last assigned role for each player
  const lastRoles: Record<string, string> = {};
  for (const pid of playerIds) {
    if (history[pid] && history[pid].length > 0) {
      lastRoles[pid] = history[pid][history[pid].length - 1];
    }
  }

  let bestRoles: Role[] | null = null;
  let bestConflicts = Infinity;

  // Try up to 10 shuffles to find a conflict-free assignment
  for (let attempt = 0; attempt < 10; attempt++) {
    const shuffled = secureShuffle(baseRoles);

    // Count how many players got the same role as last round
    let conflicts = 0;
    for (let i = 0; i < playerIds.length; i++) {
      const pid = playerIds[i];
      if (lastRoles[pid] && lastRoles[pid] === shuffled[i].title) {
        conflicts++;
      }
    }

    if (conflicts === 0) {
      bestRoles = shuffled;
      break;
    }

    if (conflicts < bestConflicts) {
      bestConflicts = conflicts;
      bestRoles = shuffled;
    }
  }

  // Record the assignment in history
  for (let i = 0; i < playerIds.length; i++) {
    const pid = playerIds[i];
    if (!history[pid]) history[pid] = [];
    history[pid].push(bestRoles![i].title);

    // Only keep last 5 rounds of history per player
    if (history[pid].length > 5) {
      history[pid].shift();
    }
  }

  return bestRoles!;
}

/**
 * Clear role history for a room (call when game ends).
 */
export function clearRoomHistory(roomCode: string): void {
  delete roomRoleHistory[roomCode];
}

/**
 * Get available roles for a specific player count.
 */
export function getRolesForPlayerCount(playerCount: number): Role[] {
  if (playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) return [];
  return [...ROLES_MAPPING[playerCount]];
}
