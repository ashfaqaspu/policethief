// ============================================================
// Police Thief (Advanced Paper Lots) 🚀
// Unified Online & Offline Experience — FINAL STABLE VERSION
// ============================================================

import React, { useState, useEffect, useReducer, useRef } from 'react';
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
  Dimensions,
  Animated,
} from 'react-native';
import { GameProvider, useGame } from './src/context/GameContext';
import { COLORS, RADIUS, SPACING, SHADOWS } from './src/theme';
import { GameState, ROLE_EMOJIS, ROLE_COLORS, ROLES_MAPPING, Role } from '@police-thief/shared';

const { width, height } = Dimensions.get('window');

const ROLE_ICONS: Record<string, string> = {
  'King': '👑',
  'Queen': '👸',
  'Minister': '📜',
  'Police': '🚔',
  'Thief': '🦹',
  'Prince': '🤴',
  'Princess': '👰',
  'Beggar': '🥣',
};

const AVATARS = ['🦁', '🦊', '🦉', '🐶', '🐘', '🐲', '🦄', '🐼', '🐨', '🐸'];

// ── Components ──
const GoldButton = ({ title, onPress, disabled = false, style, icon, variant = 'primary' }: any) => {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => Animated.spring(scale, { toValue: 0.96, useNativeDriver: true }).start();
  const handlePressOut = () => Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start();

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[styles.goldButton, variant === 'secondary' && styles.goldButtonSec, variant === 'ghost' && styles.goldButtonGhost, disabled && { opacity: 0.5 }]}
        onPress={onPress}
        disabled={disabled}
      >
        <Text style={styles.goldButtonText}>{title} {icon}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

const GlassCard = ({ children, style }: any) => (
  <View style={[styles.glassCard, style]}>{children}</View>
);

// ── Offline Game Logic ──
type OfflineState = {
  phase: 'setup' | 'reveal' | 'police' | 'result' | 'finished' | 'idle';
  players: any[];
  currentRound: number;
  maxRounds: number;
  currentPlayerIndex: number;
  policeIndex: number | null;
  thiefIndex: number | null;
  lastGuessCorrect: boolean | null;
  lastResultMessage: string;
};

const initialOfflineState: OfflineState = {
  phase: 'idle',
  players: [],
  currentRound: 0,
  maxRounds: 3,
  currentPlayerIndex: 0,
  policeIndex: null,
  thiefIndex: null,
  lastGuessCorrect: null,
  lastResultMessage: '',
};

function offlineReducer(state: OfflineState, action: any): OfflineState {
  switch (action.type) {
    case 'START_SETUP':
      return { ...initialOfflineState, phase: 'setup' };
    case 'SETUP_GAME': {
      const initPlayers = action.players.map((name: string, i: number) => ({ id: `p${i}`, name, score: 0, avatar: AVATARS[i % 10] }));
      const roles = [...ROLES_MAPPING[initPlayers.length]];
      const shuffled = [...roles].sort(() => Math.random() - 0.5);
      return {
        ...state,
        players: initPlayers.map((p: any, i: number) => ({ ...p, role: shuffled[i], lastGain: 0 })),
        maxRounds: action.rounds,
        phase: 'reveal',
        currentRound: 1,
        currentPlayerIndex: 0,
        policeIndex: shuffled.findIndex(r => r.title === 'Police'),
        thiefIndex: shuffled.findIndex(r => r.title === 'Thief'),
      };
    }
    case 'NEXT_PLAYER':
      if (state.currentPlayerIndex < state.players.length - 1) {
        return { ...state, currentPlayerIndex: state.currentPlayerIndex + 1 };
      }
      return { ...state, phase: 'police' };
    case 'SUBMIT_GUESS': {
      const isCorrect = action.guessIndex === state.thiefIndex;
      const newPlayers = state.players.map((p, i) => {
        let gain = p.role.value;
        if (i === state.policeIndex) gain = isCorrect ? 500 : 0;
        if (i === state.thiefIndex) gain = isCorrect ? 0 : 500;
        return { ...p, score: p.score + gain, lastGain: gain };
      });
      return {
        ...state,
        players: newPlayers,
        phase: 'result',
        lastGuessCorrect: isCorrect,
        lastResultMessage: isCorrect ? 'The Police caught the Thief!' : 'The Thief managed to escape!',
      };
    }
    case 'NEXT_ROUND': {
      if (state.currentRound >= state.maxRounds) return { ...state, phase: 'finished' };
      const roles = [...ROLES_MAPPING[state.players.length]];
      const shuffled = [...roles].sort(() => Math.random() - 0.5);
      return {
        ...state,
        currentRound: state.currentRound + 1,
        players: state.players.map((p: any, i: number) => ({ ...p, role: shuffled[i], lastGain: 0 })),
        phase: 'reveal',
        currentPlayerIndex: 0,
        policeIndex: shuffled.findIndex(r => r.title === 'Police'),
        thiefIndex: shuffled.findIndex(r => r.title === 'Thief'),
      };
    }
    case 'RESET': return initialOfflineState;
    default: return state;
  }
}

