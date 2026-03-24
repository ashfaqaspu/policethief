// Game Engine — Paper Lots
// Public API exports
export { secureShuffle, distributeRoles, distributeFairRoles, clearRoomHistory, getRolesForPlayerCount } from './roleDistributor';
export { processPoliceGuess, processTimerExpiry, calculateFinalResults } from './scoreManager';
export type { PlayerData } from './scoreManager';
export { GameStateMachine } from './gameState';
export {
  startGame,
  nextRound,
  enterGuessPhase,
  handlePoliceGuess,
  handleTimerExpiry,
  finalizeGame,
  isGameComplete,
  isValidRoundCount,
} from './roundManager';
export type { RoundContext } from './roundManager';
