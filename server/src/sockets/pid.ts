export type PIDOptions = {
  kp: number;
  ki?: number;
  kd?: number;
  clamp?: [min: number, max: number]; // output clamp
  integralClamp?: [min: number, max: number]; // anti-windup
  deadband?: number; // ignore tiny errors
  derivativeAlpha?: number; // 0..1 low-pass on D term (e.g. 0.2)
};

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
  }

  /** Update with current error; returns control output. */
  step(error: number): number {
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

    const out = this.kp * error + this.ki * this.integral + this.kd * d;
    return clamp(out, this.outMin, this.outMax);
  }

  reset(): void {
    this.integral = 0;
    this.prevError = 0;
    this.dFiltered = 0;
  }

  setGains(kp: number, ki = this.ki, kd = this.kd): void {
    this.kp = kp;
    this.ki = ki;
    this.kd = kd;
  }
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
