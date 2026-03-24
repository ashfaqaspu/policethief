// ============================================================
// Police Thief — Game Context
// Real-time game state management via Socket.IO
// ============================================================

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getSocket, disconnectSocket, isConnected } from '../services/socketService';
import { GameState, ServerEvent, ClientEvent, SafeRoom, Role } from '@police-thief/shared';
import { Alert } from 'react-native';

interface GameContextType {
  room: SafeRoom | null;
  myRole: Role | null;
  playerId: string | null;
  roomCode: string | null;
  isHost: boolean;
  connected: boolean;
  matchmakingStatus: 'idle' | 'searching' | 'found' | 'cancelled';
  matchmakingPosition: number;

  joinRoom: (playerName: string, roomCode: string, existingPlayerId?: string) => void;
  playOnline: (playerName: string) => void;
  cancelMatchmaking: () => void;
  setReady: (isReady: boolean) => void;
  startGame: () => void;
  makeGuess: (targetPlayerId: string) => void;
  nextRound: () => void;
  sendEmoji: (emoji: string) => void;
}

const GameContext = createContext<GameContextType | undefined>(undefined);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [room, setRoom] = useState<SafeRoom | null>(null);
  const [myRole, setMyRole] = useState<Role | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [matchmakingStatus, setMatchmakingStatus] = useState<'idle' | 'searching' | 'found' | 'cancelled'>('idle');
  const [matchmakingPosition, setMatchmakingPosition] = useState(0);

  const socket = getSocket();

  useEffect(() => {
    // ───── SERVER EVENTS ─────

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on(ServerEvent.PLAYER_JOINED, (updatedRoom: SafeRoom) => {
      setRoom(updatedRoom);
      setRoomCode(updatedRoom.roomCode);
    });

    socket.on(ServerEvent.PLAYER_DISCONNECT, ({ playerId: pId, room: updatedRoom }: any) => {
      setRoom(updatedRoom);
    });

    socket.on(ServerEvent.PLAYER_RECONNECT, ({ playerId: pId, room: updatedRoom }: any) => {
      setRoom(updatedRoom);
    });

    socket.on(ServerEvent.MATCH_FOUND, (initialRoom: SafeRoom) => {
      setMatchmakingStatus('found');
      setRoom(initialRoom);
      setRoomCode(initialRoom.roomCode);
    });

    socket.on(ServerEvent.MATCHMAKING_STATUS, (data: any) => {
      setMatchmakingStatus(data.status);
      setMatchmakingPosition(data.position || 0);
    });

    socket.on(ServerEvent.GAME_STARTED, (startRoom: SafeRoom) => {
      setRoom(startRoom);
      setMyRole(null); // Wait for YOUR_ROLE event
    });

    socket.on(ServerEvent.YOUR_ROLE, (data: { role: Role }) => {
      setMyRole(data.role);
    });

    socket.on(ServerEvent.ROLE_REVEAL, (revealRoom: SafeRoom) => {
      setRoom(revealRoom);
    });

    socket.on(ServerEvent.ROUND_RESULT, (data: any) => {
      setRoom(data.room);
      // Optional: Store history
    });

    socket.on(ServerEvent.SCORE_UPDATE, (updatedRoom: SafeRoom) => {
      setRoom(updatedRoom);
    });

    socket.on(ServerEvent.NEXT_ROUND, (nextRoom: SafeRoom) => {
      setRoom(nextRoom);
      setMyRole(null);
    });

    socket.on(ServerEvent.GAME_OVER, (data: any) => {
      setRoom(data.room);
    });

    socket.on(ServerEvent.ERROR_EVENT, (data: { message: string }) => {
      Alert.alert('Error', data.message);
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      Object.values(ServerEvent).forEach(event => socket.off(event));
    };
  }, []);

  // ───── CLIENT ACTIONS ─────

  const joinRoom = useCallback((playerName: string, rCode: string, existingPId?: string) => {
    setRoomCode(rCode);
    if (existingPId) setPlayerId(existingPId);
    socket.emit(ClientEvent.JOIN_ROOM, { playerName, roomCode: rCode, playerId: existingPId });
  }, []);

  const playOnline = useCallback((playerName: string) => {
    socket.emit(ClientEvent.PLAY_ONLINE, { playerName });
    setMatchmakingStatus('searching');
  }, []);

  const cancelMatchmaking = useCallback(() => {
    socket.emit(ClientEvent.CANCEL_MATCHMAKING);
    setMatchmakingStatus('cancelled');
  }, []);

  const setReady = useCallback((isReady: boolean) => {
    if (roomCode && playerId) {
      socket.emit(ClientEvent.PLAYER_READY, { roomCode, playerId, isReady });
    }
  }, [roomCode, playerId]);

  const startGame = useCallback(() => {
    if (roomCode) socket.emit(ClientEvent.START_GAME, { roomCode });
  }, [roomCode]);

  const makeGuess = useCallback((targetPlayerId: string) => {
    if (roomCode && playerId) {
      socket.emit(ClientEvent.POLICE_GUESS, { roomCode, guessedPlayerId: targetPlayerId, policePlayerId: playerId });
    }
  }, [roomCode, playerId]);

  const nextRound = useCallback(() => {
    if (roomCode) socket.emit(ClientEvent.NEXT_ROUND, { roomCode });
  }, [roomCode]);

  const sendEmoji = useCallback((emoji: string) => {
    if (roomCode && playerId) {
      socket.emit(ClientEvent.EMOJI_REACTION, { roomCode, playerId, emoji });
    }
  }, [roomCode, playerId]);

  const isHost = room?.hostId === playerId;

  return (
    <GameContext.Provider
      value={{
        room,
        myRole,
        playerId,
        roomCode,
        isHost,
        connected,
        matchmakingStatus,
        matchmakingPosition,
        joinRoom,
        playOnline,
        cancelMatchmaking,
        setReady,
        startGame,
        makeGuess,
        nextRound,
        sendEmoji,
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export const useGame = () => {
  const context = useContext(GameContext);
  if (!context) throw new Error('useGame must be used within GameProvider');
  return context;
};
