
import { io, Socket } from 'socket.io-client';

/**
 * In a real production environment, this would connect to a Node.js/Socket.io server.
 * For this demo, we simulate the authoritative logic locally while maintaining 
 * the async/event-driven structure of a real socket server.
 */
class AuthoritativeSocket {
  private listeners: Record<string, Function[]> = {};
  private secretCodes: Record<string, string> = {}; // ONLY the "server" knows these

  on(event: string, callback: Function) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
  }

  emit(event: string, payload: any) {
    // Simulate server latency
    setTimeout(() => {
      this.handleServerLogic(event, payload);
    }, 200 + Math.random() * 300);
  }

  private handleServerLogic(event: string, payload: any) {
    switch (event) {
      case 'JOIN_LOBBY':
        this.trigger('CONNECTED', { status: 'STABLE' });
        this.trigger('LOG', 'AUTHENTICATED WITH CENTRAL CLUSTER [0x7FF]');
        break;
      
      case 'CREATE_ROOM':
        const rid = Math.floor(1000 + Math.random() * 9000).toString();
        this.trigger('ROOM_CREATED', { roomId: rid });
        this.trigger('LOG', `ROOM ${rid} INITIALIZED ON SERVER NODE.`);
        break;

      case 'SUBMIT_TARGET':
        // The server stores the code. The client doesn't get to see the opponent's.
        this.secretCodes[payload.userId] = payload.target;
        this.trigger('TARGET_ACCEPTED', { userId: payload.userId });
        this.trigger('LOG', `CIPHER REGISTERED FOR NODE ${payload.userId.slice(0,4)}`);
        break;

      case 'SUBMIT_GUESS':
        // SERVER-SIDE LOGIC
        const target = "4821"; // Mocked target for demo, in real it would be fetched from room state
        const result = this.calculate(payload.guess, target);
        this.trigger('GUESS_RESULT', { ...result, guess: payload.guess });
        this.trigger('LOG', `PACKET PROCESSED: ${payload.guess} -> D:${result.dead} I:${result.injured}`);
        break;
    }
  }

  private trigger(event: string, data: any) {
    this.listeners[event]?.forEach(cb => cb(data));
  }

  private calculate(guess: string, target: string) {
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
}

export const socket = new AuthoritativeSocket();
