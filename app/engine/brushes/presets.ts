export interface BuiltInBrush {
  id: string;
  name: string;
  radius: number;
  opacity: number;
  smoothing: number;
  brushTexture?: "round" | "chalk" | "spray" | "stamp";
}

export const BUILTIN_BRUSHES: BuiltInBrush[] = [
  { id: "round", name: "Round", radius: 10, opacity: 1, smoothing: 0.3, brushTexture: "round" },
  { id: "marker", name: "Marker", radius: 14, opacity: 0.9, smoothing: 0.2, brushTexture: "round" },
  { id: "chalk", name: "Chalk", radius: 8, opacity: 0.4, smoothing: 0.6, brushTexture: "chalk" },
  { id: "flat", name: "Flat", radius: 12, opacity: 1, smoothing: 0.1, brushTexture: "round" },
  { id: "spray", name: "Spray", radius: 20, opacity: 0.25, smoothing: 0.7, brushTexture: "spray" },
  { id: "ink", name: "Ink", radius: 3, opacity: 1, smoothing: 0.9, brushTexture: "round" },
];
