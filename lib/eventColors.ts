export const eventColors = {
  Rose:    { accent: '#dc285c', tint: '#ffe1ea' },
  Coral:   { accent: '#e44c35', tint: '#ffdfd7' },
  Orange:  { accent: '#ea7712', tint: '#ffe9cb' },
  Gold:    { accent: '#daa200', tint: '#fff2b4' },
  Lime:    { accent: '#80ac18', tint: '#e9f7c5' },
  Green:   { accent: '#149444', tint: '#d6f6df' },
  Teal:    { accent: '#00877c', tint: '#cbf5ed' },
  Sky:     { accent: '#008ac4', tint: '#d5f2ff' },
  Blue:    { accent: '#285de1', tint: '#dae7ff' },
  Violet:  { accent: '#7c44da', tint: '#eae0ff' },
  Orchid:  { accent: '#b93dbd', tint: '#f8defb' },
  Slate:   { accent: '#526178', tint: '#e2e8f0' },
};

export type EventColor = keyof typeof eventColors;

export function isEventColor(value: unknown): value is EventColor {
  return typeof value === 'string' && Object.hasOwn(eventColors, value);
}

export function eventStyle(color?: string | null) {
  if (!isEventColor(color)) return undefined;
  const { tint, accent } = eventColors[color];
  return { backgroundColor: tint, boxShadow: `inset 5px 0 0 ${accent}` };
}
