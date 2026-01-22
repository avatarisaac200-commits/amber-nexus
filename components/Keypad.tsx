
import React from 'react';

interface KeypadProps {
  onKeyClick: (val: string) => void;
  disabled?: boolean;
  currentInput?: string;
}

const Keypad: React.FC<KeypadProps> = ({ onKeyClick, disabled, currentInput = '' }) => {
  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

  return (
    <div className="grid grid-cols-3 gap-3 w-full">
      {digits.map((d) => {
        const isDisabled = disabled;
        
        return (
          <button
            key={d}
            disabled={isDisabled}
            onClick={() => onKeyClick(d)}
            className={`h-14 flex items-center justify-center text-2xl font-black rounded-none transition-all border-2 font-mono
              ${isDisabled 
                  ? 'bg-stone-950 border-stone-900 text-stone-800 cursor-not-allowed' 
                  : 'bg-stone-800/40 border-stone-700 hover:border-amber-500 hover:text-amber-500 hover:bg-amber-500/5 text-white shadow-sm'}`}
          >
            {d}
          </button>
        );
      })}
      <button
        disabled={disabled}
        onClick={() => onKeyClick('CLEAR')}
        className={`h-14 flex items-center justify-center text-[10px] font-black rounded-none transition-all border-2 uppercase font-orbitron tracking-widest
            ${disabled 
                ? 'bg-stone-950 border-stone-900 text-stone-800' 
                : 'bg-stone-900 border-stone-800 hover:border-white hover:text-white text-stone-400'}`}
      >
        DEL
      </button>
      <button
        disabled={disabled}
        onClick={() => onKeyClick('ENTER')}
        className={`h-14 flex items-center justify-center text-[10px] font-black rounded-none transition-all border-2 uppercase font-orbitron tracking-widest
            ${disabled 
                ? 'bg-stone-950 border-stone-900 text-stone-800' 
                : 'bg-amber-600/20 border-amber-600 hover:bg-amber-600 text-amber-500 hover:text-black shadow-[0_0_15px_rgba(245,158,11,0.2)]'}`}
      >
        SEND
      </button>
    </div>
  );
};

export default Keypad;
