import { describe, expect, it, vi } from 'vitest';
import { parseTurtleMessage, TurtleBatcher } from './turtleBridge';
import type { TurtleCommand } from '../turtle/turtleTypes';

describe('parseTurtleMessage', () => {
  it('accepts every supported command', () => {
    const commands = [
      { type: 'forward', distance: 100 }, { type: 'backward', distance: 5 },
      { type: 'left', angle: 90 }, { type: 'right', angle: 45.5 }, { type: 'setheading', angle: -90 },
      { type: 'goto', x: 50, y: -70 }, { type: 'circle', radius: -20, extent: 360 },
      { type: 'color', color: 'red' }, { type: 'color', color: '#ff8800' }, { type: 'pensize', width: 3 },
      { type: 'color', color: 'red', fillColor: 'green' }, { type: 'pencolor', color: 'black' },
      { type: 'fillcolor', color: '' }, { type: 'shape', shape: 'turtle' },
      { type: 'shapesize', stretchWidth: 2, stretchLength: 3, outline: 4 },
      { type:'begin_fill' }, {type:'end_fill'}, {type:'dot',size:10,color:'red'},
      {type:'write',text:'Żółw',align:'center',family:'Arial',size:16,bold:true,italic:false},
      {type:'speed',speed:0}, {type:'speed',speed:10},
      { type: 'create', turtleId: 1, shape: 'turtle', visible: true },
      { type: 'forward', turtleId: 2, distance: 20 }, { type: 'bgcolor', color: '#123456' },
      { type: 'penup' }, { type: 'pendown' }, { type: 'home' }, { type: 'clear' }, { type: 'hideturtle' }, { type: 'showturtle' },
    ];
    expect(commands.map((command) => parseTurtleMessage(JSON.stringify(command)))).toEqual(commands);
  });

  it('drops malformed commands and extra fields', () => {
    const invalid = [
      { type: 'forward', distance: '100' }, { type: 'goto', x: 1 }, { type: 'color', color: 'red;background:url(x)' },
      { type: 'pensize', width: -1 }, { type: 'explode' }, null, [], 5,
      { type: 'shape', shape: '__proto__' }, { type: 'shape', shape: 'toString' },
      { type: 'color', color: 'red', fillColor: 'blue;url(x)' }, { type: 'fillcolor', color: 5 },
      { type: 'shapesize', stretchWidth: 0, stretchLength: 2, outline: 1 },
      { type: 'shapesize', stretchWidth: 2, stretchLength: 3, outline: -1 },
      { type: 'shapesize', stretchWidth: 2, stretchLength: '3', outline: 1 },
      {type:'dot',size:-1,color:'red'}, {type:'write',text:'x',align:'bad',family:'Arial',size:16,bold:false,italic:false},
      {type:'speed',speed:11}, {type:'speed',speed:-1}, {type:'speed',speed:1.5}, {type:'speed',speed:'fast'},
      { type: 'create', shape: 'turtle', visible: true },
      { type: 'create', turtleId: 0, shape: 'turtle', visible: true },
      { type: 'create', turtleId: 1, shape: 'invalid', visible: true },
      { type: 'create', turtleId: 1, shape: 'turtle', visible: 'yes' },
      ...[-1, 1.5, '1', null, 50_001].map(turtleId => ({ type: 'forward', turtleId, distance: 10 })),
      { type: 'bgcolor', color: '' }, { type: 'bgcolor', color: 'red', turtleId: 1 },
    ];
    for (const message of invalid) expect(parseTurtleMessage(JSON.stringify(message))).toBeNull();
    expect(parseTurtleMessage('not json')).toBeNull();
    expect(parseTurtleMessage(JSON.stringify({ type: 'penup', extra: '<script>' }))).toEqual({ type: 'penup' });
  });

  it('recognizes the truncation notice', () => {
    expect(parseTurtleMessage('{"type":"truncated"}')).toBe('truncated');
  });
});

describe('TurtleBatcher', () => {
  it('batches by count and time and reports truncation once', () => {
    const emit = vi.fn<(commands: TurtleCommand[], truncated: boolean) => void>();
    let clock = 0;
    const batcher = new TurtleBatcher(emit, () => clock);
    for (let i = 0; i < 499; i++) batcher.add({ type: 'penup' });
    expect(emit).not.toHaveBeenCalled();
    batcher.add({ type: 'pendown' });
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0]![0]).toHaveLength(500);
    batcher.add({ type: 'home' });
    clock = 40;
    batcher.add({ type: 'clear' });
    expect(emit).toHaveBeenLastCalledWith([{ type: 'home' }, { type: 'clear' }], false);
    batcher.markTruncated();
    batcher.flush();
    expect(emit).toHaveBeenLastCalledWith([], true);
    expect(emit).toHaveBeenCalledTimes(3);
  });
});
