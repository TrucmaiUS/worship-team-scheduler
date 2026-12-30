import { useState } from 'react';
import { eventColors, isEventColor } from '@/lib/eventColors';

export function EventColorPicker({ initialColor }: { initialColor?: string | null }) {
  const [selected, setSelected] = useState(isEventColor(initialColor) ? initialColor : '');

  return (
    <fieldset>
      <legend className="mb-2 text-xs font-bold uppercase tracking-widest">
        Event color <span className="text-brand-blue">/ {selected || 'Default'}</span>
      </legend>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setSelected('')}
          aria-pressed={!selected}
          className="h-9 border-2 border-brand-black px-2 text-xs font-bold aria-pressed:bg-brand-black aria-pressed:text-white"
        >
          Default
        </button>
        <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
          {Object.entries(eventColors).map(([name, { accent }]) => (
            <button
              key={name}
              type="button"
              title={name}
              aria-label={name}
              aria-pressed={selected === name}
              onClick={() => setSelected(name)}
              style={{ backgroundColor: accent }}
              className="size-7 sm:size-8 rounded-full border-2 border-black/20 hover:border-black focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:ring-2 aria-pressed:ring-black aria-pressed:ring-offset-2"
            >
              {selected === name && <span className="font-black text-white drop-shadow-md">✓</span>}
            </button>
          ))}
        </div>
      </div>
      <input type="hidden" name="color" value={selected} />
    </fieldset>
  );
}
