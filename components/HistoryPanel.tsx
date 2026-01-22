
import React from 'react';
import { GuessResult } from '../types';

interface HistoryPanelProps {
  history: GuessResult[];
  playerName: string;
  isActive: boolean;
  theme: 'amber' | 'white';
  onToggleFlag?: (index: number) => void;
}

const HistoryPanel: React.FC<HistoryPanelProps> = ({ history, playerName, isActive, theme, onToggleFlag }) => {
  const colorClass = theme === 'amber' ? 'text-amber-500' : 'text-white';
  const borderClass = theme === 'amber' ? 'border-amber-500/40' : 'border-stone-500/40';
  const bgActive = theme === 'amber' ? 'bg-amber-500/5' : 'bg-white/5';

  return (
    <div className={`flex flex-col h-full border-2 ${isActive ? borderClass + ' ' + bgActive : 'border-stone-900 opacity-40 grayscale'} transition-all duration-500 overflow-hidden bg-black/60 relative`}>
      <div className={`py-2 text-[9px] font-black uppercase text-center tracking-[0.4em] bg-stone-950/80 flex justify-center items-center gap-2`}>
        {playerName} {isActive ? '[ACTIVE]' : ''}
      </div>
      
      <div className="overflow-y-auto custom-scrollbar flex-grow px-3">
        <table className="w-full text-[12px] border-collapse font-mono">
          <thead>
            <tr className="border-b border-stone-800 text-[8px] font-black uppercase tracking-widest text-stone-600">
              <th className="py-4 text-left">PROBE_HEX</th>
              <th className="py-4 text-center">DEAD</th>
              <th className="py-4 text-center">INJ</th>
              <th className="py-4 text-right">TAG</th>
            </tr>
          </thead>
          <tbody>
            {history.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-20 text-center text-stone-800 font-bold uppercase tracking-[0.4em] text-[8px]">No packets sent</td>
              </tr>
            ) : (
              [...history].reverse().map((h, i) => {
                const originalIndex = history.length - 1 - i;
                return (
                  <tr key={h.timestamp} className={`border-b border-stone-900/40 transition-colors ${h.flagged ? 'bg-amber-500/10 shadow-[inset_0_0_10px_rgba(245,158,11,0.1)]' : ''} ${i === 0 ? 'bg-white/5' : ''}`}>
                    <td className={`py-3 font-black tracking-[0.2em] ${colorClass} ${h.flagged ? 'animate-pulse' : ''}`}>{h.guess}</td>
                    <td className="py-3 text-center font-black text-amber-500">{h.dead}</td>
                    <td className="py-3 text-center font-black text-stone-500">{h.injured}</td>
                    <td className="py-3 text-right">
                      <button 
                        onClick={() => onToggleFlag?.(originalIndex)}
                        className={`p-1.5 border transition-all ${h.flagged ? 'bg-amber-500 border-amber-500 text-black' : 'border-stone-800 text-stone-700 hover:border-stone-600 hover:text-stone-400'}`}
                      >
                        <i className={`fas ${h.flagged ? 'fa-flag' : 'fa-thumbtack'} text-[8px]`}></i>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default HistoryPanel;
