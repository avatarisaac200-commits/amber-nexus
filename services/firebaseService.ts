import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, signInWithPopup, GoogleAuthProvider, signOut } from "firebase/auth";
import { getFirestore, collection, addDoc, updateDoc, doc, onSnapshot, query, where, limit, getDocs, orderBy, serverTimestamp, setDoc, getDoc, runTransaction } from "firebase/firestore";
import { Difficulty, GuessResult } from "../types";

// Firebase initialization configuration
const firebaseConfig = {
  apiKey: "AIzaSyB2bhKGT8nwb0GZMJJ7tGNUuD2vX_cHDJA",
  authDomain: "nexus-di.firebaseapp.com",
  projectId: "nexus-di",
  storageBucket: "nexus-di.firebasestorage.app",
  messagingSenderId: "216208763039",
  appId: "1:216208763039:web:8c1cc2b044ee7dd0c89aaa",
  measurementId: "G-767S68S4WD"
};

// Initialize Firebase once for the module
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

const getInitialElo = (difficulty: Difficulty): number => {
  switch (difficulty) {
    case 'NOOB': return 200;
    case 'INTERMEDIATE': return 500;
    case 'EXPERT': return 800;
    default: return 500;
  }
};

export const cloud = {
  logout: async () => {
    await signOut(auth);
  },

  authenticateAnonymous: async (name: string, difficulty: Difficulty) => {
    try {
      const cred = await signInAnonymously(auth);
      const user = cred.user;
      const profileRef = doc(db, "profiles", user.uid);
      const profileSnap = await getDoc(profileRef);

      const initialElo = getInitialElo(difficulty);
      
      let profileData = {
        name: name || `OP_${user.uid.slice(0, 4)}`,
        elo: profileSnap.exists() ? profileSnap.data()?.elo : initialElo,
        difficulty: difficulty || 'INTERMEDIATE',
        uid: user.uid,
        authType: 'anonymous',
        lastActive: serverTimestamp()
      };

      await setDoc(profileRef, profileData, { merge: true });
      return profileData;
    } catch (e) {
      console.error("Auth Error:", e);
      throw e;
    }
  },

  authenticateGoogle: async (difficulty: Difficulty) => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      const profileRef = doc(db, "profiles", user.uid);
      const profileSnap = await getDoc(profileRef);

      const initialElo = getInitialElo(difficulty);

      const profileData = {
        name: user.displayName || `OP_${user.uid.slice(0, 4)}`,
        elo: profileSnap.exists() ? profileSnap.data()?.elo : initialElo,
        difficulty: difficulty || (profileSnap.exists() ? profileSnap.data()?.difficulty : 'INTERMEDIATE'),
        uid: user.uid,
        authType: 'google',
        lastActive: serverTimestamp()
      };

      await setDoc(profileRef, profileData, { merge: true });
      return profileData;
    } catch (e) {
      console.error("Google Auth Error:", e);
      throw e;
    }
  },

  getLeaderboard: async () => {
    const q = query(collection(db, "profiles"), orderBy("elo", "desc"), limit(10));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d, i) => ({ ...d.data(), rank: i + 1 }));
  },

  findOrCreateRoom: async (userId: string) => {
    const roomsRef = collection(db, "rooms");
    const q = query(roomsRef, where("status", "==", "waiting"), limit(1));
    const snapshot = await getDocs(q);

    if (!snapshot.empty) {
      const room = snapshot.docs[0];
      if (room.data().player1Id === userId) return room.id;

      await updateDoc(doc(db, "rooms", room.id), {
        player2Id: userId,
        status: "setup",
        updatedAt: serverTimestamp()
      });
      return room.id;
    } else {
      const newRoom = await addDoc(roomsRef, {
        player1Id: userId,
        player2Id: null,
        status: "waiting",
        player1History: [],
        player2History: [],
        player1Target: null,
        player2Target: null,
        activeTurn: "player1",
        winnerId: null,
        createdAt: serverTimestamp()
      });
      return newRoom.id;
    }
  },

  setTarget: async (roomId: string, userId: string, target: string, isPlayer1: boolean) => {
    const update: any = {};
    if (isPlayer1) update.player1Target = target;
    else update.player2Target = target;
    await updateDoc(doc(db, "rooms", roomId), update);
  },

  submitGuess: async (roomId: string, userId: string, guess: string, target: string, history: GuessResult[], isPlayer1: boolean) => {
    const { dead, injured } = calculateDI(guess, target);
    const newHistory = [...history, { guess, dead, injured, timestamp: Date.now(), flagged: false }];
    
    const update: any = {
      activeTurn: isPlayer1 ? "player2" : "player1",
      updatedAt: serverTimestamp()
    };
    
    if (isPlayer1) update.player1History = newHistory;
    else update.player2History = newHistory;

    if (dead === 4) {
      update.status = "finished";
      update.winnerId = userId;
    }

    await updateDoc(doc(db, "rooms", roomId), update);
    
    if (dead === 4) {
      await cloud.resolveElo(roomId, userId);
    }

    return { dead, injured };
  },

  toggleGuessFlag: async (roomId: string, isPlayer1History: boolean, guessIndex: number) => {
    await runTransaction(db, async (transaction) => {
      const roomRef = doc(db, "rooms", roomId);
      const roomSnap = await transaction.get(roomRef);
      if (!roomSnap.exists()) return;

      const data = roomSnap.data();
      const historyKey = isPlayer1History ? "player1History" : "player2History";
      const history = [...(data[historyKey] || [])];
      
      if (history[guessIndex]) {
        history[guessIndex].flagged = !history[guessIndex].flagged;
        transaction.update(roomRef, { [historyKey]: history });
      }
    });
  },

  resignRoom: async (roomId: string, resigingUserId: string, opponentUserId: string) => {
    await updateDoc(doc(db, "rooms", roomId), {
      status: "finished",
      winnerId: opponentUserId,
      updatedAt: serverTimestamp(),
      resigned: true
    });
    await cloud.resolveElo(roomId, opponentUserId);
  },

  resolveElo: async (roomId: string, winnerId: string) => {
    await runTransaction(db, async (transaction) => {
      const roomDoc = await transaction.get(doc(db, "rooms", roomId));
      if (!roomDoc.exists() || roomDoc.data()?.eloProcessed) return;

      const data = roomDoc.data();
      const p1Ref = doc(db, "profiles", data?.player1Id);
      const p2Ref = doc(db, "profiles", data?.player2Id);
      
      const p1Snap = await transaction.get(p1Ref);
      const p2Snap = await transaction.get(p2Ref);

      if (!p1Snap.exists() || !p2Snap.exists()) return;

      const p1Elo = p1Snap.data()?.elo;
      const p2Elo = p2Snap.data()?.elo;
      
      const k = 32;
      const exp1 = 1 / (1 + Math.pow(10, (p2Elo - p1Elo) / 400));
      const exp2 = 1 / (1 + Math.pow(10, (p1Elo - p2Elo) / 400));
      
      const score1 = winnerId === data?.player1Id ? 1 : 0;
      const score2 = winnerId === data?.player2Id ? 1 : 0;

      const newP1Elo = Math.round(p1Elo + k * (score1 - exp1));
      const newP2Elo = Math.round(p2Elo + k * (score2 - exp2));

      transaction.update(p1Ref, { elo: newP1Elo });
      transaction.update(p2Ref, { elo: newP2Elo });
      transaction.update(doc(db, "rooms", roomId), { eloProcessed: true });
    });
  },

  listenToRoom: (roomId: string, callback: (data: any) => void) => {
    return onSnapshot(doc(db, "rooms", roomId), (doc) => {
      callback(doc.data());
    });
  }
};

/**
 * Calculates 'Dead' (correct digit, correct position) and 
 * 'Injured' (correct digit, wrong position).
 */
export function calculateDI(guess: string, target: string) {
  let dead = 0, injured = 0;
  const gArr = guess.split(''), tArr = target.split('');
  for (let i = 0; i < target.length; i++) {
    if (gArr[i] === tArr[i]) { dead++; gArr[i] = 'X'; tArr[i] = 'Y'; }
  }
  for (let i = 0; i < target.length; i++) {
    if (gArr[i] !== 'X') {
      const idx = tArr.indexOf(gArr[i]);
      if (idx !== -1) { injured++; tArr[idx] = 'Y'; }
    }
  }
  return { dead, injured };
}