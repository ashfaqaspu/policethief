// ============================================================
// Paper Lots — API Service
// Handles all REST API communication with the backend
// ============================================================

const API_BASE = __DEV__
  ? 'http://10.0.2.2:3000/api'   // Android emulator
  : 'https://api.paperlots.com/api';

// For iOS simulator, use localhost
// const API_BASE = 'http://localhost:3000/api';

interface ApiResponse<T> {
  data?: T;
  error?: string;
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<ApiResponse<T>> {
  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      return { error: data.error || 'Unknown error' };
    }

    return { data };
  } catch (err: any) {
    return { error: err.message || 'Network error' };
  }
}

// ──── Room Endpoints ────

export async function createRoom(hostName: string, maxRounds: number) {
  return request<{ roomCode: string; playerId: string }>('/create-room', {
    method: 'POST',
    body: JSON.stringify({ hostName, maxRounds }),
  });
}

export async function joinRoom(playerName: string, roomCode: string) {
  return request<{ roomCode: string; playerId: string }>('/join-room', {
    method: 'POST',
    body: JSON.stringify({ playerName, roomCode }),
  });
}

export async function getRoomInfo(roomCode: string) {
  return request(`/room/${roomCode}`);
}

export async function getLeaderboard() {
  return request('/leaderboard');
}

export async function getConfig() {
  return request('/config');
}

export async function healthCheck() {
  return request('/health');
}
