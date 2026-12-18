export interface BuiltInBrush {
  id: string;
  name: string;
  radius: number;
  opacity: number;
  smoothing: number;
}

export const BUILTIN_BRUSHES: BuiltInBrush[] = [
  { id: "round", name: "Round", radius: 10, opacity: 1, smoothing: 0.3 },
  { id: "marker", name: "Marker", radius: 14, opacity: 0.9, smoothing: 0.2 },
  { id: "chalk", name: "Chalk", radius: 8, opacity: 0.4, smoothing: 0.6 },
  { id: "flat", name: "Flat", radius: 12, opacity: 1, smoothing: 0.1 },
  { id: "spray", name: "Spray", radius: 20, opacity: 0.25, smoothing: 0.7 },
  { id: "ink", name: "Ink", radius: 3, opacity: 1, smoothing: 0.9 },
];
