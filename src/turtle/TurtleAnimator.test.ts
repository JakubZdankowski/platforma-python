import { describe, expect, it } from 'vitest';
import { stepsPerSecond, TurtleAnimator } from './TurtleAnimator';

describe('TurtleAnimator', () => {
  it('uses each turtle’s own speed and previews only the moving cursor', () => {
    const animator = new TurtleAnimator();
    animator.push([
      { type: 'create', turtleId: 1, shape: 'turtle', visible: true },
      { type: 'create', turtleId: 2, shape: 'square', visible: true },
      { type: 'speed', turtleId: 1, speed: 0 },
      { type: 'speed', turtleId: 2, speed: 1 },
      { type: 'forward', turtleId: 1, distance: 100 },
      { type: 'forward', turtleId: 2, distance: 100 },
      { type: 'bgcolor', color: 'lightblue' },
    ]);
    animator.advance(500);
    expect(animator.snapshot().turtles).toMatchObject([
      { id: 1, state: { x: 100 } }, { id: 2, state: { x: 20 } },
    ]);
    expect(animator.snapshot().pending).toMatchObject({ kind: 'line', x2: 20 });
    expect(animator.snapshot().state.x).toBe(0);
    expect(animator.snapshot().background).toBe('white');
    animator.finishAll();
    expect(animator.snapshot().background).toBe('lightblue');
    expect(animator.snapshot().turtles[1]!.state.x).toBe(100);
    animator.reset();
    animator.push([
      { type: 'create', turtleId: 1, shape: 'classic', visible: true },
      { type: 'forward', turtleId: 1, distance: 100 },
    ]);
    animator.advance(100);
    expect(animator.snapshot().turtles[0]!.state.x).toBeCloseTo(20.25);
    expect(animator.snapshot().background).toBe('white');
  });

  it('spends remaining frame time at the new speed rather than reusing the old distance budget', () => {
    const animator = new TurtleAnimator(); animator.setSpeed(1);
    animator.push([{type:'forward',distance:20},{type:'speed',speed:2},{type:'forward',distance:60}]);
    animator.advance(1000);
    expect(animator.completed).toBe(2);
    expect(animator.snapshot().state.x).toBeCloseTo(50);
    expect(animator.currentSpeed).toBe(2);
  });

  it('returns from instant speed to timed motion even within the same frame', () => {
    const animator = new TurtleAnimator();
    animator.push([{type:'speed',speed:0},{type:'forward',distance:100},{type:'speed',speed:1},{type:'forward',distance:40}]);
    animator.advance(0);
    expect(animator.completed).toBe(3);
    expect(animator.snapshot().state.x).toBe(100);
    animator.advance(500);
    expect(animator.snapshot().state.x).toBe(120);
    animator.setSpeed(0); animator.advance(0);
    expect(animator.snapshot().state.x).toBe(140);
    expect(animator.idle).toBe(true);
  });
  it('speeds up with every speed level', () => {
    expect(stepsPerSecond(1)).toBe(40);
    expect(stepsPerSecond(2)).toBe(60);
    expect(stepsPerSecond(10)).toBeGreaterThan(stepsPerSecond(9));
  });

  it('draws a line gradually and completes commands in order', () => {
    const animator = new TurtleAnimator();
    animator.push([{ type: 'color', color: 'red' }, { type: 'forward', distance: 40 }, { type: 'left', angle: 90 }]);
    animator.advance(500, 1); // 20 steps at speed 1
    expect(animator.completed).toBe(1);
    expect(animator.snapshot().pending).toMatchObject({ x2: 20, color: 'red' });
    expect(animator.snapshot().segments).toHaveLength(0);
    animator.advance(500, 1);
    expect(animator.completed).toBe(2);
    expect(animator.snapshot().segments).toHaveLength(1);
    animator.advance(375, 1); // 15 of 30 steps of turning
    expect(animator.snapshot().state.heading).toBeCloseTo(45);
    animator.advance(1000, 1);
    expect(animator.idle).toBe(true);
    expect(animator.snapshot().state.heading).toBe(90);
  });

  it('animates the turn of a zero-radius circle without a phantom line or arc', () => {
    const animator = new TurtleAnimator();
    animator.push([{ type: 'circle', radius: 0, extent: 90 }]);
    animator.advance(375, 1);
    expect(animator.snapshot().state.heading).toBe(45);
    expect(animator.snapshot().pending).toBeUndefined();
    animator.advance(375, 1);
    expect(animator.snapshot().state.heading).toBe(90);
    expect(animator.snapshot().segments).toHaveLength(0);
    expect(animator.idle).toBe(true);
  });

  it('keeps its progress when the speed changes and can finish at once', () => {
    const animator = new TurtleAnimator();
    animator.push([{ type: 'forward', distance: 100 }, { type: 'forward', distance: 100 }]);
    animator.advance(1000, 1);
    expect(animator.snapshot().state.x).toBeCloseTo(40);
    animator.advance(1000, 2);
    expect(animator.snapshot().state.x).toBeCloseTo(100);
    animator.finishAll();
    expect(animator.idle).toBe(true);
    expect(animator.snapshot().state.x).toBe(200);
    animator.reset();
    expect(animator.snapshot().segments).toEqual([]);
    expect(animator.completed).toBe(0);
  });
});
