export type InferenceResult = {
  cx: number;
  cy: number;
  width: number;
  height: number;
  bbox: { x: number; y: number; w: number; h: number };
};

export type Control = {
  pan: number;
  tilt: number;
};
