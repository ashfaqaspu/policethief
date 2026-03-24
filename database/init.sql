-- ============================================================
-- Paper Lots Game — PostgreSQL Schema
-- Database initialization script
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ──────────────────────────────────────────────────────
-- USERS TABLE
-- ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  username VARCHAR(20) NOT NULL UNIQUE,
  display_name VARCHAR(50),
  avatar_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_online TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  is_guest BOOLEAN DEFAULT true
);

-- ──────────────────────────────────────────────────────
-- ROOMS TABLE
-- ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_code VARCHAR(6) NOT NULL UNIQUE,
  host_id UUID NOT NULL REFERENCES users(id),
  max_rounds INTEGER NOT NULL CHECK (max_rounds IN (3, 6, 9, 12, 15)),
  current_round INTEGER DEFAULT 0,
  status VARCHAR(20) DEFAULT 'waiting' CHECK (status IN ('waiting', 'playing', 'finished')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  finished_at TIMESTAMP WITH TIME ZONE
);

-- ──────────────────────────────────────────────────────
-- ROOM PLAYERS (junction table)
-- ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS room_players (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  score INTEGER DEFAULT 0,
  is_host BOOLEAN DEFAULT false,
  is_ready BOOLEAN DEFAULT false,
  is_disconnected BOOLEAN DEFAULT false,
  current_role VARCHAR(30),
  current_role_value INTEGER DEFAULT 0,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(room_id, user_id)
);

-- ──────────────────────────────────────────────────────
-- MATCHES TABLE (Game records)
-- ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS matches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID NOT NULL REFERENCES rooms(id),
  room_code VARCHAR(6) NOT NULL,
  winner_name VARCHAR(50),
  winner_id UUID REFERENCES users(id),
  player_count INTEGER NOT NULL,
  total_rounds INTEGER NOT NULL,
  final_scores JSONB DEFAULT '{}',
  round_history JSONB DEFAULT '[]',
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  finished_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ──────────────────────────────────────────────────────
-- LEADERBOARDS TABLE
-- ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS leaderboards (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id),
  player_name VARCHAR(50) NOT NULL UNIQUE,
  total_score BIGINT DEFAULT 0,
  games_played INTEGER DEFAULT 0,
  wins INTEGER DEFAULT 0,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ──────────────────────────────────────────────────────
-- PLAYER STATISTICS TABLE
-- ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS player_statistics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) UNIQUE,
  total_games INTEGER DEFAULT 0,
  total_wins INTEGER DEFAULT 0,
  total_score BIGINT DEFAULT 0,
  times_as_king INTEGER DEFAULT 0,
  times_as_queen INTEGER DEFAULT 0,
  times_as_prince INTEGER DEFAULT 0,
  times_as_princess INTEGER DEFAULT 0,
  times_as_pm INTEGER DEFAULT 0,
  times_as_minister INTEGER DEFAULT 0,
  times_as_police INTEGER DEFAULT 0,
  times_as_beggar INTEGER DEFAULT 0,
  times_as_thief INTEGER DEFAULT 0,
  correct_guesses INTEGER DEFAULT 0,
  total_guesses INTEGER DEFAULT 0,
  highest_score_single_game INTEGER DEFAULT 0,
  current_streak INTEGER DEFAULT 0,
  best_streak INTEGER DEFAULT 0,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ──────────────────────────────────────────────────────
-- INDEXES
-- ──────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_rooms_code ON rooms(room_code);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON rooms(status);
CREATE INDEX IF NOT EXISTS idx_room_players_room ON room_players(room_id);
CREATE INDEX IF NOT EXISTS idx_room_players_user ON room_players(user_id);
CREATE INDEX IF NOT EXISTS idx_matches_room ON matches(room_id);
CREATE INDEX IF NOT EXISTS idx_leaderboards_score ON leaderboards(total_score DESC);
CREATE INDEX IF NOT EXISTS idx_player_statistics_user ON player_statistics(user_id);
