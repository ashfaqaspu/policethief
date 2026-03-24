// ============================================================
// Paper Lots Backend — In-Memory Room Manager  
// Manages rooms, players, and game state in memory.
// Used for development and as fallback when DB is unavailable.
// PRESERVES all room logic from original repository.
// ============================================================

import { v4 as uuidv4 } from 'uuid';
import {
  GameState,
  ALLOWED_ROUNDS,
  MIN_PLAYERS,
  MAX_PLAYERS,
  Player,
  Room,
  SafePlayer,
  SafeRoom,
} from '@police-thief/shared';

// In-memory storage
const rooms = new Map<string, Room>();
const players = new Map<string, Player>();

/**
 * Generate a unique 5-character alphanumeric room code.
 */
function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code: string;
  let attempts = 0;
  do {
    code = '';
    for (let i = 0; i < 5; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    attempts++;
  } while (rooms.has(code) && attempts < 50);
  return code;
}

/**
 * Create a safe version of a player (strips role values).
 */
function toSafePlayer(player: Player): SafePlayer {
  return {
    id: player.id,
    name: player.name,
    score: player.score,
    isHost: player.isHost,
    isReady: player.isReady,
    isDisconnected: player.isDisconnected,
    avatarIndex: player.avatarIndex,
    role: player.role ? { title: player.role.title } : null,
  };
}

/**
 * Create safe room data (stripped of role values) for broadcast.
 */
export function toSafeRoom(room: Room): SafeRoom {
  return {
    id: room.id,
    roomCode: room.roomCode,
    hostId: room.hostId,
    players: room.players.map(toSafePlayer),
    currentRound: room.currentRound,
    maxRounds: room.maxRounds,
    state: room.state,
  };
}

/**
 * Create a new room with the given host.
 */
export function createRoom(hostName: string, maxRounds: number): { room: Room; player: Player } {
  if (!hostName || hostName.trim().length < 1 || hostName.trim().length > 20) {
    throw new Error('Invalid host name. Must be 1-20 characters.');
  }
  if (!(ALLOWED_ROUNDS as readonly number[]).includes(maxRounds)) {
    throw new Error('Invalid round count. Must be 3, 6, 9, 12, or 15.');
  }

  const roomCode = generateRoomCode();
  const playerId = uuidv4();

  const hostPlayer: Player = {
    id: playerId,
    name: hostName.trim(),
    score: 0,
    role: null,
    isHost: true,
    isReady: false,
    isDisconnected: false,
    avatarIndex: Math.floor(Math.random() * 20),
    socketId: null,
  };

  const room: Room = {
    id: uuidv4(),
    roomCode,
    hostId: playerId,
    players: [hostPlayer],
    currentRound: 0,
    maxRounds,
    state: GameState.WAITING_FOR_PLAYERS,
    createdAt: new Date(),
  };

  rooms.set(roomCode, room);
  players.set(playerId, hostPlayer);

  return { room, player: hostPlayer };
}

/**
 * Create a new room from matchmaking (predefined players).
 */
export function createMatchmakingRoom(playersList: { socketId: string; playerName: string }[]): Room {
  const roomCode = generateRoomCode();
  const room: Room = {
    id: uuidv4(),
    roomCode,
    hostId: '', // Matchmaking rooms have no host
    players: playersList.map((p, i) => {
      const playerId = uuidv4();
      const player: Player = {
        id: playerId,
        name: p.playerName,
        score: 0,
        role: null,
        isHost: i === 0, // First in list is host
        isReady: true,
        isDisconnected: false,
        avatarIndex: Math.floor(Math.random() * 20),
        socketId: p.socketId,
      };
      players.set(playerId, player);
      return player;
    }),
    currentRound: 1,
    maxRounds: 3, // Default for matchmaking
    state: GameState.ROLE_ASSIGNMENT,
    createdAt: new Date(),
  };

  room.hostId = room.players[0].id;
  rooms.set(roomCode, room);
  return room;
}

/**
 * Join an existing room.
 */
export function joinRoom(playerName: string, roomCode: string): { room: Room; player: Player } {
  if (!playerName || playerName.trim().length < 1 || playerName.trim().length > 20) {
    throw new Error('Invalid player name. Must be 1-20 characters.');
  }

  const code = roomCode.toUpperCase().trim();
  const room = rooms.get(code);
  if (!room) throw new Error('Room not found.');
  if (room.state !== GameState.WAITING_FOR_PLAYERS && room.state !== GameState.LOBBY) {
    throw new Error('Game already in progress.');
  }
  if (room.players.length >= MAX_PLAYERS) {
    throw new Error('Room is full (max 10 players).');
  }

  const duplicate = room.players.find(
    p => p.name.toLowerCase() === playerName.trim().toLowerCase(),
  );
  if (duplicate) throw new Error('Nickname already taken in this room.');

  const playerId = uuidv4();
  const newPlayer: Player = {
    id: playerId,
    name: playerName.trim(),
    score: 0,
    role: null,
    isHost: false,
    isReady: false,
    isDisconnected: false,
    avatarIndex: Math.floor(Math.random() * 20),
    socketId: null,
  };

  room.players.push(newPlayer);
  players.set(playerId, newPlayer);

  return { room, player: newPlayer };
}

