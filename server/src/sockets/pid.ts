export type PIDOptions = {
  kp: number;
  ki?: number;
  kd?: number;
  clamp?: [min: number, max: number]; // output clamp
  integralClamp?: [min: number, max: number]; // anti-windup
  deadband?: number; // ignore tiny errors
  derivativeAlpha?: number; // 0..1 low-pass on D term (e.g. 0.2)
  angleRange?: [number, number]; // absolute output range, default [0,180]
  startAngle?: number; // initial absolute angle, default mid of angleRange
  maxStep?: number; // optional slew limit per step (deg), default Infinity
  invertError?: boolean; // flips error sign if needed
};

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class PID {
  private kp: number;
  private ki: number;
  private kd: number;
  private outMin: number;
  private outMax: number;
  private iMin: number;
  private iMax: number;
  private deadband: number;
  private alpha?: number;

  private integral = 0;
  private prevError = 0;
  private dFiltered = 0;

  private angleMin: number;
  private angleMax: number;
  private angle: number;
  private maxStep: number;
  private invertError: boolean;

  constructor(opts: PIDOptions) {
    this.kp = opts.kp;
    this.ki = opts.ki ?? 0;
    this.kd = opts.kd ?? 0;
    this.outMin = opts.clamp?.[0] ?? -Infinity;
    this.outMax = opts.clamp?.[1] ?? +Infinity;
    this.iMin = opts.integralClamp?.[0] ?? -Infinity;
    this.iMax = opts.integralClamp?.[1] ?? +Infinity;
    this.deadband = opts.deadband ?? 0;
    this.alpha = opts.derivativeAlpha;

    const [amin, amax] = opts.angleRange ?? [0, 180];
    this.angleMin = amin;
    this.angleMax = amax;
    this.angle = clamp(
      opts.startAngle ?? Math.round((amin + amax) / 2),
      this.angleMin,
      this.angleMax,
    );
    this.maxStep = opts.maxStep ?? Number.POSITIVE_INFINITY;
    this.invertError = !!opts.invertError;
  }

  step(error: number): number {
    // flip sign if needed to match your geometry
    if (this.invertError) error = -error;

    // deadband
    if (Math.abs(error) < this.deadband) error = 0;

    // integral (anti-windup)
    this.integral = clamp(this.integral + error, this.iMin, this.iMax);

    // derivative (optionally low-pass filtered)
    const dRaw = error - this.prevError;
    const d =
      this.alpha != null
        ? (this.dFiltered =
            this.alpha * dRaw + (1 - this.alpha) * this.dFiltered)
        : dRaw;

    this.prevError = error;

    // delta output (degrees per tick), clamped
    const delta = clamp(
      this.kp * error + this.ki * this.integral + this.kd * d,
      this.outMin,
      this.outMax,
    );

    // target absolute angle
    const target = clamp(this.angle + delta, this.angleMin, this.angleMax);

    // optional slew limit to avoid current spikes
    const diff = target - this.angle;
    const step =
      Math.abs(diff) > this.maxStep ? Math.sign(diff) * this.maxStep : diff;

    this.angle = clamp(this.angle + step, this.angleMin, this.angleMax);

    // integers are best for servo.write()
    return Math.round(this.angle);
  }

  /** Directly set the absolute angle (e.g., on reset/homing). */
  setAngle(angle: number): void {
    this.angle = clamp(Math.round(angle), this.angleMin, this.angleMax);
  }

  /** Current absolute angle without stepping. */
  getAngle(): number {
    return Math.round(this.angle);
  }

  reset(angle: number = Math.round((this.angleMin + this.angleMax) / 2)): void {
    this.integral = 0;
    this.prevError = 0;
    this.dFiltered = 0;
    this.setAngle(angle);
  }

  setGains(kp: number, ki = this.ki, kd = this.kd): void {
    this.kp = kp;
    this.ki = ki;
    this.kd = kd;
  }

  setAngleRange(min: number, max: number): void {
    this.angleMin = min;
    this.angleMax = max;
    this.setAngle(this.angle); // re-clamp
  }

  setSlewLimit(maxStep: number): void {
    this.maxStep = maxStep;
  }
}
