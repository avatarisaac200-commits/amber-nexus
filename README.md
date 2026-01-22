
# AMBER_NEXUS: Dead & Injured

A high-stakes, cyberpunk-themed number guessing game (Bulls and Cows) built with React, Firebase, and Google Gemini.

## 🚀 Deployment to Vercel

1. **Push your code to GitHub**.
2. **Import to Vercel**:
   - Log in to [Vercel](https://vercel.com).
   - Click **Add New** > **Project**.
   - Select your `amber-nexus` repository.
3. **Environment Variables**:
   - In the **Environment Variables** section of the Vercel setup, add:
     - **Key**: `API_KEY`
     - **Value**: *Your Google Gemini API Key* (from [AI Studio](https://aistudio.google.com/))
4. **Deploy**: Click **Deploy**. Vercel will automatically detect Vite and build the project.

## 🚀 Features

- **Multiplayer Arena (Online)**: Real-time 1v1 matchmaking using Firebase Firestore as an authoritative backend. Features ELO-based ranking and global leaderboards.
- **Offline Probe (Single Player)**: A pure, distraction-free environment to practice your code-breaking skills against a random 4-digit target. No AI turns, just you vs. the cipher.
- **Neural Link (Gemini Live API)**: (Online Mode Only) Establish a live uplink with a cynical AI narrator that provides real-time commentary on your performance using the Gemini 2.5 Flash Native Audio model.
- **Authoritative Logic**: Game state and results are calculated via Firebase Transactions to prevent client-side manipulation.
- **Synthesized Audio**: Dynamic SFX generated via the Web Audio API for keypresses, breaches, and system failures.
- **Industrial UI**: A high-fidelity "terminal" aesthetic using Tailwind CSS, custom scanline overlays, and matrix-inspired backgrounds.

## 🛠️ Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS
- **Backend/Database**: Firebase (Auth, Firestore)
- **AI Integration**: Google GenAI SDK (Gemini Live API)
- **Audio**: Web Audio API (OscillatorNode, GainNode)

## 📦 Local Setup

1. **Install Dependencies**:
   ```bash
   npm install
   ```
2. **Run Dev**:
   ```bash
   npm run dev
   ```

## 🎮 How to Play

1. **The Goal**: Guess the 4-digit hidden cipher.
2. **Dead**: A digit is correct and in the correct position.
3. **Injured**: A digit is correct but in the wrong position.
4. **Victory**: Achieve **4 Dead** to breach the node.

## 🛡️ Security

This application uses **Firebase Auth** for secure session management and **Firestore Transactions** to handle ELO updates, ensuring competitive integrity.