/**
 * Get a room by code.
 */
export function getRoom(roomCode: string): Room | undefined {
  return rooms.get(roomCode.toUpperCase());
}

/**
 * Get a player by ID.
 */
export function getPlayer(playerId: string): Player | undefined {
  return players.get(playerId);
}

/**
 * Get active (non-disconnected) players from a room.
 */
export function getActivePlayers(room: Room): Player[] {
  return room.players.filter(p => !p.isDisconnected);
}

/**
 * Remove a player from a room (host only).
 */
export function removePlayer(roomCode: string, targetPlayerId: string, requestingPlayerId: string): Room {
  const room = rooms.get(roomCode);
  if (!room) throw new Error('Room not found.');
  if (room.hostId !== requestingPlayerId) throw new Error('Only the host can remove players.');
  if (room.state !== GameState.WAITING_FOR_PLAYERS && room.state !== GameState.LOBBY) {
    throw new Error('Cannot remove players during a game.');
  }
  if (targetPlayerId === requestingPlayerId) throw new Error('Host cannot remove themselves.');

  const targetIndex = room.players.findIndex(p => p.id === targetPlayerId);
  if (targetIndex === -1) throw new Error('Player not found in room.');

  room.players.splice(targetIndex, 1);
  players.delete(targetPlayerId);

  return room;
}

/**
 * Change the round count (host only).
 */
export function changeRounds(roomCode: string, newMaxRounds: number, requestingPlayerId: string): Room {
  if (!(ALLOWED_ROUNDS as readonly number[]).includes(newMaxRounds)) {
    throw new Error('Invalid round count. Must be 3, 6, 9, 12, or 15.');
  }
  const room = rooms.get(roomCode);
  if (!room) throw new Error('Room not found.');
  if (room.hostId !== requestingPlayerId) throw new Error('Only the host can change rounds.');
  if (room.state !== GameState.WAITING_FOR_PLAYERS && room.state !== GameState.LOBBY) {
    throw new Error('Cannot change rounds during a game.');
  }

  room.maxRounds = newMaxRounds;
  return room;
}

/**
 * Mark player as disconnected.
 */
export function disconnectPlayer(playerId: string): void {
  const player = players.get(playerId);
  if (player) {
    player.isDisconnected = true;
    player.socketId = null;
  }
}

/**
 * Mark player as reconnected.
 */
export function reconnectPlayer(playerId: string, socketId: string): void {
  const player = players.get(playerId);
  if (player) {
    player.isDisconnected = false;
    player.socketId = socketId;
  }
}

/**
 * Remove a player permanently from room (after disconnect timeout).
 */
export function removeDisconnectedPlayer(roomCode: string, playerId: string): Room | null {
  const room = rooms.get(roomCode);
  if (!room) return null;

  room.players = room.players.filter(p => p.id !== playerId);
  players.delete(playerId);

  // Transfer host if needed
  if (room.hostId === playerId && room.players.length > 0) {
    const newHost = room.players[0];
    newHost.isHost = true;
    room.hostId = newHost.id;
  }

  // Delete empty rooms
  if (room.players.length === 0) {
    rooms.delete(roomCode);
    return null;
  }

  return room;
}

/**
 * Check if a game can start.
 */
export function canStartGame(room: Room): boolean {
  const active = getActivePlayers(room);
  return (
    active.length >= MIN_PLAYERS &&
    active.length <= MAX_PLAYERS &&
    (room.state === GameState.WAITING_FOR_PLAYERS || room.state === GameState.LOBBY)
  );
}

/**
 * Check if game should terminate due to low player count.
 */
export function shouldTerminateGame(room: Room): boolean {
  const active = getActivePlayers(room);
  return active.length < MIN_PLAYERS;
}

/**
 * Update room state.
 */
export function updateRoomState(roomCode: string, state: GameState): void {
  const room = rooms.get(roomCode);
  if (room) room.state = state;
}

/**
 * Delete a room entirely.
 */
export function deleteRoom(roomCode: string): void {
  const room = rooms.get(roomCode);
  if (room) {
    for (const p of room.players) {
      players.delete(p.id);
    }
    rooms.delete(roomCode);
  }
}

/**
 * Get all active rooms (for admin/debugging).
 */
export function getAllRooms(): Room[] {
  return Array.from(rooms.values());
}

/**
 * Toggle player ready status.
 */
export function setPlayerReady(playerId: string, isReady: boolean): void {
  const player = players.get(playerId);
  if (player) player.isReady = isReady;
}
