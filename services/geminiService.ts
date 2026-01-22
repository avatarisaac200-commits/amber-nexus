
import { GoogleGenAI, GenerateContentResponse, Modality, LiveServerMessage } from "@google/genai";
import { GuessResult, Difficulty } from "../types";

// Manual base64 encoding following guideline examples
function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Manual base64 decoding following guideline examples
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Audio decoding for raw PCM streams returned by Gemini Live API
// Reverted to exactly match coding guidelines example
async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

export const gemini = {
  // Logic for smart guessing using text generation models
  async getSmartGuess(history: GuessResult[], difficulty: Difficulty = 'INTERMEDIATE'): Promise<string> {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const historyPrompt = history.map(h => `Guess: ${h.guess}, Dead: ${h.dead}, Injured: ${h.injured}`).join('\n');
    const prompt = `History:\n${historyPrompt || 'None'}\nNext 4-digit guess?`;

    const modelName = difficulty === 'EXPERT' ? 'gemini-3-pro-preview' : 'gemini-3-flash-preview';
    
    const config: any = {
      systemInstruction: `You are a hacker AI. Return ONLY 4 digits. Logic level: ${difficulty}`,
      temperature: difficulty === 'EXPERT' ? 0.1 : 0.8,
    };
    // Thinking Config is only available for Gemini 3 and 2.5 series models.
    // Per coding guidelines, when setting thinkingBudget, maxOutputTokens should also be set.
    if (difficulty === 'EXPERT') {
      config.maxOutputTokens = 33000;
      config.thinkingConfig = { thinkingBudget: 32768 };
    }

    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config
      });
      // Extracting generated text directly from response property (not a method)
      return response.text?.trim().match(/\d{4}/)?.[0] || Math.floor(1000 + Math.random() * 9000).toString();
    } catch (e) {
      return Math.floor(1000 + Math.random() * 9000).toString();
    }
  },

  // Establishes a Live API session for the Narrator
  async connectNeuralLink(callbacks: { onMessage: (txt: string) => void }) {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    const outputNode = outputAudioContext.createGain();
    outputNode.connect(outputAudioContext.destination);
    
    // tracks end of audio playback queue for gapless scheduling
    let nextStartTime = 0;
    const sources = new Set<AudioBufferSourceNode>();

    return ai.live.connect({
      model: 'gemini-2.5-flash-native-audio-preview-12-2025',
      callbacks: {
        onopen: () => console.log('Neural Link Established'),
        onmessage: async (message: LiveServerMessage) => {
          // Process transcription of model's output audio
          if (message.serverContent?.outputTranscription) {
            callbacks.onMessage(message.serverContent.outputTranscription.text);
          }
          // Handle incoming audio bytes from the model
          const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
          if (base64Audio) {
            nextStartTime = Math.max(nextStartTime, outputAudioContext.currentTime);
            const audioBuffer = await decodeAudioData(decode(base64Audio), outputAudioContext, 24000, 1);
            const source = outputAudioContext.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(outputNode);
            source.addEventListener('ended', () => {
              sources.delete(source);
            });
            // Schedule smooth playback at the exact end of previous chunk
            source.start(nextStartTime);
            nextStartTime += audioBuffer.duration;
            sources.add(source);
          }
          // Handle interruptions by clearing the playback queue
          const interrupted = message.serverContent?.interrupted;
          if (interrupted) {
            for (const source of sources.values()) {
              try { source.stop(); } catch(e) {}
              sources.delete(source);
            }
            nextStartTime = 0;
          }
        },
        onerror: (e) => console.error('Neural Link Error', e),
        onclose: () => console.log('Neural Link Terminated'),
      },
      config: {
        // Only one modality allowed, and it must be Modality.AUDIO
        responseModalities: [Modality.AUDIO],
        outputAudioTranscription: {},
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } } },
        systemInstruction: "You are a cold, cynical AI Narrator for a high-stakes hacking game called Dead and Injured. When a player makes a guess, mock their logic if it's bad, or praise them if they get 'Dead' digits. Keep it short and cyberpunk-themed."
      }
    });
  }
};
