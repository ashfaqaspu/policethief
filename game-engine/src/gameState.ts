// ============================================================
// Game State Machine — Paper Lots Game Engine
// Controls all valid state transitions for game flow.
// ============================================================

import { GameState } from '@police-thief/shared';

// Valid state transitions
const VALID_TRANSITIONS: Record<GameState, GameState[]> = {
  [GameState.WAITING_FOR_PLAYERS]: [GameState.LOBBY],
  [GameState.LOBBY]: [GameState.ROLE_ASSIGNMENT, GameState.WAITING_FOR_PLAYERS],
  [GameState.ROLE_ASSIGNMENT]: [GameState.ROLE_REVEAL],
  [GameState.ROLE_REVEAL]: [GameState.GUESS_PHASE],
  [GameState.GUESS_PHASE]: [GameState.ROUND_RESULT, GameState.GAME_FINISHED],
  [GameState.ROUND_RESULT]: [GameState.NEXT_ROUND, GameState.GAME_FINISHED],
  [GameState.NEXT_ROUND]: [GameState.ROLE_ASSIGNMENT],
  [GameState.GAME_FINISHED]: [GameState.WAITING_FOR_PLAYERS],
};

export class GameStateMachine {
  private currentState: GameState;
  private listeners: Array<(from: GameState, to: GameState) => void> = [];

  constructor(initialState: GameState = GameState.WAITING_FOR_PLAYERS) {
    this.currentState = initialState;
  }

  /**
   * Get current game state.
   */
  getState(): GameState {
    return this.currentState;
  }

  /**
   * Check if a transition to the target state is valid.
   */
  canTransition(to: GameState): boolean {
    return VALID_TRANSITIONS[this.currentState]?.includes(to) ?? false;
  }

  /**
   * Transition to a new state. Throws if transition is invalid.
   */
  transition(to: GameState): void {
    if (!this.canTransition(to)) {
      throw new Error(
        `Invalid state transition: ${this.currentState} → ${to}. ` +
        `Valid transitions: ${VALID_TRANSITIONS[this.currentState]?.join(', ') || 'none'}`
      );
    }
    const from = this.currentState;
    this.currentState = to;
    this.listeners.forEach(fn => fn(from, to));
  }

  /**
   * Force-set a state (for recovery/termination scenarios).
   */
  forceState(state: GameState): void {
    const from = this.currentState;
    this.currentState = state;
    this.listeners.forEach(fn => fn(from, state));
  }

  /**
   * Register a state change listener.
   */
  onStateChange(listener: (from: GameState, to: GameState) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  /**
   * Check if game is in a playable state (not waiting/finished).
   */
  isPlaying(): boolean {
    return ![GameState.WAITING_FOR_PLAYERS, GameState.LOBBY, GameState.GAME_FINISHED].includes(
      this.currentState,
    );
  }

  /**
   * Check if game is finished.
   */
  isFinished(): boolean {
    return this.currentState === GameState.GAME_FINISHED;
  }

  /**
   * Reset state machine to initial state.
   */
  reset(): void {
    this.forceState(GameState.WAITING_FOR_PLAYERS);
  }
}
