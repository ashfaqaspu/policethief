// ============================================================
// Paper Lots Backend — WebSocket Handler (Game Socket)
// Core real-time multiplayer communication layer.
// PRESERVES all original socket events and game flow.
// ============================================================

import { Server, Socket } from 'socket.io';
import {
  GameState,
  ClientEvent,
  ServerEvent,
  MIN_PLAYERS,
  MAX_PLAYERS,
  ALLOWED_EMOJIS,
  DISCONNECT_TIMEOUT_SECONDS,
} from '@police-thief/shared';
import {
  distributeFairRoles,
  clearRoomHistory,
  GameStateMachine,
  PlayerData,
} from '@police-thief/game-engine';
import { processPoliceGuess, processTimerExpiry, calculateFinalResults } from '@police-thief/game-engine';
import * as RoomManager from '../services/roomManager';

// In-memory maps
const disconnectTimers: Record<string, NodeJS.Timeout> = {};
const roundLocks: Record<string, boolean> = {};
const socketToPlayer: Record<string, { playerId: string; roomCode: string }> = {};

/**
 * Convert room players to PlayerData format for the game engine.
 */
function toPlayerData(room: ReturnType<typeof RoomManager.getRoom>): PlayerData[] {
  if (!room) return [];
  return room.players.map(p => ({
    id: p.id,
    name: p.name,
    score: p.score,
    role: p.role!,
    isDisconnected: p.isDisconnected,
  }));
}

