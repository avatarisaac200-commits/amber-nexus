
import React, { useEffect, useRef } from 'react';

interface SystemLogProps {
  logs: string[];
}

const SystemLog: React.FC<SystemLogProps> = ({ logs }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div className="h-full flex flex-col font-mono text-[9px]">
      <div className="flex justify-between text-stone-600 font-bold border-b border-stone-900 mb-1 pb-1">
        <span>SESSION_LOG</span>
        <span>NODE: AMBER_X7</span>
      </div>
      <div 
        ref={scrollRef}
        className="flex-grow overflow-y-auto custom-scrollbar space-y-1 pr-2"
      >
        {logs.map((log, i) => (
          <div key={i} className={`${log.startsWith('>') ? 'text-amber-500/80' : 'text-stone-500'} tracking-tight`}>
            {log}
          </div>
        ))}
        <div className="text-amber-500/40 animate-pulse">_</div>
      </div>
    </div>
  );
};

export default SystemLog;
