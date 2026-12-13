import { TURTLE_LOGICAL_SIZE, type TurtleDrawing, type TurtleSegment, type TurtleState } from './turtleTypes';
import { TURTLE_SHAPES } from './turtleShapes';

const BACKGROUND = '#ffffff';
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

function addToPath(context: CanvasRenderingContext2D, segment: TurtleSegment): void {
  if (segment.kind === 'line') {
    context.moveTo(segment.x1, segment.y1);
    context.lineTo(segment.x2, segment.y2);
    return;
  }
  const start = toRadians(segment.startAngle);
  context.moveTo(segment.cx + segment.radius * Math.cos(start), segment.cy + segment.radius * Math.sin(start));
  // The y axis is flipped, so increasing canvas angles are counterclockwise on screen.
  context.arc(segment.cx, segment.cy, segment.radius, start, start + toRadians(segment.sweep), segment.sweep < 0);
}

function drawCursor(context: CanvasRenderingContext2D, state: TurtleState): void {
  context.save();
  context.translate(state.x, state.y);
  context.rotate(toRadians(state.heading));
  context.beginPath();
  TURTLE_SHAPES[state.shape].forEach(([perpendicular, forward], index) => {
    const x = forward * state.stretchLength;
    const y = -perpendicular * state.stretchWidth;
    if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
  });
  context.closePath();
  if (state.fillColor) { context.fillStyle = state.fillColor; context.fill(); }
  if (state.penColor && state.shapeOutline > 0) {
    context.lineWidth = state.shapeOutline;
    context.strokeStyle = state.penColor;
    context.stroke();
  }
  context.restore();
}

/** Draws in logical Turtle coordinates: (0, 0) in the centre, y pointing up. */
export function renderTurtle(context: CanvasRenderingContext2D, drawing: TurtleDrawing, pixelSize: number): void {
  const scale = pixelSize / TURTLE_LOGICAL_SIZE;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = BACKGROUND;
  context.fillRect(0, 0, pixelSize, pixelSize);
  context.setTransform(scale, 0, 0, -scale, pixelSize / 2, pixelSize / 2);
  context.lineCap = 'round';
  context.lineJoin = 'round';

  // Consecutive segments with the same style share one stroke, which keeps large drawings fast.
  let style = '';
  const draw = (segment: TurtleSegment) => {
    if (!segment.color) return;
    const segmentStyle = `${segment.color} ${segment.width}`;
    if (segmentStyle !== style) {
      context.stroke();
      context.beginPath();
      context.strokeStyle = segment.color;
      context.lineWidth = Math.max(segment.width, 1 / scale);
      style = segmentStyle;
    }
    addToPath(context, segment);
  };
  context.beginPath();
  for (const segment of drawing.segments) draw(segment);
  if (drawing.pending) draw(drawing.pending);
  context.stroke();

  if (drawing.state.visible) drawCursor(context, drawing.state);
}