export default function setupSockets(io: Server): void {
  // ──────────────────────────────────────────────────────
  // CONNECTION HANDLER
  // ──────────────────────────────────────────────────────
  io.on('connection', (socket: Socket) => {
    console.log('Client connected:', socket.id);

    // ───── CREATE ROOM ─────
    socket.on(ClientEvent.CREATE_ROOM, ({ playerName, maxRounds }: { playerName: string; maxRounds: number }) => {
      console.log(`CREATE_ROOM requested by ${playerName} (maxRounds: ${maxRounds})`);
      try {
        const { room, player } = RoomManager.createRoom(playerName, maxRounds || 3);
        const roomCode = room.roomCode;
        console.log(`Room ${roomCode} created successfully for ${playerName}`);

        socket.join(roomCode);
        (socket as any).playerId = player.id;
        (socket as any).roomCode = roomCode;
        socketToPlayer[socket.id] = { playerId: player.id, roomCode };
        player.socketId = socket.id;

        socket.emit(ServerEvent.ROOM_CREATED, { roomCode, playerId: player.id });
        socket.emit(ServerEvent.JOIN_SUCCESS, { roomCode, playerId: player.id });
        socket.emit(ServerEvent.PLAYER_JOINED, RoomManager.toSafeRoom(room));
      } catch (e: any) {
        socket.emit(ServerEvent.ERROR_EVENT, { message: e.message });
      }
    });

    // ───── JOIN ROOM ─────
    socket.on(ClientEvent.JOIN_ROOM, ({ roomCode, playerName, playerId }: { roomCode: string; playerName?: string; playerId?: string }) => {
      console.log(`JOIN_ROOM requested for room ${roomCode} by name: ${playerName}, id: ${playerId}`);
      try {
        if (!roomCode) return;
        let room = RoomManager.getRoom(roomCode);
        let player;

        if (!room) {
          console.log(`Join failed: Room ${roomCode} not found`);
          socket.emit(ServerEvent.ERROR_EVENT, { message: 'Room not found.' });
          return;
        }

        if (playerId) {
          player = RoomManager.getPlayer(playerId);
        }

        if (!player && playerName) {
          const result = RoomManager.joinRoom(playerName, roomCode);
          player = result.player;
          room = result.room;
        }

        if (!player) {
           socket.emit(ServerEvent.ERROR_EVENT, { message: 'Player not found and no nickname provided.' });
           return;
        }

        socket.join(roomCode);
        (socket as any).playerId = player.id;
        (socket as any).roomCode = roomCode;
        socketToPlayer[socket.id] = { playerId: player.id, roomCode };
        player.socketId = socket.id;
        console.log(`Player ${player.name} (${player.id}) joined room ${roomCode}`);

        socket.emit(ServerEvent.JOIN_SUCCESS, { roomCode, playerId: player.id });
        io.to(roomCode).emit(ServerEvent.PLAYER_JOINED, RoomManager.toSafeRoom(room));
      } catch (e: any) {
        socket.emit(ServerEvent.ERROR_EVENT, { message: e.message });
      }
    });

    // ───── PLAYER READY ─────
    socket.on(ClientEvent.PLAYER_READY, ({ roomCode, playerId, isReady }: any) => {
      try {
        RoomManager.setPlayerReady(playerId, isReady);
        const room = RoomManager.getRoom(roomCode);
        if (room) {
          io.to(roomCode).emit(ServerEvent.PLAYER_JOINED, RoomManager.toSafeRoom(room));
        }
      } catch (err: any) {
        console.error('player_ready error:', err.message);
      }
    });

    // ───── REMOVE PLAYER ─────
    socket.on(ClientEvent.REMOVE_PLAYER, ({ roomCode, targetPlayerId, requestingPlayerId }: any) => {
      try {
        const room = RoomManager.removePlayer(roomCode, targetPlayerId, requestingPlayerId);
        const safeRoom = RoomManager.toSafeRoom(room);
        io.to(roomCode).emit(ServerEvent.PLAYER_JOINED, safeRoom);
        io.to(roomCode).emit(ServerEvent.PLAYER_REMOVED, { removedPlayerId: targetPlayerId });
      } catch (err: any) {
        socket.emit(ServerEvent.ERROR_EVENT, { message: err.message });
      }
    });

    // ───── CHANGE ROUNDS ─────
    socket.on(ClientEvent.CHANGE_ROUNDS, ({ roomCode, newMaxRounds, requestingPlayerId }: any) => {
      try {
        const room = RoomManager.changeRounds(roomCode, newMaxRounds, requestingPlayerId);
        io.to(roomCode).emit(ServerEvent.ROUNDS_CHANGED, RoomManager.toSafeRoom(room));
      } catch (err: any) {
        socket.emit(ServerEvent.ERROR_EVENT, { message: err.message });
      }
    });

    // ───── EMOJI REACTION ─────
    socket.on(ClientEvent.EMOJI_REACTION, ({ roomCode, playerId, emoji }: any) => {
      if (!roomCode || !playerId || !emoji) return;
      if (!(ALLOWED_EMOJIS as readonly string[]).includes(emoji)) return;
      io.to(roomCode).emit(ServerEvent.EMOJI_REACTION, { playerId, emoji });
    });

    // ───── START GAME ─────
    socket.on(ClientEvent.START_GAME, ({ roomCode, playerId }: { roomCode: string, playerId: string }) => {
      console.log(`START_GAME requested for room ${roomCode} by ${playerId}`);
      try {
        const room = RoomManager.getRoom(roomCode);
        if (!room) return;

        if (room.hostId !== playerId) {
          socket.emit(ServerEvent.ERROR_EVENT, { message: 'Only the host can start the game.' });
          return;
        }
        const activePlayers = RoomManager.getActivePlayers(room);
        if (activePlayers.length < 4) {
          socket.emit(ServerEvent.ERROR_EVENT, { message: 'Need at least 4 players to start the game.' });
          return;
        }
        if (activePlayers.length > 10) {
          socket.emit(ServerEvent.ERROR_EVENT, { message: 'Max 10 players allowed.' });
          return;
        }
        if (room.state !== GameState.WAITING_FOR_PLAYERS && room.state !== GameState.LOBBY) {
          socket.emit(ServerEvent.ERROR_EVENT, { message: 'Game already started.' });
          return;
        }

        room.state = GameState.ROLE_ASSIGNMENT;
        room.currentRound = 1;

        const playerIds = activePlayers.map(p => p.id);
        const roles = distributeFairRoles(playerIds, roomCode);
        for (let i = 0; i < activePlayers.length; i++) {
          activePlayers[i].role = roles[i];
        }

        const safeRoom = RoomManager.toSafeRoom(room);
        io.to(roomCode).emit(ServerEvent.GAME_STARTED, safeRoom);

        for (const p of activePlayers) {
          if (p.socketId) io.to(p.socketId).emit(ServerEvent.YOUR_ROLE, { role: p.role });
        }
        io.to(roomCode).emit(ServerEvent.ROLE_REVEAL, safeRoom);

        setTimeout(() => {
          const r = RoomManager.getRoom(roomCode);
          if (r && (r.state === GameState.ROLE_ASSIGNMENT || r.state === GameState.ROLE_REVEAL)) {
            r.state = GameState.GUESS_PHASE;
            io.to(roomCode).emit(ServerEvent.SCORE_UPDATE, RoomManager.toSafeRoom(r));
            
            // 20s Investigation Timeout
            setTimeout(() => {
              const rStill = RoomManager.getRoom(roomCode);
              if (rStill && rStill.state === GameState.GUESS_PHASE) {
                handlePoliceTimeout(roomCode);
              }
            }, 21000);
          }
        }, 6000);
      } catch (err: any) {
        console.error('start_game error:', err.message);
        socket.emit(ServerEvent.ERROR_EVENT, { message: 'Failed to start game.' });
      }
    });

    // ───── NEXT ROUND ─────
    socket.on(ClientEvent.NEXT_ROUND, ({ roomCode, playerId }: { roomCode: string, playerId: string }) => {
      console.log(`NEXT_ROUND requested for room ${roomCode} by ${playerId} (socket: ${socket.id})`);
      try {
        if (roundLocks[roomCode]) { console.log('Round lock active'); return; }
        roundLocks[roomCode] = true;

        const room = RoomManager.getRoom(roomCode);
        if (!room) { console.log('Room not found'); delete roundLocks[roomCode]; return; }

        if (room.hostId !== playerId) {
          console.log(`Host ID mismatch: ${room.hostId} vs ${playerId}`);
          socket.emit(ServerEvent.ERROR_EVENT, { message: 'Only the host can advance rounds.' });
          delete roundLocks[roomCode];
          return;
        }

        const activePlayers = RoomManager.getActivePlayers(room);
        console.log(`Active players for next round: ${activePlayers.length}`);
        if (activePlayers.length < 4) {
          room.state = GameState.GAME_FINISHED;
          clearRoomHistory(roomCode);
          io.to(roomCode).emit(ServerEvent.GAME_OVER, {
            room: RoomManager.toSafeRoom(room),
            reason: 'Too many disconnects. Minimum 4 players required.',
          });
          delete roundLocks[roomCode];
          return;
        }

        if (room.currentRound >= room.maxRounds) {
          delete roundLocks[roomCode];
          return;
        }

        room.currentRound += 1;
        room.state = GameState.ROLE_ASSIGNMENT;

        const playerIds = activePlayers.map(p => p.id);
        const roles = distributeFairRoles(playerIds, roomCode);
        for (let i = 0; i < activePlayers.length; i++) {
          activePlayers[i].role = roles[i];
        }

        const safeRoom = RoomManager.toSafeRoom(room);
        io.to(roomCode).emit(ServerEvent.NEXT_ROUND, safeRoom);
        for (const p of activePlayers) {
          if (p.socketId) io.to(p.socketId).emit(ServerEvent.YOUR_ROLE, { role: p.role });
        }
        io.to(roomCode).emit(ServerEvent.ROLE_REVEAL, safeRoom);

        setTimeout(() => {
          const r = RoomManager.getRoom(roomCode);
          if (r && (r.state === GameState.ROLE_ASSIGNMENT || r.state === GameState.ROLE_REVEAL)) {
            r.state = GameState.GUESS_PHASE;
            io.to(roomCode).emit(ServerEvent.SCORE_UPDATE, RoomManager.toSafeRoom(r));

            setTimeout(() => {
              const rStill = RoomManager.getRoom(roomCode);
              if (rStill && rStill.state === GameState.GUESS_PHASE) {
                handlePoliceTimeout(roomCode);
              }
            }, 21000);
          }
        }, 6000);

        setTimeout(() => { delete roundLocks[roomCode]; }, 1000);
      } catch (err: any) {
        console.error('next_round error:', err.message);
        delete roundLocks[roomCode];
        socket.emit(ServerEvent.ERROR_EVENT, { message: 'Failed to advance round.' });
      }
    });

    // ───── POLICE GUESS ─────
    socket.on(ClientEvent.POLICE_GUESS, ({ roomCode, guessedPlayerId, policePlayerId }: any) => {
      try {
        if (roundLocks[`guess_${roomCode}`]) return;
        roundLocks[`guess_${roomCode}`] = true;

        const room = RoomManager.getRoom(roomCode);
        if (!room) { delete roundLocks[`guess_${roomCode}`]; return; }

        const playerData = toPlayerData(room);
        const result = processPoliceGuess(playerData, guessedPlayerId, policePlayerId, room.currentRound);
        if (!result) { delete roundLocks[`guess_${roomCode}`]; return; }

        for (const pd of playerData) {
          const roomPlayer = room.players.find(p => p.id === pd.id);
          if (roomPlayer) roomPlayer.score = pd.score;
        }

        const { isCorrect, resultMessage } = result;
        room.state = GameState.ROUND_RESULT;
        io.to(roomCode).emit(ServerEvent.ROUND_RESULT, {
          isCorrect,
          resultMessage,
          room: RoomManager.toSafeRoom(room),
          roundHistory: result.roundHistory,
        });

        io.to(roomCode).emit(ServerEvent.SCORE_UPDATE, RoomManager.toSafeRoom(room));

        if (room.currentRound >= room.maxRounds) {
          room.state = GameState.GAME_FINISHED;
          clearRoomHistory(roomCode);
          const finalResult = calculateFinalResults(playerData);
          io.to(roomCode).emit(ServerEvent.GAME_OVER, {
            room: RoomManager.toSafeRoom(room),
            winner: finalResult.winner,
            scores: finalResult.scores,
          });
        }

        setTimeout(() => { delete roundLocks[`guess_${roomCode}`]; }, 1000);
      } catch (err: any) {
        console.error('police_guess error:', err.message);
        delete roundLocks[`guess_${roomCode}`];
      }
    });

    // ───── DISCONNECT ─────
    socket.on('disconnect', () => {
      const mapping = socketToPlayer[socket.id];
      if (!mapping) return;

      const { playerId, roomCode } = mapping;
      delete socketToPlayer[socket.id];

      try {
        RoomManager.disconnectPlayer(playerId);
        const room = RoomManager.getRoom(roomCode);
        if (room) {
          io.to(roomCode).emit(ServerEvent.PLAYER_DISCONNECT, {
            playerId,
            room: RoomManager.toSafeRoom(room),
          });
        }

        disconnectTimers[playerId] = setTimeout(() => {
          try {
            const currentRoom = RoomManager.getRoom(roomCode);
            if (!currentRoom) { delete disconnectTimers[playerId]; return; }

            if (currentRoom.state === GameState.WAITING_FOR_PLAYERS || currentRoom.state === GameState.LOBBY) {
              const updatedRoom = RoomManager.removeDisconnectedPlayer(roomCode, playerId);
              if (updatedRoom) {
                io.to(roomCode).emit(ServerEvent.PLAYER_JOINED, RoomManager.toSafeRoom(updatedRoom));
              }
            } else {
              const activePlayers = RoomManager.getActivePlayers(currentRoom);
              if (activePlayers.length < MIN_PLAYERS) {
                currentRoom.state = GameState.GAME_FINISHED;
                clearRoomHistory(roomCode);
                io.to(roomCode).emit(ServerEvent.GAME_OVER, {
                  room: RoomManager.toSafeRoom(currentRoom),
                  reason: 'Too many players disconnected. Game terminated.',
                });
              } else if (currentRoom.hostId === playerId) {
                const newHost = activePlayers[0];
                newHost.isHost = true;
                currentRoom.hostId = newHost.id;
                io.to(roomCode).emit(ServerEvent.HOST_CHANGED, RoomManager.toSafeRoom(currentRoom));
              }
            }
          } catch (err: any) {
            console.error('disconnect timer error:', err.message);
          }
          delete disconnectTimers[playerId];
        }, DISCONNECT_TIMEOUT_SECONDS * 1000);
      } catch (err: any) {
        console.error('disconnect error:', err.message);
      }
    });
  });

  /**
   * Automatically end the round if the police fails to guess in time.
   */
  function handlePoliceTimeout(roomCode: string) {
    try {
      const room = RoomManager.getRoom(roomCode);
      if (!room || room.state !== GameState.GUESS_PHASE) return;

      const policePlayer = room.players.find(p => p.role?.title === 'Police');
      if (!policePlayer) return;

      const playerData = toPlayerData(room);
      const result = processTimerExpiry(playerData, policePlayer.id, room.currentRound);
      if (!result) return;

      for (const pd of playerData) {
        const roomPlayer = room.players.find(p => p.id === pd.id);
        if (roomPlayer) roomPlayer.score = pd.score;
      }

      room.state = GameState.ROUND_RESULT;
      io.to(roomCode).emit(ServerEvent.ROUND_RESULT, {
        isCorrect: false,
        resultMessage: result.resultMessage,
        room: RoomManager.toSafeRoom(room),
        roundHistory: result.roundHistory,
      });
      io.to(roomCode).emit(ServerEvent.SCORE_UPDATE, RoomManager.toSafeRoom(room));
    } catch (err: any) {
      console.error('handlePoliceTimeout error:', err.message);
    }
  }
}
