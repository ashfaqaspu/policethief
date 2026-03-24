// ============================================================
// Police Thief — Main App Entry
// Single-file state management for simplicity in this demo
// ============================================================

import React, { useState, useEffect } from 'react';
import {
  SafeAreaView,
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  StatusBar,
} from 'react-native';
import { GameProvider, useGame } from './src/context/GameContext';
import { COLORS, RADIUS, SPACING, SHADOWS } from './src/theme';
import { GameState, ROLE_EMOJIS, ROLE_COLORS } from '@police-thief/shared';

// ── Components ──
const Button = ({ title, onPress, variant = 'primary' }: any) => (
  <TouchableOpacity
    style={[styles.button, variant === 'secondary' ? styles.btnSecondary : styles.btnPrimary]}
    onPress={onPress}
  >
    <Text style={styles.btnText}>{title}</Text>
  </TouchableOpacity>
);

const Header = () => (
  <View style={styles.header}>
    <Text style={styles.headerTitle}>POLICE THIEF 🚔🦹</Text>
  </View>
);

// ── Screens ──

const WelcomeScreen = () => {
  const [name, setName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const { playOnline, joinRoom, matchmakingStatus, matchmakingPosition } = useGame();

  if (matchmakingStatus === 'searching') {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Searching for Players...</Text>
        <Text style={styles.subtitle}>Position in queue: {matchmakingPosition}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.heroText}>Classic Chor Police</Text>
      <TextInput
        style={styles.input}
        placeholder="Enter your name"
        placeholderTextColor={COLORS.textMuted}
        value={name}
        onChangeText={setName}
      />
      <View style={styles.spacer} />
      <Button title="Play Online" onPress={() => name ? playOnline(name) : Alert.alert('Error', 'Name required')} />
      <View style={styles.divider} />
      <TextInput
        style={styles.input}
        placeholder="Room Code"
        placeholderTextColor={COLORS.textMuted}
        value={roomCodeInput}
        onChangeText={setRoomCodeInput}
      />
      <Button
        title="Join Private Room"
        variant="secondary"
        onPress={() => (name && roomCodeInput) ? joinRoom(name, roomCodeInput) : Alert.alert('Error', 'Name & Code required')}
      />
    </View>
  );
};

const LobbyScreen = () => {
  const { room, isHost, startGame, playerId } = useGame();
  if (!room) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Room: {room.roomCode}</Text>
      <Text style={styles.subtitle}>{room.players.length} Players Waiting</Text>

      <ScrollView style={styles.playerList}>
        {room.players.map((p) => (
          <View key={p.id} style={styles.playerItem}>
            <Text style={styles.playerName}>{p.name} {p.id === playerId ? '(You)' : ''}</Text>
            {p.isHost && <Text style={styles.badge}>Host</Text>}
          </View>
        ))}
      </ScrollView>

      {isHost ? (
        <Button
          title={room.players.length >= 4 ? "Start Game" : "Need 4+ Players"}
          onPress={startGame}
          disabled={room.players.length < 4}
        />
      ) : (
        <Text style={styles.msg}>Waiting for host to start...</Text>
      )}
    </View>
  );
};

