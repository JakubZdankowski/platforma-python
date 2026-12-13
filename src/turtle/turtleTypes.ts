import type { TurtleShape } from './turtleShapes';

/** Logical drawing area used by the course materials: x and y range from -200 to 200. */
export const TURTLE_LOGICAL_SIZE = 400;
export const MAX_TURTLE_COMMANDS = 50_000;

export const TURTLE_SPEED_DEFAULT = 5;

export type TurtleCommand = (
  | { type: 'create'; shape: TurtleShape; visible: boolean }
  | { type: 'bgcolor'; color: string }
  | { type: 'speed'; speed: number }
  | { type: 'forward'; distance: number }
  | { type: 'backward'; distance: number }
  | { type: 'left'; angle: number }
  | { type: 'right'; angle: number }
  | { type: 'goto'; x: number; y: number }
  | { type: 'setheading'; angle: number }
  | { type: 'circle'; radius: number; extent: number }
  | { type: 'color'; color: string; fillColor?: string }
  | { type: 'pencolor'; color: string }
  | { type: 'fillcolor'; color: string }
  | { type: 'shape'; shape: TurtleShape }
  | { type: 'shapesize'; stretchWidth: number; stretchLength: number; outline: number }
  | { type: 'pensize'; width: number }
  | { type: 'penup' }
  | { type: 'pendown' }
  | { type: 'home' }
  | { type: 'clear' }
  | { type: 'hideturtle' }
  | { type: 'showturtle' }
  | { type: 'begin_fill' | 'end_fill' }
  | { type: 'dot'; size: number; color: string }
  | { type: 'write'; text: string; align: 'left' | 'center' | 'right'; family: string; size: number; bold: boolean; italic: boolean }
) & { /** Omitted for the traditional module-level turtle. */ turtleId?: number };

export interface TurtleState {
  x: number;
  y: number;
  /** Degrees, standard mode: 0 = east, counterclockwise positive. */
  heading: number;
  penDown: boolean;
  penColor: string;
  fillColor: string;
  shape: TurtleShape;
  stretchWidth: number;
  stretchLength: number;
  shapeOutline: number;
  penWidth: number;
  visible: boolean;
  filling: boolean;
}

interface SegmentStyle {
  color: string;
  width: number;
}

export type TurtleStroke =
  | ({ kind: 'line'; x1: number; y1: number; x2: number; y2: number } & SegmentStyle)
  /** Angles in degrees, counterclockwise; a negative sweep is clockwise. */
  | ({ kind: 'arc'; cx: number; cy: number; radius: number; startAngle: number; sweep: number } & SegmentStyle);

export type TurtleSegment = TurtleStroke
  | { kind: 'fill'; path: readonly TurtleStroke[]; color: string }
  | { kind: 'dot'; x: number; y: number; size: number; color: string }
  | { kind: 'text'; x: number; y: number; text: string; color: string; align: 'left' | 'center' | 'right'; family: string; size: number; bold: boolean; italic: boolean };

export interface TurtleDrawing {
  background: string;
  turtles: readonly { id: number; state: TurtleState }[];
  /** State of the implicit turtle used by module-level functions. */
  state: TurtleState;
  /** Shared, append-only between snapshots; `revision` changes whenever it changes. */
  segments: readonly TurtleSegment[];
  revision: number;
  truncated: boolean;
  /** Part of the line or arc the turtle is drawing right now during an animation. */
  pending?: TurtleStroke;
}
