import type { TurtleCommand, TurtleDrawing, TurtleSegment, TurtleState, TurtleStroke } from './turtleTypes';

export const INITIAL_TURTLE_STATE: Readonly<TurtleState> = {
  x: 0, y: 0, heading: 0, penDown: true, penColor: 'black', penWidth: 1, visible: true,
  fillColor: 'black', shape: 'classic', stretchWidth: 1, stretchLength: 1, shapeOutline: 1,
  filling: false,
};

/** Turning by this many degrees takes as long as walking one step. */
const DEGREES_PER_STEP = 3;

function normalizeAngle(degrees: number): number {
  const angle = degrees % 360;
  return angle < 0 ? angle + 360 : angle + 0; // `+ 0` turns -0 into 0
}

/** Shortest signed turn from one heading to another, in (-180, 180]. */
function turnBetween(from: number, to: number): number {
  const turn = normalizeAngle(to - from);
  return turn > 180 ? turn - 360 : turn;
}

/** Exact values for multiples of 90° keep squares free of floating-point drift. */
function direction(degrees: number): [number, number] {
  const angle = normalizeAngle(degrees);
  if (angle === 0) return [1, 0];
  if (angle === 90) return [0, 1];
  if (angle === 180) return [-1, 0];
  if (angle === 270) return [0, -1];
  const radians = (angle * Math.PI) / 180;
  return [Math.cos(radians), Math.sin(radians)];
}

type Fill = Extract<TurtleSegment, { kind: 'fill' }>;
interface TurtleContext {
  state: TurtleState;
  active: boolean;
  fill: Fill | null;
  fillPath: TurtleStroke[];
}
const newTurtle = (): TurtleContext => ({ state: { ...INITIAL_TURTLE_STATE }, active: false, fill: null, fillPath: [] });

/** Deterministic Turtle state machine. It knows nothing about Python, time or the canvas. */
export class TurtleEngine {
  private turtles = new Map<number, TurtleContext>([[0, newTurtle()]]);
  private currentId = 0;
  private background = 'white';
  private owners = new WeakMap<TurtleSegment, number>();
  private get current(): TurtleContext { return this.turtles.get(this.currentId)!; }
  private get state(): TurtleState { return this.current.state; }
  private set state(state: TurtleState) { this.current.state = state; }
  private segments: TurtleSegment[] = [];
  private revision = 0;
  private truncated = false;

  reset(): void {
    this.turtles = new Map([[0, newTurtle()]]);
    this.currentId = 0;
    this.background = 'white';
    this.owners = new WeakMap();
    this.segments = [];
    this.truncated = false;
    this.revision++;
  }

  markTruncated(): void {
    if (this.truncated) return;
    this.truncated = true;
    this.revision++;
  }

  applyAll(commands: readonly TurtleCommand[]): void {
    for (const command of commands) this.apply(command);
  }

  private select(command: TurtleCommand, activate = false): boolean {
    this.currentId = command.turtleId ?? 0;
    const turtle = this.turtles.get(this.currentId);
    if (!turtle) return false;
    if (activate) turtle.active = true;
    return true;
  }

  private append(segment: TurtleSegment): void {
    this.owners.set(segment, this.currentId);
    this.segments.push(segment);
  }

  apply(command: TurtleCommand): void {
    if (command.type === 'bgcolor') { this.background = command.color; this.revision++; return; }
    if (command.type === 'create') {
      const id = command.turtleId;
      if (id === undefined || id === 0 || this.turtles.has(id)) return;
      const turtle = newTurtle();
      turtle.active = true;
      turtle.state.shape = command.shape;
      turtle.state.visible = command.visible;
      this.turtles.set(id, turtle);
      this.revision++;
      return;
    }
    if (!this.select(command, true)) return;
    const turtle = this.current;
    if (command.type === 'clear') {
      this.segments = this.segments.filter(segment => this.owners.get(segment) !== this.currentId);
      turtle.fill = null; turtle.fillPath = []; this.state.filling = false;
    }
    if (command.type === 'begin_fill') {
      if (!turtle.fill) { turtle.fill = { kind: 'fill', path: [], color: '' }; this.append(turtle.fill); }
      turtle.fillPath = [];
      this.state.filling = true;
    }
    if (command.type === 'end_fill' && turtle.fill) {
      turtle.fill.path = turtle.fillPath;
      turtle.fill.color = this.state.fillColor;
      turtle.fillPath = []; turtle.fill = null; this.state.filling = false;
    }
    const segment = this.step(command);
    if (segment) {
      if (segment.kind === 'line' || segment.kind === 'arc') {
        if (this.state.filling) turtle.fillPath.push(segment);
        if (this.state.penDown) this.append(segment);
      } else this.append(segment);
    }
    this.revision++;
  }

  snapshot(): TurtleDrawing {
    return {
      state: { ...this.turtles.get(0)!.state },
      turtles: [...this.turtles].filter(([, turtle]) => turtle.active).map(([id, turtle]) => ({ id, state: { ...turtle.state } })),
      background: this.background, segments: this.segments, revision: this.revision, truncated: this.truncated,
    };
  }