const GameScreen = () => {
  const { room, myRole, makeGuess, playerId, isHost, nextRound } = useGame();
  const [revealed, setRevealed] = useState(false);

  if (!room || !myRole) return null;

  const isRoleReveal = room.state === GameState.ROLE_REVEAL;
  const isGuessPhase = room.state === GameState.GUESS_PHASE;
  const isPolice = myRole?.title === 'Police';

  return (
    <View style={styles.container}>
      <Text style={styles.subtitle}>Round {room.currentRound} of {room.maxRounds}</Text>

      {/* Role Reveal Card */}
      <TouchableOpacity
        style={[styles.roleCard, { backgroundColor: revealed ? (ROLE_COLORS[myRole.title] || COLORS.primary) : COLORS.surface }]}
        onPress={() => setRevealed(!revealed)}
      >
        <Text style={styles.roleEmoji}>{revealed ? (ROLE_EMOJIS[myRole.title] || '❓') : '❓'}</Text>
        <Text style={styles.roleTitle}>{revealed ? myRole.title : 'Tap to reveal role'}</Text>
      </TouchableOpacity>

      {isGuessPhase && isPolice && (
        <View style={styles.guessArea}>
          <Text style={styles.title}>Identify the Thief! 🕵️</Text>
          <ScrollView>
            {room.players.filter(p => p.id !== playerId).map(p => (
              <TouchableOpacity
                key={p.id}
                style={styles.playerItem}
                onPress={() => makeGuess(p.id)}
              >
                <Text style={styles.playerName}>{p.name}</Text>
                <Text style={styles.guessBtn}>Select</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {isGuessPhase && !isPolice && (
        <View style={styles.center}>
          <Text style={styles.msg}>The Police is guessing... 🚔</Text>
        </View>
      )}

      {room.state === GameState.ROUND_RESULT && (
        <View style={styles.center}>
          <Text style={styles.title}>Round Result</Text>
          {isHost && <Button title="Next Round" onPress={nextRound} />}
        </View>
      )}
    </View>
  );
};

const MainApp = () => {
  const { room, connected } = useGame();

  if (!connected) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Connecting to server...</Text>
      </View>
    );
  }

  const renderScreen = () => {
    if (!room) return <WelcomeScreen />;
    if (room.state === GameState.WAITING_FOR_PLAYERS || room.state === GameState.LOBBY) {
      return <LobbyScreen />;
    }
    if (room.state === GameState.GAME_FINISHED) {
      return (
        <View style={styles.center}>
          <Text style={styles.title}>Game Over!</Text>
          <Button title="Back to Menu" onPress={() => window.location.reload()} />
        </View>
      );
    }
    return <GameScreen />;
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <Header />
      {renderScreen()}
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <GameProvider>
      <MainApp />
    </GameProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, padding: SPACING.lg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, padding: 20 },
  header: { padding: 20, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: COLORS.surfaceLight },
  headerTitle: { color: COLORS.primary, fontSize: 24, fontWeight: '900', letterSpacing: 2 },
  heroText: { color: COLORS.text, fontSize: 32, fontWeight: '800', textAlign: 'center', marginBottom: 40 },
  title: { color: COLORS.white, fontSize: 24, fontWeight: '700', marginBottom: 10, textAlign: 'center' },
  subtitle: { color: COLORS.textMuted, fontSize: 16, textAlign: 'center', marginBottom: 20 },
  input: {
    backgroundColor: COLORS.surface,
    color: COLORS.text,
    padding: 15,
    borderRadius: RADIUS.md,
    fontSize: 16,
    marginBottom: 10,
  },
  spacer: { height: 10 },
  divider: { height: 1, backgroundColor: COLORS.surfaceLight, marginVertical: 30 },
  button: { padding: 18, borderRadius: RADIUS.md, alignItems: 'center' },
  btnPrimary: { backgroundColor: COLORS.primary },
  btnSecondary: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.primary },
  btnText: { color: COLORS.white, fontSize: 18, fontWeight: '700' },
  playerList: { flex: 1, marginVertical: 20 },
  playerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.sm,
    marginBottom: 10,
  },
  playerName: { color: COLORS.text, fontSize: 18, fontWeight: '600' },
  badge: { backgroundColor: COLORS.accent, color: COLORS.black, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4, fontSize: 12, fontWeight: 'bold' },
  msg: { color: COLORS.textMuted, textAlign: 'center', fontSize: 16 },
  roleCard: {
    height: 300,
    width: '100%',
    borderRadius: RADIUS.xl,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.lg,
    marginVertical: 40,
  },
  roleEmoji: { fontSize: 80, marginBottom: 20 },
  roleTitle: { color: COLORS.white, fontSize: 32, fontWeight: '900' },
  guessArea: { flex: 1, marginTop: 20 },
  guessBtn: { color: COLORS.primary, fontWeight: '700' },
});