// ── Components ──

const WelcomeScreen = ({ onOffline }: any) => {
  const { createRoom, joinRoom } = useGame();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');

  return (
    <ScrollView contentContainerStyle={styles.scrollContainer}>
      <Text style={styles.heroTitle}>POLICE<Text style={{ color: COLORS.primary }}>THIEF</Text></Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: useGame()?.connected ? '#4CAF50' : '#F44336', marginRight: 8 }} />
        <Text style={styles.heroSub}>{useGame()?.connected ? 'Connected' : 'Connecting to Server...'}</Text>
      </View>
      
      <GlassCard style={styles.entrySection}>
        <Text style={styles.sectionTitle}>NICKNAME</Text>
        <TextInput 
          style={styles.mainInput} 
          placeholder="ENTER YOUR NAME" 
          placeholderTextColor="rgba(255,255,255,0.2)" 
          value={name} 
          onChangeText={setName} 
        />
        
        <View style={styles.miniDivider} />
        
        <GoldButton 
          title="CREATE PRIVATE ROOM" 
          onPress={() => name ? createRoom(name) : Alert.alert('Error', 'Name required')} 
        />
        
        <View style={{ height: 20 }} />
        
        <TextInput 
          style={styles.mainInput} 
          placeholder="ROOM CODE" 
          placeholderTextColor="rgba(255,255,255,0.2)" 
          value={code} 
          onChangeText={v => setCode(v.toUpperCase())} 
          autoCapitalize="characters"
        />
        <GoldButton 
          title="JOIN ROOM" 
          variant="secondary" 
          onPress={() => (name && code) ? joinRoom(name, code) : Alert.alert('Error', 'Name and Room Code required')} 
        />
      </GlassCard>

      <View style={{ height: 20 }} />
      <GoldButton 
        title="PLAY OFFLINE (PASS & PLAY)" 
        variant="ghost" 
        onPress={onOffline} 
        style={{ width: '100%' }}
        icon="→"
      />
    </ScrollView>
  );
};

