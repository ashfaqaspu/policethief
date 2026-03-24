// ============================================================
// Paper Lots Backend — Redis Configuration
// Used for: active rooms, matchmaking queues, game state caching
// ============================================================

import Redis from 'ioredis';
import dotenv from 'dotenv';

dotenv.config();

let redis: Redis | null = null;

export function getRedis(): Redis | null {
  return redis;
}

export async function connectRedis(): Promise<void> {
  try {
    redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
      maxRetriesPerRequest: 3,
      retryStrategy(times) {
        if (times > 3) return null;
        return Math.min(times * 200, 2000);
      },
      lazyConnect: true,
    });

    await redis.connect();
    console.log('✅ Redis connected');
  } catch (err: any) {
    console.error('❌ Redis connection error:', err.message);
    console.log('⚠️  Running without Redis (in-memory fallback)');
    redis = null;
  }
}

// ──────────────────────────────────────────────────────
// ROOM CACHING
// ──────────────────────────────────────────────────────
export async function cacheRoom(roomCode: string, data: any, ttlSeconds = 3600): Promise<void> {
  if (!redis) return;
  await redis.setex(`room:${roomCode}`, ttlSeconds, JSON.stringify(data));
}

export async function getCachedRoom(roomCode: string): Promise<any | null> {
  if (!redis) return null;
  const data = await redis.get(`room:${roomCode}`);
  return data ? JSON.parse(data) : null;
}

export async function removeCachedRoom(roomCode: string): Promise<void> {
  if (!redis) return;
  await redis.del(`room:${roomCode}`);
}

// ──────────────────────────────────────────────────────
// MATCHMAKING QUEUE
// ──────────────────────────────────────────────────────
export async function addToMatchmaking(socketId: string, playerName: string): Promise<void> {
  if (!redis) return;
  await redis.zadd('matchmaking:queue', Date.now(), JSON.stringify({ socketId, playerName }));
}

export async function removeFromMatchmaking(socketId: string): Promise<void> {
  if (!redis) return;
  const members = await redis.zrange('matchmaking:queue', 0, -1);
  for (const member of members) {
    const parsed = JSON.parse(member);
    if (parsed.socketId === socketId) {
      await redis.zrem('matchmaking:queue', member);
      break;
    }
  }
}

export async function getMatchmakingQueue(): Promise<Array<{ socketId: string; playerName: string }>> {
  if (!redis) return [];
  const members = await redis.zrange('matchmaking:queue', 0, -1);
  return members.map(m => JSON.parse(m));
}

// ──────────────────────────────────────────────────────
// GAME STATE CACHING
// ──────────────────────────────────────────────────────
export async function cacheGameState(roomCode: string, state: any): Promise<void> {
  if (!redis) return;
  await redis.setex(`gamestate:${roomCode}`, 7200, JSON.stringify(state));
}

export async function getCachedGameState(roomCode: string): Promise<any | null> {
  if (!redis) return null;
  const data = await redis.get(`gamestate:${roomCode}`);
  return data ? JSON.parse(data) : null;
}
