
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { GameStatus, GameState, UserProfile, GameMode, Difficulty, GuessResult } from './types';
import { cloud, calculateDI } from './services/firebaseService';
import { gemini } from './services/geminiService';
import { audio } from './services/audioService';
import HistoryPanel from './components/HistoryPanel';
import Keypad from './components/Keypad';
import MatrixBackground from './components/MatrixBackground';
import SystemLog from './components/SystemLog';
import Leaderboard from './components/Leaderboard';

const STORAGE_KEY = 'nexus_cloud_v1';

const App: React.FC = () => {
  const [profile, setProfile] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : null;
  });

  const [state, setState] = useState<GameState>({
    playerTargetSet: false,
    opponentTargetSet: false,
    playerHistory: [],
    opponentHistory: [],
    status: profile ? GameStatus.IDLE : GameStatus.ONBOARDING,
    mode: null,
    activeTurn: 'PLAYER',
    playerTime: 300,
    opponentTime: 300,
    roomId: null,
    logs: ['CLOUD INITIALIZED.', 'WAITING FOR OPERATOR CREDENTIALS...'],
    neuralLinkActive: false
  });

  const [inputBuffer, setInputBuffer] = useState<string>('');
  const [tempName, setTempName] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('INTERMEDIATE');
  const [syncing, setSyncing] = useState(false);
  const [roomData, setRoomData] = useState<any>(null);
  const [offlineTarget, setOfflineTarget] = useState<string | null>(null);
  const [showResignConfirm, setShowResignConfirm] = useState(false);
  const liveSessionRef = useRef<any>(null);

  const addLog = useCallback((msg: string) => {
    setState(s => ({ ...s, logs: [...s.logs.slice(-15), `> ${msg}`] }));
  }, []);

  const handleQuit = () => {
    audio.playBack();
    audio.stopMatchmakingSound();
    if (liveSessionRef.current) {
      liveSessionRef.current.then((s: any) => {
        try { s.close(); } catch(e) {}
      });
      liveSessionRef.current = null;
    }
    setState(s => ({
      ...s,
      status: GameStatus.IDLE,
      mode: null,
      playerHistory: [],
      opponentHistory: [],
      roomId: null,
      playerTargetSet: false,
      opponentTargetSet: false,
      neuralLinkActive: false
    }));
    setOfflineTarget(null);
    setRoomData(null);
    setShowResignConfirm(false);
    addLog('SESSION TERMINATED. RETURNED TO IDLE.');
  };

  const handleResign = async () => {
    if (!state.roomId || !profile) return;
    audio.playFailure();
    setSyncing(true);
    const opponentId = roomData.player1Id === profile.uid ? roomData.player2Id : roomData.player1Id;
    await cloud.resignRoom(state.roomId, profile.uid, opponentId);
    setSyncing(false);
    setShowResignConfirm(false);
    addLog('NODE CONCEDED. TERMINATING UPLINK.');
  };

  const handleToggleFlag = async (isPlayer1History: boolean, index: number) => {
    if (state.mode === GameMode.ONLINE && state.roomId) {
      audio.playKeyPress();
      await cloud.toggleGuessFlag(state.roomId, isPlayer1History, index);
    } else {
      // Offline mode flagging
      setState(s => {
        const history = isPlayer1History ? [...s.playerHistory] : [...s.opponentHistory];
        if (history[index]) {
          history[index] = { ...history[index], flagged: !history[index].flagged };
        }
        return isPlayer1History ? { ...s, playerHistory: history } : { ...s, opponentHistory: history };
      });
    }
  };

  const handleLogout = async () => {
    audio.playBack();
    setSyncing(true);
    await cloud.logout();
    localStorage.removeItem(STORAGE_KEY);
    setProfile(null);
    setState(s => ({ ...s, status: GameStatus.ONBOARDING }));
    setSyncing(false);
  };

  const toggleNeuralLink = async () => {
    audio.playKeyPress();
    if (state.neuralLinkActive) {
      if (liveSessionRef.current) {
        liveSessionRef.current.then((s: any) => {
          try { s.close(); } catch(e) {}
        });
      }
      liveSessionRef.current = null;
      setState(s => ({ ...s, neuralLinkActive: false }));
      addLog('NEURAL LINK DISCONNECTED.');
    } else {
      setState(s => ({ ...s, neuralLinkActive: true }));
      addLog('ESTABLISHING NEURAL UPLINK...');
      liveSessionRef.current = gemini.connectNeuralLink({
        onMessage: (txt) => addLog(`AI_COMS: ${txt.toUpperCase()}`)
      });
    }
  };

  const sendToLive = (text: string) => {
    if (liveSessionRef.current && state.neuralLinkActive) {
      console.debug('Neural Link Telemetry Logged:', text);
    }
  };

  useEffect(() => {
    if (state.mode === GameMode.ONLINE && state.roomId) {
      const unsubscribe = cloud.listenToRoom(state.roomId, (data) => {
        if (!data) return;
        setRoomData(data);
        const isPlayer1 = data.player1Id === profile?.uid;
        const pTarget = isPlayer1 ? data.player1Target : data.player2Target;
        const oTarget = isPlayer1 ? data.player2Target : data.player1Target;
        const pHist = isPlayer1 ? data.player1History : data.player2History;
        const oHist = isPlayer1 ? data.player2History : data.player1History;

        let status = state.status;
        if (data.status === 'finished') {
          audio.stopMatchmakingSound();
          status = data.winnerId === profile?.uid ? GameStatus.WON : GameStatus.LOST;
          if (status === GameStatus.WON) {
            audio.playVictory();
            sendToLive("Victory achieved.");
          } else {
            audio.playFailure();
            sendToLive("Terminal failure.");
          }
        } else if (pTarget && oTarget) {
          audio.stopMatchmakingSound();
          status = GameStatus.PLAYING;
        } else if (data.status === 'setup') {
          status = GameStatus.SETUP;
        }

        setState(s => ({
          ...s,
          playerTargetSet: !!pTarget,
          opponentTargetSet: !!oTarget,
          playerHistory: pHist || [],
          opponentHistory: oHist || [],
          status: status,
          activeTurn: (data.activeTurn === (isPlayer1 ? "player1" : "player2")) ? 'PLAYER' : 'OPPONENT'
        }));
      });
      return () => unsubscribe();
    }
  }, [state.roomId, state.mode, profile?.uid, state.status]);

  const onKeyClick = async (val: string) => {
    if (val === 'CLEAR') {
      audio.playDelete();
      return setInputBuffer('');
    }
    if (val === 'ENTER') {
      if (inputBuffer.length !== 4) {
        audio.playFailure();
        return addLog('ERR: PACKET SIZE MISMATCH');
      }
      audio.playEnter();
      const guess = inputBuffer;
      setInputBuffer('');

      if (state.mode === GameMode.ONLINE) {
        setSyncing(true);
        const isPlayer1 = roomData?.player1Id === profile?.uid;
        if (state.status === GameStatus.SETUP) {
          await cloud.setTarget(state.roomId!, profile!.uid, guess, isPlayer1);
          addLog('CIPHER ENCRYPTED.');
        } else {
          const opponentTarget = isPlayer1 ? roomData.player2Target : roomData.player1Target;
          const currentHistory = isPlayer1 ? roomData.player1History : roomData.player2History;
          const { dead, injured } = await cloud.submitGuess(state.roomId!, profile!.uid, guess, opponentTarget, currentHistory, isPlayer1);
          sendToLive(`Guess payload: ${guess} -> D:${dead} I:${injured}`);
        }
        setSyncing(false);
      } else {
        const { dead, injured } = calculateDI(guess, offlineTarget || '0000');
        const newStatus = dead === 4 ? GameStatus.WON : GameStatus.PLAYING;
        if (newStatus === GameStatus.WON) audio.playVictory();
        
        setState(s => ({
          ...s,
          playerHistory: [...s.playerHistory, { guess, dead, injured, timestamp: Date.now(), flagged: false }],
          status: newStatus
        }));
        addLog(`PROBE: ${guess} -> D:${dead} I:${injured}`);
      }
      return;
    }
    if (inputBuffer.length < 4) {
      audio.playKeyPress();
      setInputBuffer(prev => prev + val);
    }
  };

  const handleAuthGoogle = async () => {
    audio.playKeyPress();
    setSyncing(true);
    try {
      const profileData = await cloud.authenticateGoogle(selectedDifficulty);
      setProfile(profileData as any);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profileData));
      setState(s => ({ ...s, status: GameStatus.IDLE }));
      audio.playEnter();
    } catch (e: any) { addLog('AUTH ERROR'); audio.playFailure(); }
    finally { setSyncing(false); }
  };

  const handleAuthAnonymous = async () => {
    if (!tempName) return;
    audio.playKeyPress();
    setSyncing(true);
    try {
      const profileData = await cloud.authenticateAnonymous(tempName, selectedDifficulty);
      setProfile(profileData as any);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profileData));
      setState(s => ({ ...s, status: GameStatus.IDLE }));
      audio.playEnter();
    } catch (e: any) { addLog('AUTH ERROR'); audio.playFailure(); }
    finally { setSyncing(false); }
  };

  const startMatchmaking = async () => {
    audio.playEnter();
    audio.startMatchmakingSound();
    setSyncing(true);
    try {
      const rid = await cloud.findOrCreateRoom(profile!.uid);
      setState(s => ({ ...s, roomId: rid, status: GameStatus.MATCHMAKING, mode: GameMode.ONLINE }));
    } catch (e) { 
      addLog('MATCHMAKING ERROR'); 
      audio.stopMatchmakingSound();
      audio.playFailure();
    }
    finally { setSyncing(false); }
  };

  const startOfflineMode = () => {
    audio.playEnter();
    const aiTarget = Array.from({length: 4}, () => Math.floor(Math.random() * 10)).join('');
    setOfflineTarget(aiTarget);
    setState(s => ({ 
      ...s, 
      status: GameStatus.PLAYING, 
      mode: GameMode.OFFLINE, 
      playerTargetSet: true, 
      opponentTargetSet: false,
      playerHistory: [] 
    }));
    addLog('OFFLINE MODE INITIATED. TARGET GENERATED.');
  };

  if (state.status === GameStatus.ONBOARDING) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center p-6 bg-[#0c0a09]">
        <MatrixBackground />
        <div className="z-10 w-full max-w-sm industrial-panel p-8 amber-border shadow-[0_0_40px_rgba(245,158,11,0.1)]">
          <div className="terminal-header mb-8">NEXUS_BOOT_SEQUENCE</div>
          <div className="mb-6">
            <div className="text-[8px] text-stone-500 font-black uppercase mb-2 tracking-widest">SELECT_AI_PROTOCOL</div>
            <div className="grid grid-cols-3 gap-2">
              {(['NOOB', 'INTERMEDIATE', 'EXPERT'] as Difficulty[]).map(d => (
                <button key={d} onClick={() => { audio.playKeyPress(); setSelectedDifficulty(d); }} className={`py-3 text-[9px] font-black border transition-all ${selectedDifficulty === d ? 'bg-amber-500 text-black border-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]' : 'bg-transparent text-stone-600 border-stone-800 hover:border-stone-600'}`}>{d}</button>
              ))}
            </div>
          </div>
          <div className="space-y-6">
            <button onClick={handleAuthGoogle} className="w-full py-4 bg-transparent border-2 border-blue-600/50 text-blue-400 font-black uppercase hover:bg-blue-600/10 transition-all text-xs flex items-center justify-center gap-3">
              <i className="fab fa-google"></i> SECURE_UPLINK
            </button>
            <div className="space-y-4">
              <input type="text" value={tempName} onChange={(e) => setTempName(e.target.value)} className="w-full bg-black border border-stone-800 p-4 text-amber-500 focus:outline-none focus:border-amber-500 font-mono text-xs uppercase" placeholder="OPERATOR_ALIAS..." />
              <button onClick={handleAuthAnonymous} className="w-full py-4 bg-amber-600/20 border-2 border-amber-600 text-amber-500 font-black uppercase hover:bg-amber-600 hover:text-black transition-all text-xs" disabled={tempName.length < 3 || syncing}>EXECUTE_ONBOARDING</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-full flex flex-col bg-[#0c0a09] relative overflow-hidden">
      <MatrixBackground />
      <header className="z-10 p-4 border-b border-stone-800 flex justify-between items-center bg-black/40 backdrop-blur-md">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-4">
            {state.status !== GameStatus.IDLE && (
              <button onClick={handleQuit} className="p-2 border border-stone-800 text-stone-500 hover:text-white hover:border-white transition-all">
                <i className="fas fa-chevron-left text-xs"></i>
              </button>
            )}
            <div>
              <h1 className="text-xl font-black font-orbitron text-amber-500 neon-amber tracking-tighter">AMBER_NEXUS</h1>
              <div className="text-[7px] text-stone-500 font-bold uppercase tracking-[0.2em]">NODE: {state.mode || 'IDLE'}</div>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {state.status === GameStatus.PLAYING && state.mode === GameMode.ONLINE && (
             <div className="relative">
                <button 
                  onClick={() => setShowResignConfirm(!showResignConfirm)}
                  className={`px-3 py-1.5 border-2 text-[8px] font-black uppercase tracking-widest transition-all ${showResignConfirm ? 'bg-red-600 border-red-600 text-white' : 'border-red-900/50 text-red-700 hover:text-red-500 hover:border-red-500'}`}
                >
                  {showResignConfirm ? 'CONFIRM_ABORT?' : 'RESIGN_NODE'}
                </button>
                {showResignConfirm && (
                  <div className="absolute top-full right-0 mt-2 flex gap-2">
                    <button onClick={handleResign} className="px-3 py-1 bg-red-600 text-white text-[8px] font-bold uppercase">YES</button>
                    <button onClick={() => setShowResignConfirm(false)} className="px-3 py-1 bg-stone-800 text-white text-[8px] font-bold uppercase">NO</button>
                  </div>
                )}
             </div>
          )}
          {state.mode === GameMode.ONLINE && (
            <button 
              onClick={toggleNeuralLink}
              className={`flex items-center gap-2 px-3 py-1.5 border-2 text-[8px] font-black transition-all uppercase tracking-widest ${state.neuralLinkActive ? 'bg-amber-500 text-black border-amber-500' : 'bg-transparent text-stone-600 border-stone-800'}`}
            >
              <i className={`fas fa-brain ${state.neuralLinkActive ? 'animate-pulse' : ''}`}></i>
              {state.neuralLinkActive ? 'LINK_ACTIVE' : 'NEURAL_LINK'}
            </button>
          )}
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <div className="text-[9px] font-black text-stone-300 font-mono">{profile?.name} <span className="text-amber-500 bg-amber-500/10 px-1 py-0.5">[{profile?.elo}]</span></div>
            </div>
            {state.status === GameStatus.IDLE && (
               <button onClick={handleLogout} className="p-2 border border-red-900/50 text-red-500 hover:bg-red-500 hover:text-black transition-all text-[10px] font-black uppercase">
                 <i className="fas fa-power-off"></i>
               </button>
            )}
          </div>
        </div>
      </header>

      <main className="z-10 flex-grow p-4 grid grid-cols-12 gap-4 overflow-hidden">
        <div className="col-span-12 lg:col-span-8 flex flex-col gap-4 overflow-hidden">
          {state.status === GameStatus.IDLE || state.status === GameStatus.MATCHMAKING ? (
            <div className="flex-grow flex flex-col items-center justify-center gap-8">
              {state.status === GameStatus.MATCHMAKING ? (
                 <div className="industrial-panel p-16 amber-border text-center animate-pulse">
                    <div className="text-xl font-black text-amber-500 uppercase tracking-[0.5em] mb-4">MATCHMAKING_IN_PROGRESS</div>
                    <div className="text-[10px] text-stone-500 mb-8 font-mono">SCANNING REMOTE CLUSTERS...</div>
                    <button onClick={handleQuit} className="px-8 py-3 bg-stone-900 border border-stone-800 text-stone-500 hover:text-white font-black uppercase text-xs tracking-widest transition-all">ABORT_SCAN</button>
                 </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-2xl">
                  <div onClick={startMatchmaking} className="industrial-panel p-12 amber-border cursor-pointer group hover:bg-amber-500/5 transition-all text-center">
                     <div className="text-xl font-black text-amber-500 uppercase tracking-[0.3em] mb-4">ARENA_UPLINK</div>
                     <p className="text-[10px] text-stone-500 uppercase font-bold">Combat human operators.</p>
                  </div>
                  <div onClick={startOfflineMode} className="industrial-panel p-12 border-stone-700 cursor-pointer group hover:border-white transition-all text-center">
                     <div className="text-xl font-black text-white uppercase tracking-[0.3em] mb-4">OFFLINE_PROBE</div>
                     <p className="text-[10px] text-stone-500 uppercase font-bold">Standard code breaking.</p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-grow flex flex-col gap-3 overflow-hidden">
               <div className={`grid ${state.mode === GameMode.OFFLINE ? 'grid-cols-1 max-w-lg mx-auto w-full' : 'grid-cols-2'} gap-3 flex-grow overflow-hidden`}>
                  <HistoryPanel 
                    history={state.playerHistory} 
                    playerName="PLAYER_HISTORY" 
                    isActive={state.activeTurn === 'PLAYER' || state.mode === GameMode.OFFLINE} 
                    theme="amber" 
                    onToggleFlag={(idx) => handleToggleFlag(roomData?.player1Id === profile?.uid, idx)}
                  />
                  {state.mode === GameMode.ONLINE && (
                    <HistoryPanel 
                      history={state.opponentHistory} 
                      playerName="REMOTE_NODE" 
                      isActive={state.activeTurn === 'OPPONENT'} 
                      theme="white" 
                      onToggleFlag={(idx) => handleToggleFlag(roomData?.player1Id !== profile?.uid, idx)}
                    />
                  )}
               </div>
               
               {state.status !== GameStatus.WON && state.status !== GameStatus.LOST && (
                 <div className="industrial-panel p-6 amber-border bg-black/60 shadow-2xl">
                    <div className="flex justify-between items-center mb-6 border-b border-stone-800 pb-3">
                      <div className="text-[9px] font-black text-stone-500 uppercase tracking-widest">INPUT_BUFFER</div>
                      <div className="text-amber-500 font-black font-mono text-4xl tracking-[0.3em]">{inputBuffer.padEnd(4, '_')}</div>
                    </div>
                    <Keypad onKeyClick={onKeyClick} currentInput={inputBuffer} disabled={syncing || (state.status === GameStatus.PLAYING && state.activeTurn === 'OPPONENT' && state.mode === GameMode.ONLINE)} />
                 </div>
               )}

               {(state.status === GameStatus.WON || state.status === GameStatus.LOST) && (
                 <div className="industrial-panel p-10 text-center amber-border">
                    <div className={`text-5xl font-black uppercase tracking-tighter mb-4 ${state.status === GameStatus.WON ? 'text-amber-500' : 'text-red-500'}`}>
                      {state.status === GameStatus.WON ? 'NODE_BREACHED' : 'SYSTEM_FAILURE'}
                    </div>
                    <button onClick={handleQuit} className="px-10 py-4 bg-amber-500 text-black font-black uppercase text-sm tracking-widest hover:bg-amber-600 transition-all">RETURN_TO_BASE</button>
                 </div>
               )}
            </div>
          )}
        </div>
        <div className="hidden lg:col-span-4 lg:flex flex-col gap-4 overflow-hidden">
            <div className="h-1/2"><Leaderboard /></div>
            <div className="h-1/2 industrial-panel p-4 border-stone-800 bg-black/40"><SystemLog logs={state.logs} /></div>
        </div>
      </main>
    </div>
  );
};

export default App;