const SetupScreen = ({ onStart, onBack }: any) => {
  const [count, setCount] = useState(4);
  const [rounds, setRounds] = useState(3);
  const [names, setNames] = useState(['Player 1', 'Player 2', 'Player 3', 'Player 4']);

  return (
    <ScrollView contentContainerStyle={styles.scrollContainer}>
      <TouchableOpacity onPress={onBack}><Text style={{ color: COLORS.primary, marginBottom: 20 }}>← BACK</Text></TouchableOpacity>
      <Text style={styles.sectionTitle}>PLAYERS (4-10)</Text>
      <View style={styles.optionRow}>{[4, 5, 6, 7, 8, 9, 10].map((n: number) => (
        <TouchableOpacity key={n} onPress={() => { setCount(n); setNames(Array.from({ length: n }, (_, i: number) => names[i] || `Player ${i + 1}`)); }} style={[styles.optionBtn, count === n && styles.optionActive]}><Text style={[styles.optionText, count === n && styles.optionTextActive]}>{n}</Text></TouchableOpacity>
      ))}</View>
      <Text style={styles.sectionTitle}>ROUNDS</Text>
      <View style={styles.optionRow}>{[3, 6, 9, 12].map((r: number) => (
        <TouchableOpacity key={r} onPress={() => setRounds(r)} style={[styles.optionBtn, rounds === r && styles.optionActive]}><Text style={[styles.optionText, rounds === r && styles.optionTextActive]}>{r}</Text></TouchableOpacity>
      ))}</View>
      {names.map((n, i) => <TextInput key={i} style={styles.nameInput} value={n} onChangeText={v => { const x = [...names]; x[i] = v; setNames(x); }} />)}
      <GoldButton title="START OFFLINE GAME" onPress={() => onStart(names, rounds)} style={{ marginTop: 20 }} />
    </ScrollView>
  );
};

const LobbyScreen = () => {
  const { room, isHost, startGame, playerId } = useGame();
  if (!room) return null;
  return (
    <View style={styles.pContainer}>
      <Text style={styles.roundLabel}>ROOM ID: {room.roomCode}</Text>
      <ScrollView style={{ width: '100%', marginVertical: 30 }}>
        {room.players.map((p: any) => <View key={p.id} style={styles.rankRow}><Text style={styles.rankName}>{p.name} {p.id === playerId ? '(YOU)' : ''}</Text></View>)}
      </ScrollView>
      {isHost ? <GoldButton title="START MATCH" disabled={room.players.length < 4} onPress={startGame} /> : <Text style={styles.heroSub}>Waiting for host...</Text>}
    </View>
  );
};

