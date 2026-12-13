import type { TurtleCommand } from '../turtle/turtleTypes';
import { TURTLE_SHAPES, type TurtleShape } from '../turtle/turtleShapes';

export { default as turtleSource } from './turtle.py?raw';

type Fields = Record<string, unknown>;

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const hasNumbers = (fields: Fields, ...names: string[]) => names.every((name) => isNumber(fields[name]));
const isColor = (value: unknown): value is string => typeof value === 'string'
  && /^(?:|[a-z]{3,20}|#[0-9a-f]{3}|#[0-9a-f]{6})$/.test(value);

/** Rebuilds commands field by field: anything the Python program emits is untrusted. */
function toCommand(fields: Fields): TurtleCommand | null {
  switch (fields.type) {
    case 'create':
      return typeof fields.shape === 'string' && Object.hasOwn(TURTLE_SHAPES, fields.shape) && typeof fields.visible === 'boolean'
        ? { type: 'create', shape: fields.shape as TurtleShape, visible: fields.visible } : null;
    case 'bgcolor':
      return isColor(fields.color) && fields.color !== '' ? { type: 'bgcolor', color: fields.color } : null;
    case 'speed':
      return isNumber(fields.speed) && Number.isInteger(fields.speed) && fields.speed >= 0 && fields.speed <= 10
        ? { type: 'speed', speed: fields.speed } : null;
    case 'forward':
    case 'backward':
      return hasNumbers(fields, 'distance') ? { type: fields.type, distance: fields.distance as number } : null;
    case 'left':
    case 'right':
    case 'setheading':
      return hasNumbers(fields, 'angle') ? { type: fields.type, angle: fields.angle as number } : null;
    case 'goto':
      return hasNumbers(fields, 'x', 'y') ? { type: 'goto', x: fields.x as number, y: fields.y as number } : null;
    case 'circle':
      return hasNumbers(fields, 'radius', 'extent') ? { type: 'circle', radius: fields.radius as number, extent: fields.extent as number } : null;
    case 'pensize':
      return hasNumbers(fields, 'width') && (fields.width as number) >= 0 ? { type: 'pensize', width: fields.width as number } : null;
    case 'color':
      if (!isColor(fields.color)) return null;
      if (fields.fillColor === undefined) return { type: 'color', color: fields.color };
      return isColor(fields.fillColor) ? { type: 'color', color: fields.color, fillColor: fields.fillColor } : null;
    case 'pencolor':
    case 'fillcolor':
      return isColor(fields.color) ? { type: fields.type, color: fields.color } : null;
    case 'shape':
      return typeof fields.shape === 'string' && Object.hasOwn(TURTLE_SHAPES, fields.shape)
        ? { type: 'shape', shape: fields.shape as TurtleShape } : null;
    case 'shapesize':
      return hasNumbers(fields, 'stretchWidth', 'stretchLength', 'outline') && (fields.stretchWidth as number) > 0
        && (fields.stretchLength as number) > 0 && (fields.outline as number) >= 0
        ? { type: 'shapesize', stretchWidth: fields.stretchWidth as number, stretchLength: fields.stretchLength as number, outline: fields.outline as number } : null;
    case 'penup':
    case 'begin_fill':
    case 'end_fill':
    case 'pendown':
    case 'home':
    case 'clear':
    case 'hideturtle':
    case 'showturtle':
      return { type: fields.type };
    case 'dot':
      return isNumber(fields.size) && fields.size >= 0 && isColor(fields.color) ? { type: 'dot', size: fields.size, color: fields.color } : null;
    case 'write':
      return typeof fields.text === 'string' && fields.text.length <= 65536 && typeof fields.family === 'string' && fields.family.length <= 200
        && isNumber(fields.size) && fields.size > 0 && typeof fields.bold === 'boolean' && typeof fields.italic === 'boolean'
        && (fields.align === 'left' || fields.align === 'center' || fields.align === 'right')
        ? { type: 'write', text: fields.text, family: fields.family, size: fields.size, bold: fields.bold, italic: fields.italic, align: fields.align } : null;
    default:
      return null;
  }
}

/** Parses one message sent by turtle.py: a command, the truncation notice, or null when invalid. */
export function parseTurtleMessage(json: string): TurtleCommand | 'truncated' | null {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const fields = data as Fields;
  if (fields.type === 'truncated') return 'truncated';
  const command = toCommand(fields);
  if (!command) return null;
  const id = fields.turtleId;
  if (id !== undefined && (!Number.isSafeInteger(id) || (id as number) < 0 || (id as number) > 50_000)) return null;
  if (command.type === 'create' && (id === undefined || id === 0)) return null;
  if (command.type === 'bgcolor' && id !== undefined) return null;
  return id === undefined ? command : { ...command, turtleId: id as number };
}

/** Groups commands into messages: every 500 commands or ~40 ms, like console output. */
export class TurtleBatcher {
  private pending: TurtleCommand[] = [];
  private truncated = false;
  private truncationSent = false;
  private lastFlush: number;

  constructor(
    private readonly emit: (commands: TurtleCommand[], truncated: boolean) => void,
    private readonly now = () => performance.now(),
  ) {
    this.lastFlush = now();
  }

  add(command: TurtleCommand): void {
    this.pending.push(command);
    if (this.pending.length >= 500 || this.now() - this.lastFlush >= 40) this.flush();
  }

  markTruncated(): void {
    this.truncated = true;
    this.flush();
  }

  flush(): void {
    this.lastFlush = this.now();
    const sendTruncation = this.truncated && !this.truncationSent;
    if (this.pending.length === 0 && !sendTruncation) return;
    this.truncationSent ||= sendTruncation;
    const commands = this.pending;
    this.pending = [];
    this.emit(commands, this.truncated);
  }
}
