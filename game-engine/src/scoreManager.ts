// ============================================================
// Score Manager — Paper Lots Game Engine
// PRESERVES all original scoring logic exactly.
//
// Scoring Rules (from original):
// - Police guesses correctly → Police gets their role value
// - Police guesses wrong → Thief gets Police's role value
// - Timer expires → Thief gets Police's role value  
// - All other players always get their own role value
// ============================================================

import { Role, RoundHistoryEntry, GuessResult } from '@police-thief/shared';

export interface PlayerData {
  id: string;
  name: string;
  score: number;
  role: Role;
  isDisconnected: boolean;
}

/**
 * Process the police guess and distribute scores for the round.
 * Returns full round result data including round history entry.
 *
 * SCORING LOGIC — PRESERVED EXACTLY:
 * - If police guesses correctly: police gets police's role value
 * - If police guesses wrong: thief gets police's role value
 * - All non-police, non-thief players get their own role value
 */
export function processPoliceGuess(
  players: PlayerData[],
  guessedPlayerId: string,
  policePlayerId: string,
  roundNumber: number,
): GuessResult | null {
  const activePlayers = players.filter(p => !p.isDisconnected);
  const guessedPlayer = activePlayers.find(p => p.id === guessedPlayerId);
  const policePlayer = activePlayers.find(p => p.id === policePlayerId);
  const thiefPlayer = activePlayers.find(p => p.role?.title === 'Thief');

  if (!guessedPlayer || !policePlayer || !thiefPlayer) return null;
  if (policePlayer.role?.title !== 'Police') return null;

  const isCorrect = guessedPlayer.id === thiefPlayer.id;
  const policeBaseScore = policePlayer.role.value;
  let resultMessage = '';
  const roundScores: Record<string, number> = {};

  if (isCorrect) {
    policePlayer.score += policeBaseScore;
    roundScores[policePlayer.name] = policeBaseScore;
    resultMessage = `Police (${policePlayer.name}) correctly caught the Thief (${thiefPlayer.name})!`;
  } else {
    thiefPlayer.score += policeBaseScore;
    roundScores[thiefPlayer.name] = policeBaseScore;
    resultMessage = `Police (${policePlayer.name}) guessed wrong! The Thief was ${thiefPlayer.name}. Thief escapes with ${policeBaseScore} points!`;
  }

  // Add scores to everyone else who isn't Police or Thief
  for (const p of activePlayers) {
    if (p.role.title !== 'Police' && p.role.title !== 'Thief') {
      p.score += p.role.value;
      roundScores[p.name] = (roundScores[p.name] || 0) + p.role.value;
    }
  }

  const roundHistory: RoundHistoryEntry = {
    roundNumber,
    roles: activePlayers.map(p => ({
      playerId: p.id,
      playerName: p.name,
      role: p.role.title,
      value: p.role.value,
    })),
    policeId: policePlayer.id,
    policeName: policePlayer.name,
    thiefId: thiefPlayer.id,
    thiefName: thiefPlayer.name,
    guessedPlayerId: guessedPlayer.id,
    guessedPlayerName: guessedPlayer.name,
    isCorrect,
    timerExpired: false,
    scores: roundScores,
  };

  return { isCorrect, resultMessage, roundHistory, scores: roundScores };
}

/**
 * Process timer expiry — thief auto-wins the round.
 *
 * SCORING LOGIC — PRESERVED EXACTLY:
 * - Thief gets police's role value
 * - All non-police, non-thief players get their own role value
 */
export function processTimerExpiry(
  players: PlayerData[],
  policePlayerId: string,
  roundNumber: number,
): GuessResult | null {
  const activePlayers = players.filter(p => !p.isDisconnected);
  const thiefPlayer = activePlayers.find(p => p.role?.title === 'Thief');
  const policePlayer = activePlayers.find(p => p.id === policePlayerId);

  if (!thiefPlayer || !policePlayer) return null;
  if (policePlayer.role?.title !== 'Police') return null;

  const policeBaseScore = policePlayer.role.value;
  const roundScores: Record<string, number> = {};

  // Thief gets police score
  thiefPlayer.score += policeBaseScore;
  roundScores[thiefPlayer.name] = policeBaseScore;

  // Everyone else gets their role value
  for (const p of activePlayers) {
    if (p.role.title !== 'Police' && p.role.title !== 'Thief') {
      p.score += p.role.value;
      roundScores[p.name] = (roundScores[p.name] || 0) + p.role.value;
    }
  }

  const resultMessage = `Time expired! Police took too long. The Thief (${thiefPlayer.name}) escapes with ${policeBaseScore} points!`;

  const roundHistory: RoundHistoryEntry = {
    roundNumber,
    roles: activePlayers.map(p => ({
      playerId: p.id,
      playerName: p.name,
      role: p.role.title,
      value: p.role.value,
    })),
    policeId: policePlayer.id,
    policeName: policePlayer.name,
    thiefId: thiefPlayer.id,
    thiefName: thiefPlayer.name,
    guessedPlayerId: null,
    guessedPlayerName: null,
    isCorrect: false,
    timerExpired: true,
    scores: roundScores,
  };

  return { isCorrect: false, resultMessage, roundHistory, scores: roundScores };
}

/**
 * Calculate final game results and determine winner.
 */
export function calculateFinalResults(
  players: PlayerData[],
): { winner: string | null; scores: Record<string, number> } {
  const activePlayers = players.filter(p => !p.isDisconnected);
  const scores: Record<string, number> = {};
  let topScore = -1;
  let winner: string | null = null;

  for (const p of activePlayers) {
    scores[p.name] = p.score;
    if (p.score > topScore) {
      topScore = p.score;
      winner = p.name;
    }
  }

  return { winner, scores };
}
