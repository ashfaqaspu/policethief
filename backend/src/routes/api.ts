// ============================================================
// Paper Lots Backend — API Routes
// REST endpoints for room management and leaderboards.
// ============================================================

import { Router, Request, Response } from 'express';
import { ALLOWED_ROUNDS, MIN_PLAYERS, MAX_PLAYERS, GUESS_TIMER_SECONDS, DISCONNECT_TIMEOUT_SECONDS } from '@police-thief/shared';
import * as RoomManager from '../services/roomManager';

const router = Router();

// ──── Create Room ────
router.post('/create-room', (req: Request, res: Response) => {
  try {
    const { hostName, maxRounds } = req.body;
    const { room, player } = RoomManager.createRoom(hostName, maxRounds);
    res.status(201).json({
      roomCode: room.roomCode,
      playerId: player.id,
      player,
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// ──── Join Room ────
router.post('/join-room', (req: Request, res: Response) => {
  try {
    const { playerName, roomCode } = req.body;
    const { room, player } = RoomManager.joinRoom(playerName, roomCode);
    res.status(200).json({
      roomCode: room.roomCode,
      playerId: player.id,
      player,
    });
  } catch (error: any) {
    const status = error.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: error.message });
  }
});

// ──── Get Room ────
router.get('/room/:code', (req: Request, res: Response) => {
  try {
    const room = RoomManager.getRoom(req.params.code);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    res.json(RoomManager.toSafeRoom(room));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ──── Leaderboard ────
router.get('/leaderboard', (_req: Request, res: Response) => {
  // TODO: Implement from PostgreSQL
  res.json([]);
});

// ──── Health Check ────
router.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: Date.now(),
    version: '2.0.0',
    activeRooms: RoomManager.getAllRooms().length,
  });
});

// ──── Config ────
router.get('/config', (_req: Request, res: Response) => {
  res.json({
    allowedRounds: ALLOWED_ROUNDS,
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    guessTimerSeconds: GUESS_TIMER_SECONDS,
    disconnectTimeoutSeconds: DISCONNECT_TIMEOUT_SECONDS,
  });
});

export default router;
