import { TurtleEngine } from './TurtleEngine';
import type { TurtleCommand, TurtleDrawing } from './turtleTypes';
import { TURTLE_SPEED_DEFAULT } from './turtleTypes';

/** Speed 1 walks 40 steps per second; every level is 1.5× faster (speed 10 ≈ 1540 steps/s). */
export function stepsPerSecond(speed: number): number {
  return 40 * 1.5 ** (speed - 1);
}

/** Plays queued commands over time. Time is passed in, so the animation is deterministic. */
export class TurtleAnimator {
  private readonly engine = new TurtleEngine();
  private queue: TurtleCommand[] = [];
  private applied = 0;
  /** Progress through the current command, 0–1. */
  private fraction = 0;
  private speeds = new Map<number, number>();
  private get speed(): number { return this.speeds.get(0) ?? TURTLE_SPEED_DEFAULT; }
  private set speed(speed: number) { this.speeds.set(0, speed); }
  get currentSpeed(): number { return this.speed; }
  setSpeed(speed: number): void {
    if (!Number.isInteger(speed) || speed < 0 || speed > 10) throw new RangeError('Turtle speed must be 0..10');
    this.speed = speed;
  }

  /** Number of commands fully drawn. */
  get completed(): number { return this.applied; }
  get idle(): boolean { return this.applied >= this.queue.length; }

  reset(): void {
    this.speeds.clear();
    this.engine.reset();
    this.queue = [];
    this.applied = 0;
    this.fraction = 0;
  }

  push(commands: readonly TurtleCommand[]): void {
    for (const command of commands) this.queue.push(command);
  }

  markTruncated(): void {
    this.engine.markTruncated();
  }

  finishAll(): void {
    while (this.applied < this.queue.length) this.applyNext();
    this.fraction = 0;
  }

  private applyNext(): void {
    const command = this.queue[this.applied++]!;
    if (command.type === 'speed') this.speeds.set(command.turtleId ?? 0, command.speed);
    this.engine.apply(command);
    this.fraction = 0;
  }

  advance(milliseconds: number, speed?: number): void {
    if (speed !== undefined) this.setSpeed(speed);
    let seconds = Math.max(0, milliseconds) / 1000;
    while (this.applied < this.queue.length) {
      const command = this.queue[this.applied]!;
      const cost = this.engine.cost(command);
      const commandSpeed = this.speeds.get(command.turtleId ?? 0) ?? TURTLE_SPEED_DEFAULT;
      const rate = stepsPerSecond(commandSpeed);
      const remaining = commandSpeed === 0 ? 0 : (1 - this.fraction) * cost / rate;
      if (seconds < remaining) {
        this.fraction += seconds * rate / cost;
        return;
      }
      seconds -= remaining;
      this.applyNext();
    }
  }

  snapshot(): TurtleDrawing {
    const current = this.queue[this.applied];
    return current && this.fraction > 0 ? this.engine.preview(current, this.fraction) : this.engine.snapshot();
  }
}
