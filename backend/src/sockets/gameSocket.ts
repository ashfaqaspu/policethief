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
const gameStateMachines: Record<string, GameStateMachine> = {};

// Matchmaking queue
const matchmakingQueue: Array<{ socketId: string; playerName: string; joinedAt: number }> = [];
let matchmakingInterval: NodeJS.Timer | null = null;

/**
 * Get or create a game state machine for a room.
 */
function getStateMachine(roomCode: string): GameStateMachine {
  if (!gameStateMachines[roomCode]) {
    gameStateMachines[roomCode] = new GameStateMachine();
  }
  return gameStateMachines[roomCode];
}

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
  // MATCHMAKING — Runs every 3 seconds
  // ──────────────────────────────────────────────────────
  if (!matchmakingInterval) {
    matchmakingInterval = setInterval(async () => {
      if (matchmakingQueue.length < MIN_PLAYERS) return;

      const batchSize = Math.min(matchmakingQueue.length, MAX_PLAYERS);
      const batch = matchmakingQueue.splice(0, batchSize);

      try {
        const hostEntry = batch[0];
        const { room, player: hostPlayer } = RoomManager.createRoom(hostEntry.playerName, 3);
        const roomCode = room.roomCode;

        // Associate host socket
        const hostSocket = io.sockets.sockets.get(hostEntry.socketId);
        if (hostSocket) {
          hostSocket.join(roomCode);
          (hostSocket as any).playerId = hostPlayer.id;
          (hostSocket as any).roomCode = roomCode;
          socketToPlayer[hostEntry.socketId] = { playerId: hostPlayer.id, roomCode };
          hostPlayer.socketId = hostEntry.socketId;
        }

        // Join remaining players
        for (let i = 1; i < batch.length; i++) {
          const entry = batch[i];
          try {
            const { player: joinedPlayer } = RoomManager.joinRoom(entry.playerName, roomCode);
            const playerSocket = io.sockets.sockets.get(entry.socketId);
            if (playerSocket) {
              playerSocket.join(roomCode);
              (playerSocket as any).playerId = joinedPlayer.id;
              (playerSocket as any).roomCode = roomCode;
              socketToPlayer[entry.socketId] = { playerId: joinedPlayer.id, roomCode };
              joinedPlayer.socketId = entry.socketId;
            }
          } catch (e: any) {
            console.error('Matchmaking join error:', e.message);
            const failSocket = io.sockets.sockets.get(entry.socketId);
            if (failSocket) failSocket.emit(ServerEvent.ERROR_EVENT, { message: 'Matchmaking failed.' });
          }
        }

        // Notify all matched players
        const safeRoom = RoomManager.toSafeRoom(room);
        io.to(roomCode).emit(ServerEvent.MATCH_FOUND, safeRoom);

        // Auto-start after 5 seconds
        setTimeout(() => {
          try {
            const currentRoom = RoomManager.getRoom(roomCode);
            if (!currentRoom || currentRoom.state !== GameState.WAITING_FOR_PLAYERS) return;
            const activePlayers = RoomManager.getActivePlayers(currentRoom);
            if (activePlayers.length < MIN_PLAYERS) return;

            currentRoom.state = GameState.ROLE_ASSIGNMENT;
            currentRoom.currentRound = 1;

            const playerIds = activePlayers.map(p => p.id);
            const roles = distributeFairRoles(playerIds, roomCode);
            for (let i = 0; i < activePlayers.length; i++) {
              activePlayers[i].role = roles[i];
            }

            const startRoom = RoomManager.toSafeRoom(currentRoom);
            io.to(roomCode).emit(ServerEvent.GAME_STARTED, startRoom);
            for (const p of activePlayers) {
              if (p.socketId) io.to(p.socketId).emit(ServerEvent.YOUR_ROLE, { role: p.role });
            }
            io.to(roomCode).emit(ServerEvent.ROLE_REVEAL, startRoom);
          } catch (e: any) {
            console.error('Matchmaking auto-start error:', e.message);
          }
        }, 5000);
      } catch (e: any) {
        console.error('Matchmaking room creation error:', e.message);
        matchmakingQueue.push(...batch);
      }
    }, 3000);
  }

  // ──────────────────────────────────────────────────────
  // CONNECTION HANDLER
  // ──────────────────────────────────────────────────────
  io.on('connection', (socket: Socket) => {
    console.log('Client connected:', socket.id);

    // ───── JOIN ROOM ─────
    socket.on(ClientEvent.JOIN_ROOM, ({ roomCode, playerId }: { roomCode: string; playerId: string }) => {
      try {
        if (!roomCode || !playerId) return;
        socket.join(roomCode);
        (socket as any).playerId = playerId;
        (socket as any).roomCode = roomCode;
        socketToPlayer[socket.id] = { playerId, roomCode };

        const player = RoomManager.getPlayer(playerId);
        if (player) {
          player.socketId = socket.id;
        }

        const room = RoomManager.getRoom(roomCode);
        if (!room) return;

        if (disconnectTimers[playerId]) {
          clearTimeout(disconnectTimers[playerId]);
          delete disconnectTimers[playerId];
          RoomManager.reconnectPlayer(playerId, socket.id);
          const safeRoom = RoomManager.toSafeRoom(room);
          io.to(roomCode).emit(ServerEvent.PLAYER_RECONNECT, { playerId, room: safeRoom });
          console.log(`Player ${playerId} reconnected to room ${roomCode}`);
        } else {
          const safeRoom = RoomManager.toSafeRoom(room);
          io.to(roomCode).emit(ServerEvent.PLAYER_JOINED, safeRoom);
        }

        // Send role if game is in progress
        if (room.state !== GameState.WAITING_FOR_PLAYERS && room.state !== GameState.LOBBY) {
          if (player && player.role) {
            socket.emit(ServerEvent.YOUR_ROLE, { role: player.role });
          }
        }
      } catch (err: any) {
        console.error('join_room error:', err.message);
        socket.emit(ServerEvent.ERROR_EVENT, { message: 'Failed to join room.' });
      }
    });

    // ───── PLAY ONLINE (Matchmaking) ─────
    socket.on(ClientEvent.PLAY_ONLINE, ({ playerName }: { playerName: string }) => {
      if (!playerName || typeof playerName !== 'string' || playerName.trim().length < 1) {
        socket.emit(ServerEvent.ERROR_EVENT, { message: 'Invalid player name.' });
        return;
      }

      const existing = matchmakingQueue.find(e => e.socketId === socket.id);
      if (existing) {
        socket.emit(ServerEvent.ERROR_EVENT, { message: 'Already in matchmaking queue.' });
        return;
      }

      matchmakingQueue.push({
        socketId: socket.id,
        playerName: playerName.trim(),
        joinedAt: Date.now(),
      });

      socket.emit(ServerEvent.MATCHMAKING_STATUS, {
        status: 'searching',
        position: matchmakingQueue.length,
        message: 'Searching for players...',
      });

      console.log(`Player ${playerName} joined matchmaking. Queue: ${matchmakingQueue.length}`);

      if (matchmakingQueue.length >= 4) {
        const gamePlayers = matchmakingQueue.splice(0, 4);
        console.log(`Match found! Starting matchmaking room...`);
        
        const room = RoomManager.createMatchmakingRoom(gamePlayers.map(p => ({
          socketId: p.socketId,
          playerName: p.playerName
        })));
        const roomCode = room.roomCode;

        const activePlayers = room.players;
        const playerIds = activePlayers.map(p => p.id);
        const roles = distributeFairRoles(playerIds, roomCode);
        activePlayers.forEach((p, i) => p.role = roles[i]);

        const safeRoom = RoomManager.toSafeRoom(room);
        
        // Matchmaking players are already in their own "private" sockets, 
        // but we need to join them to the room channel for broadcasting.
        gamePlayers.forEach(p => {
          const s = io.sockets.sockets.get(p.socketId);
          if (s) s.join(roomCode);
        });

        io.to(roomCode).emit(ServerEvent.GAME_STARTED, safeRoom);
        
        activePlayers.forEach(p => {
          if (p.socketId) io.to(p.socketId).emit(ServerEvent.YOUR_ROLE, { role: p.role });
        });
        io.to(roomCode).emit(ServerEvent.ROLE_REVEAL, safeRoom);

        // Transition to GUESS_PHASE after 6 seconds
        setTimeout(() => {
          const r = RoomManager.getRoom(roomCode);
          if (r) {
            console.log(`Transitioning room ${roomCode} to GUESS_PHASE with 20s timeout`);
            r.state = GameState.GUESS_PHASE;
            io.to(roomCode).emit(ServerEvent.SCORE_UPDATE, RoomManager.toSafeRoom(r));

            // Start 20s investigation timer
            setTimeout(() => {
              const rStill = RoomManager.getRoom(roomCode);
              if (rStill && rStill.state === GameState.GUESS_PHASE) {
                handlePoliceTimeout(roomCode);
              }
            }, 21000); // 21s to allow client timer to finish
          }
        }, 6000);
      }
    });

    // ───── CANCEL MATCHMAKING ─────
    socket.on(ClientEvent.CANCEL_MATCHMAKING, () => {
      const idx = matchmakingQueue.findIndex(e => e.socketId === socket.id);
      if (idx !== -1) {
        matchmakingQueue.splice(idx, 1);
        socket.emit(ServerEvent.MATCHMAKING_STATUS, { status: 'cancelled', message: 'Cancelled.' });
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
    socket.on(ClientEvent.START_GAME, ({ roomCode }: { roomCode: string }) => {
      try {
        const room = RoomManager.getRoom(roomCode);
        if (!room) return;

        if (room.hostId !== (socket as any).playerId) {
          socket.emit(ServerEvent.ERROR_EVENT, { message: 'Only the host can start the game.' });
          return;
        }
        const activePlayers = RoomManager.getActivePlayers(room);
        if (activePlayers.length < MIN_PLAYERS) {
          socket.emit(ServerEvent.ERROR_EVENT, { message: `Need at least ${MIN_PLAYERS} players.` });
          return;
        }
        if (activePlayers.length > MAX_PLAYERS) {
          socket.emit(ServerEvent.ERROR_EVENT, { message: `Too many players (max ${MAX_PLAYERS}).` });
          return;
        }
        if (room.state !== GameState.WAITING_FOR_PLAYERS && room.state !== GameState.LOBBY) {
          socket.emit(ServerEvent.ERROR_EVENT, { message: 'Game already started.' });
          return;
        }

        room.state = GameState.ROLE_ASSIGNMENT;
        room.currentRound = 1;

        // Fair role distribution with Fisher-Yates shuffle
        const playerIds = activePlayers.map(p => p.id);
        const roles = distributeFairRoles(playerIds, roomCode);
        for (let i = 0; i < activePlayers.length; i++) {
          activePlayers[i].role = roles[i];
        }

        const safeRoom = RoomManager.toSafeRoom(room);
        io.to(roomCode).emit(ServerEvent.GAME_STARTED, safeRoom);

        // Send each player their own role privately
        for (const p of activePlayers) {
          if (p.socketId) io.to(p.socketId).emit(ServerEvent.YOUR_ROLE, { role: p.role });
        }
        io.to(roomCode).emit(ServerEvent.ROLE_REVEAL, safeRoom);

        // Transition to GUESS_PHASE after 6 seconds
        setTimeout(() => {
          const r = RoomManager.getRoom(roomCode);
          if (r) {
            r.state = GameState.GUESS_PHASE;
            io.to(roomCode).emit(ServerEvent.SCORE_UPDATE, RoomManager.toSafeRoom(r));
          }
        }, 6000);
      } catch (err: any) {
        console.error('start_game error:', err.message);
        socket.emit(ServerEvent.ERROR_EVENT, { message: 'Failed to start game.' });
      }
    });

    // ───── NEXT ROUND ─────
    socket.on(ClientEvent.NEXT_ROUND, ({ roomCode }: { roomCode: string }) => {
      try {
        if (roundLocks[roomCode]) return;
        roundLocks[roomCode] = true;

        const room = RoomManager.getRoom(roomCode);
        if (!room) { delete roundLocks[roomCode]; return; }

        if (room.hostId !== (socket as any).playerId) {
          socket.emit(ServerEvent.ERROR_EVENT, { message: 'Only the host can advance rounds.' });
          delete roundLocks[roomCode];
          return;
        }

        const activePlayers = RoomManager.getActivePlayers(room);
        if (activePlayers.length < MIN_PLAYERS) {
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

        // Fair role distribution
        const playerIds = activePlayers.map(p => p.id);
        const roles = distributeFairRoles(playerIds, roomCode);
        for (let i = 0; i < activePlayers.length; i++) {
          activePlayers[i].role = roles[i];
        }

        const safeRoom = RoomManager.toSafeRoom(room);
        io.to(roomCode).emit(ServerEvent.NEXT_ROUND, safeRoom);
        for (const p of activePlayers) {
          io.to(roomCode).emit(ServerEvent.YOUR_ROLE, { role: p.role });
        }
        io.to(roomCode).emit(ServerEvent.ROLE_REVEAL, safeRoom);

        // Transition to GUESS_PHASE after 6 seconds
        setTimeout(() => {
          const r = RoomManager.getRoom(roomCode);
          if (r && (r.state === GameState.ROLE_ASSIGNMENT || r.state === GameState.ROLE_REVEAL)) {
            console.log(`Transitioning room ${roomCode} (NextRound) to GUESS_PHASE with 20s timeout`);
            r.state = GameState.GUESS_PHASE;
            io.to(roomCode).emit(ServerEvent.SCORE_UPDATE, RoomManager.toSafeRoom(r));

            // Start 20s investigation timer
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

        // Apply score changes back to room players
        for (const pd of playerData) {
          const roomPlayer = room.players.find(p => p.id === pd.id);
          if (roomPlayer) roomPlayer.score = pd.score;
        }

        const { isCorrect, resultMessage } = result;
        room.state = GameState.ROUND_RESULT; // <--- ADDED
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

    // ───── TIMER EXPIRED ─────
    socket.on(ClientEvent.TIMER_EXPIRED, ({ roomCode, policePlayerId }: any) => {
      try {
        if (roundLocks[`guess_${roomCode}`]) return;
        roundLocks[`guess_${roomCode}`] = true;

        const room = RoomManager.getRoom(roomCode);
        if (!room) { delete roundLocks[`guess_${roomCode}`]; return; }

        const playerData = toPlayerData(room);
        const result = processTimerExpiry(playerData, policePlayerId, room.currentRound);
        if (!result) { delete roundLocks[`guess_${roomCode}`]; return; }

        // Apply score changes
        for (const pd of playerData) {
          const roomPlayer = room.players.find(p => p.id === pd.id);
          if (roomPlayer) roomPlayer.score = pd.score;
        }

        io.to(roomCode).emit(ServerEvent.ROUND_RESULT, {
          isCorrect: false,
          resultMessage: result.resultMessage,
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
        console.error('timer_expired error:', err.message);
        delete roundLocks[`guess_${roomCode}`];
      }
    });

    // ───── DISCONNECT ─────
    socket.on('disconnect', () => {
      // Remove from matchmaking queue
      const qIdx = matchmakingQueue.findIndex(e => e.socketId === socket.id);
      if (qIdx !== -1) matchmakingQueue.splice(qIdx, 1);

      const mapping = socketToPlayer[socket.id];
      if (!mapping) return;

      const { playerId, roomCode } = mapping;
      delete socketToPlayer[socket.id];
      console.log(`Client disconnected: ${socket.id}, Player: ${playerId}`);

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
  async function handlePoliceTimeout(roomCode: string) {
    try {
      const room = RoomManager.getRoom(roomCode);
      if (!room || room.state !== GameState.GUESS_PHASE) return;

      const policePlayer = room.players.find(p => p.role?.title === 'Police');
      if (!policePlayer) return;

      const playerData = toPlayerData(room);
      const result = processTimerExpiry(playerData, policePlayer.id, room.currentRound);
      if (!result) return;

      // Apply score changes back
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
      
      console.log(`Room ${roomCode} timed out. State changed to ROUND_RESULT`);
    } catch (err: any) {
      console.error('handlePoliceTimeout error:', err.message);
    }
  }
}