  /** How long a command takes to animate, in steps. Pen and visibility changes are instant. */
  cost(command: TurtleCommand): number {
    if (!this.select(command)) return 0;
    const { state } = this;
    switch (command.type) {
      case 'forward':
      case 'backward': return Math.abs(command.distance);
      case 'left':
      case 'right': return Math.abs(command.angle) / DEGREES_PER_STEP;
      case 'setheading': return Math.abs(turnBetween(state.heading, command.angle)) / DEGREES_PER_STEP;
      case 'goto': return Math.hypot(command.x - state.x, command.y - state.y);
      case 'home': return Math.hypot(state.x, state.y);
      case 'circle': return command.radius === 0 ? Math.abs(command.extent) / DEGREES_PER_STEP
        : (Math.abs(command.radius * command.extent) * Math.PI) / 180;
      default: return 0;
    }
  }

  /** The drawing as it looks `fraction` of the way through `command`, without changing the engine. */
  preview(command: TurtleCommand, fraction: number): TurtleDrawing {
    if (!this.select(command, true)) return this.snapshot();
    const partial = this.partial(command, fraction);
    if (!partial) return this.snapshot();
    const saved = this.state;
    this.state = { ...saved };
    const pending = this.step(partial) as TurtleStroke | undefined;
    const preview: TurtleDrawing = { ...this.snapshot(), pending: saved.penDown ? pending : undefined };
    this.state = saved;
    return preview;
  }

  private partial(command: TurtleCommand, fraction: number): TurtleCommand | null {
    const { state } = this;
    switch (command.type) {
      case 'forward':
      case 'backward': return { type: command.type, distance: command.distance * fraction };
      case 'left':
      case 'right': return { type: command.type, angle: command.angle * fraction };
      case 'setheading': return { type: 'left', angle: turnBetween(state.heading, command.angle) * fraction };
      case 'goto': return { type: 'goto', x: state.x + (command.x - state.x) * fraction, y: state.y + (command.y - state.y) * fraction };
      case 'home': return { type: 'goto', x: state.x * (1 - fraction), y: state.y * (1 - fraction) };
      case 'circle': return { type: 'circle', radius: command.radius, extent: command.extent * fraction };
      default: return null;
    }
  }

  /** Updates the state and returns the segment drawn by this command, if any. */
  private step(command: TurtleCommand): TurtleSegment | undefined {
    const state = this.state;
    switch (command.type) {
      case 'forward': return this.move(command.distance);
      case 'backward': return this.move(-command.distance);
      case 'left': state.heading = normalizeAngle(state.heading + command.angle); return undefined;
      case 'right': state.heading = normalizeAngle(state.heading - command.angle); return undefined;
      case 'setheading': state.heading = normalizeAngle(command.angle); return undefined;
      case 'goto': return this.moveTo(command.x, command.y);
      case 'home': {
        const segment = this.moveTo(0, 0);
        state.heading = 0;
        return segment;
      }
      case 'circle': return this.circle(command.radius, command.extent);
      case 'color': state.penColor = command.color; state.fillColor = command.fillColor ?? command.color; return undefined;
      case 'pencolor': state.penColor = command.color; return undefined;
      case 'fillcolor': state.fillColor = command.color; return undefined;
      case 'shape': state.shape = command.shape; return undefined;
      case 'shapesize':
        state.stretchWidth = command.stretchWidth;
        state.stretchLength = command.stretchLength;
        state.shapeOutline = command.outline;
        return undefined;
      case 'pensize': state.penWidth = command.width; return undefined;
      case 'penup': state.penDown = false; return undefined;
      case 'pendown': state.penDown = true; return undefined;
      case 'hideturtle': state.visible = false; return undefined;
      case 'showturtle': state.visible = true; return undefined;
      case 'clear': return undefined;
      case 'speed': case 'create': case 'bgcolor': return undefined;
      case 'begin_fill': case 'end_fill': return undefined;
      case 'dot': return { kind: 'dot', x: state.x, y: state.y, size: command.size, color: command.color };
      case 'write': return { ...command, kind: 'text', x: state.x, y: state.y, color: state.penColor };
    }
  }

  private move(distance: number): TurtleSegment | undefined {
    const [dx, dy] = direction(this.state.heading);
    return this.moveTo(this.state.x + dx * distance, this.state.y + dy * distance);
  }

  private moveTo(x: number, y: number): TurtleSegment | undefined {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
    const { state } = this;
    const segment: TurtleSegment | undefined = (x !== state.x || y !== state.y)
      ? { kind: 'line', x1: state.x, y1: state.y, x2: x, y2: y, color: state.penColor, width: state.penWidth }
      : undefined;
    state.x = x;
    state.y = y;
    return segment;
  }

  /** Like standard Turtle: the centre is `radius` units to the left; negative radius goes clockwise. */
  private circle(radius: number, extent: number): TurtleSegment | undefined {
    const { state } = this;
    const sweep = radius < 0 ? -extent : extent;
    const [nx, ny] = direction(state.heading + 90);
    const cx = state.x + nx * radius;
    const cy = state.y + ny * radius;
    const startAngle = normalizeAngle(state.heading + (radius > 0 ? -90 : 90));
    const [ex, ey] = direction(startAngle + sweep);
    const x = cx + ex * Math.abs(radius);
    const y = cy + ey * Math.abs(radius);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
    const segment: TurtleSegment | undefined = radius !== 0 && sweep !== 0
      ? { kind: 'arc', cx, cy, radius: Math.abs(radius), startAngle, sweep, color: state.penColor, width: state.penWidth }
      : undefined;
    // A full circle returns exactly to its starting point.
    if (Math.abs(sweep) % 360 !== 0) {
      state.x = x;
      state.y = y;
    }
    state.heading = normalizeAngle(state.heading + sweep);
    return segment;
  }
}