const GameScreen = ({ isOnline = false, offlineState, dispatch }: any) => {
  const { room: onlineRoom, myRole: onlineRole, makeGuess, playerId, isHost, nextRound } = useGame();
  const [revealed, setRevealed] = useState(false);
  const [timer, setTimer] = useState(20);
  const [revealTimer, setRevealTimer] = useState(6);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const room = isOnline ? onlineRoom : offlineState;
  const myRole = isOnline ? onlineRole : room.players[room.currentPlayerIndex].role;
  const phase = isOnline ? (room.state === GameState.GUESS_PHASE || room.state === 'GUESS_PHASE' ? 'police' : room.state === GameState.ROUND_RESULT ? 'result' : 'reveal') : offlineState.phase;

  useEffect(() => {
    if (phase === 'reveal' && isOnline && revealTimer > 0) {
      const t = setInterval(() => setRevealTimer(v => v - 1), 1000);
      return () => clearInterval(t);
    }
  }, [phase, isOnline, revealTimer]);

  useEffect(() => {
    if (phase === 'police' && timer > 0) {
      const t = setInterval(() => setTimer(v => v - 1), 1000);
      return () => clearInterval(t);
    }
  }, [phase, timer]);

  useEffect(() => { 
    setRevealed(false); 
    setSelectedId(null); 
    setTimer(20); 
    setRevealTimer(6);
  }, [isOnline ? room.currentRound : room.currentPlayerIndex, phase]);

  if (!room) return null;

  if (phase === 'reveal') {
    return (
      <View style={styles.pContainer}>
        <Text style={styles.roundLabel}>ROUND {room.currentRound} / {room.maxRounds}</Text>
        <Text style={styles.passName}>{isOnline ? 'YOUR ROLE' : room.players[room.currentPlayerIndex].name}</Text>
        <TouchableOpacity style={[styles.megaCard, revealed && { backgroundColor: ROLE_COLORS[myRole?.title] }]} onPress={() => setRevealed(true)}>
          {revealed ? <View style={styles.cardContent}><Text style={styles.cardEmoji}>{ROLE_ICONS[myRole?.title] || '❓'}</Text><Text style={styles.cardTitle}>{myRole?.title.toUpperCase()}</Text><Text style={styles.cardPoints}>{myRole?.value} PTS</Text></View> : <Text style={styles.cardQuestion}>?</Text>}
        </TouchableOpacity>
        {revealed && (
          <GoldButton 
            title={isOnline ? `STARTING IN ${revealTimer}s` : (room.currentPlayerIndex < room.players.length - 1 ? "NEXT PLAYER" : "START GUESSING")} 
            disabled={isOnline} 
            onPress={() => dispatch({ type: 'NEXT_PLAYER' })} 
          />
        )}
      </View>
    );
  }

  if (phase === 'police') {
    const isLocalPolice = !isOnline || (onlineRole?.title === 'Police') || (room.players.find((p: any) => p.id === playerId)?.role?.title === 'Police');
    return (
      <View style={styles.pContainer}>
        <Text style={styles.policeTitle}>POLICE IS INVESTIGATING</Text>
        <View style={styles.timerCircle}><Text style={styles.timerText}>{timer.toString().padStart(2, '0')}</Text></View>
        <ScrollView contentContainerStyle={styles.suspectGrid}>
          {room.players.map((p: any, i: number) => {
            if (p.role?.title === 'Police') return null;
            return (
              <TouchableOpacity key={p.id} style={[styles.suspectItem, selectedId === p.id && styles.suspectActive]} onPress={() => isLocalPolice && setSelectedId(p.id)}>
                <Text style={styles.suspectAvatar}>{AVATARS[i % 10]}</Text>
                <Text style={styles.suspectName}>{p.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        {isLocalPolice && <GoldButton title="GUESS THIEF!" disabled={selectedId === null} onPress={() => {
          if (isOnline) {
            makeGuess(selectedId!);
          } else {
            const idx = room.players.findIndex((px: any) => px.id === selectedId);
            dispatch({ type: 'SUBMIT_GUESS', guessIndex: idx });
          }
        }} />}
      </View>
    );
  }

  if (phase === 'result' || phase === 'finished') {
    const isGameOver = phase === 'finished' || (isOnline && room.state === GameState.GAME_FINISHED);
    return (
      <View style={styles.pContainer}>
        <Text style={styles.heroTitle}>{isGameOver ? 'GAME OVER!' : 'ROUND OVER!'}</Text>
        <ScrollView style={{ width: '100%', marginVertical: 20 }}>
          {room.players.sort((a:any, b:any) => b.score - a.score).map((p: any, i: number) => (
            <View key={p.id} style={styles.rankRow}>
              <Text style={styles.rankName}>{i+1}. {p.name} {p.id === playerId ? '(YOU)' : ''} {p.role?.title ? `(${p.role.title})` : ''}</Text>
              <Text style={styles.rankScore}>{p.score}</Text>
            </View>
          ))}
        </ScrollView>
        {isGameOver ? <GoldButton title="HOME" onPress={() => isOnline ? window.location.reload() : dispatch({ type: 'RESET' })} /> : ((isOnline ? isHost : true) && <GoldButton title="NEXT ROUND" onPress={() => isOnline ? nextRound() : dispatch({ type: 'NEXT_ROUND' })} />)}
      </View>
    );
  }

  return null;
};

const MainApp = () => {
  const { room: onlineRoom } = useGame();
  const [offState, offDispatch] = useReducer(offlineReducer, initialOfflineState);

  if (offState.phase === 'setup') return <SetupScreen onBack={() => offDispatch({ type: 'RESET' })} onStart={(names: any, rounds: any) => offDispatch({ type: 'SETUP_GAME', players: names, rounds })} />;
  if (offState.phase !== 'idle') return <GameScreen isOnline={false} offlineState={offState} dispatch={offDispatch} />;

  if (onlineRoom) {
    if (onlineRoom.state === GameState.LOBBY || onlineRoom.state === GameState.WAITING_FOR_PLAYERS || !onlineRoom.state) return <LobbyScreen />;
    return <GameScreen isOnline={true} />;
  }

  return <WelcomeScreen onOffline={() => offDispatch({ type: 'START_SETUP' })} />;
};

export default function App() {
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.background} />
      <GameProvider><MainApp /></GameProvider>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scrollContainer: { padding: 24, paddingBottom: 60 },
  pContainer: { flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: 44, fontWeight: '900', color: COLORS.white, textAlign: 'center' },
  heroSub: { color: 'rgba(255,255,255,0.4)', textAlign: 'center', marginBottom: 30 },
  entrySection: { padding: 24, borderRadius: 30, width: '100%' },
  mainInput: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 15, padding: 18, color: COLORS.white, marginBottom: 12, textAlign: 'center', fontWeight: '700' },
  miniDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.1)', marginVertical: 20 },
  offlineEntry: { padding: 20, marginTop: 10 },
  offlineText: { color: COLORS.primary, fontWeight: '800', textAlign: 'center' },
  goldButton: { backgroundColor: COLORS.primary, paddingHorizontal: 40, paddingVertical: 18, borderRadius: 20, alignItems: 'center' },
  goldButtonSec: { backgroundColor: 'transparent', borderWidth: 2, borderColor: COLORS.primary },
  goldButtonGhost: { backgroundColor: 'rgba(99, 102, 241, 0.1)', borderWidth: 1, borderColor: 'rgba(99, 102, 241, 0.3)' },
  goldButtonText: { color: COLORS.white, fontWeight: '900', fontSize: 16 },
  glassCard: { backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 10 },
  sectionTitle: { color: 'rgba(255,255,255,0.4)', fontSize: 12, fontWeight: '800', marginBottom: 10 },
  optionRow: { flexDirection: 'row', gap: 8, marginBottom: 20, width: '100%' },
  optionBtn: { flex: 1, height: 45, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  optionActive: { borderWidth: 2, borderColor: COLORS.primary },
  optionText: { color: 'rgba(255,255,255,0.3)', fontWeight: '800' },
  optionTextActive: { color: COLORS.primary },
  nameInput: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 10, padding: 12, color: COLORS.white, marginBottom: 8, width: '100%' },
  roundLabel: { color: COLORS.primary, fontWeight: '900', fontSize: 12, letterSpacing: 2, marginBottom: 10 },
  passName: { color: COLORS.white, fontSize: 32, fontWeight: '900', marginBottom: 20 },
  megaCard: { width: width * 0.8, height: 350, borderRadius: 30, justifyContent: 'center', alignItems: 'center', marginBottom: 30, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  cardQuestion: { fontSize: 80, color: 'rgba(255,255,255,0.05)' },
  cardContent: { alignItems: 'center' },
  cardEmoji: { fontSize: 80, marginBottom: 10 },
  cardTitle: { color: COLORS.white, fontSize: 24, fontWeight: '900' },
  cardPoints: { color: 'rgba(255,255,255,0.5)', fontSize: 16 },
  policeTitle: { color: COLORS.white, fontSize: 18, fontWeight: '900', marginBottom: 20 },
  timerCircle: { width: 80, height: 80, borderRadius: 40, borderWidth: 3, borderColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  timerText: { color: COLORS.white, fontSize: 24, fontWeight: '900' },
  suspectGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center', width: '100%' },
  suspectItem: { width: (width - 70) / 2, padding: 15, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 15, alignItems: 'center' },
  suspectActive: { borderWidth: 2, borderColor: COLORS.error },
  suspectAvatar: { fontSize: 30, marginBottom: 5 },
  suspectName: { color: COLORS.white, fontSize: 14 },
  rankRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 15, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 10, marginBottom: 5, width: '100%' },
  rankName: { color: COLORS.white, fontWeight: '600' },
  rankScore: { color: COLORS.primary, fontWeight: '900' },
});
