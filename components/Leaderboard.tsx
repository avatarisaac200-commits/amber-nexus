
import React, { useEffect, useState } from 'react';
import { cloud } from '../services/firebaseService';

const Leaderboard: React.FC = () => {
  const [ranks, setRanks] = useState<any[]>([]);

  useEffect(() => {
    cloud.getLeaderboard().then(setRanks);
  }, []);

  return (
    <div className="industrial-panel border-stone-800 p-4 h-full flex flex-col">
      <div className="terminal-header mb-3">GLOBAL_OPERATOR_RANKS</div>
      <div className="space-y-2 overflow-y-auto custom-scrollbar flex-grow">
        {ranks.map((r) => (
          <div key={r.rank} className="flex items-center justify-between p-2 border border-stone-900 bg-stone-950/40 hover:border-amber-900 transition-all">
            <div className="flex items-center gap-3">
              <span className="text-[10px] font-black text-stone-600 font-mono">0{r.rank}</span>
              <span className="text-xs font-black text-stone-200 uppercase tracking-widest">{r.name}</span>
            </div>
            <div className="text-[10px] font-black text-amber-500 font-mono">[{r.elo} ELO]</div>
          </div>
        ))}
      </div>
      <div className="mt-3 pt-2 border-t border-stone-900 flex justify-between items-center opacity-40">
        <span className="text-[8px] font-bold text-stone-500 uppercase">Total Nodes Active: 1,492</span>
        <div className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-blink"></div>
      </div>
    </div>
  );
};

export default Leaderboard;
