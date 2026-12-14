import { beforeAll, describe, expect, it } from 'vitest';
import { loadPyodide, type PyodideAPI } from 'pyodide';
import turtleSource from './turtle.py?raw';
import { parseTurtleMessage } from './turtleBridge';
import { TurtleEngine } from '../turtle/TurtleEngine';
import fixtures from './fixtures/turtle-cpython.json';
import type { TurtleState } from '../turtle/turtleTypes';

let python: PyodideAPI;
beforeAll(async () => {
  python = await loadPyodide({ stdout: () => {}, stderr: () => {} });
  python.globals.set('_turtle_source', turtleSource);
}, 30_000);

function commands(code: string, limit = 50_000, initialSpeed = 5): ReturnType<typeof parseTurtleMessage>[] {
  python.globals.set('_code', code);
  python.globals.set('_limit', limit);
  python.globals.set('_initial_speed', initialSpeed);
  return JSON.parse(python.runPython(`
import json, sys, types
module = types.ModuleType('turtle')
exec(_turtle_source, module.__dict__)
messages = []
checkpoints = []
def read_state():
    return dict(x=module.xcor(), y=module.ycor(), heading=module.heading(), penColor=module.pencolor(),
                penWidth=module.pensize(), penDown=module.isdown(), visible=module.isvisible(),
                fillColor=module.fillcolor(), shape=module.shape(), stretchWidth=module.shapesize()[0],
                stretchLength=module.shapesize()[1], shapeOutline=module.shapesize()[2], filling=module.filling())
def send(message):
    messages.append(message)
    checkpoints.append(read_state())
module._configure(send, _limit, _initial_speed)
sys.modules['turtle'] = module
namespace = {name: getattr(module, name) for name in module.__all__}
exec(_code, namespace)
json.dumps(messages)
  `) as string).map((message: string) => parseTurtleMessage(message));
}

function drawing(code: string) {
  const engine = new TurtleEngine();
  for (const command of commands(code)) {
    if (command === null || typeof command !== 'object') throw new Error('Invalid Turtle command');
    engine.apply(command);
  }
  return engine.snapshot();
}

function observed() {
  return JSON.parse(python.runPython("json.dumps(namespace.get('observations'))") as string);
}

function expectCompatible(actual: unknown, expected: unknown) {
  if (typeof expected === 'number') expect(actual).toBeCloseTo(expected, 8);
  else if (Array.isArray(expected)) {
    expect(Array.isArray(actual)).toBe(true);
    expect(actual).toHaveLength(expected.length);
    expected.forEach((value, index) => expectCompatible((actual as unknown[])[index], value));
  } else expect(actual).toEqual(expected);
}

describe('Python Turtle state', () => {
  it.each(fixtures.multiCases)('matches native Turtle scene observations: $name', fixture => {
    drawing(fixture.code);
    expectCompatible(observed(), fixture.observations);
  });

  it('keeps object turtles and the implicit turtle independent, including aliases and turtle targets', () => {
    const result = drawing(`
import turtle
a = Turtle(shape="turtle")
b = turtle.Turtle(shape="square", visible=False)
a.color("red", "yellow")
a.width(4)
a.speed(0)
a.fd(30)
b.color("blue")
b.speed(1)
b.lt(90)
b.sety(40)
b.pu()
b.setx(30)
forward(10)
observations = [a.pos(), b.pos(), pos(), a.heading(), b.heading(), heading(),
                a.color(), b.color(), color(), a.width(), b.width(), a.isdown(), b.isdown(),
                a.speed(), b.speed(), speed(), a.distance(b), a.towards(b), a.shape(), b.isvisible()]
`);
    expect(observed()).toEqual([[30, 0], [30, 40], [10, 0], 0, 90, 0,
      ['red', 'yellow'], ['blue', 'blue'], ['black', 'black'], 4, 1, true, false,
      0, 1, 5, 40, 90, 'turtle', false]);
    expect(result.turtles).toMatchObject([
      { id: 0, state: { x: 10, y: 0, penColor: 'black' } },
      { id: 1, state: { x: 30, y: 0, penColor: 'red', fillColor: 'yellow', shape: 'turtle' } },
      { id: 2, state: { x: 30, y: 40, penColor: 'blue', penDown: false, visible: false } },
    ]);
    expect(result.segments).toMatchObject([
      { kind: 'line', x2: 30, y2: 0, color: 'red', width: 4 },
      { kind: 'line', x2: 0, y2: 40, color: 'blue' },
      { kind: 'line', x2: 10, y2: 0, color: 'black' },
    ]);
  });

  it('clears only the addressed turtle while keeping another turtle’s open fill and drawing order', () => {
    const result = drawing(`
a = Turtle()
b = Turtle()
assert a.shape() == b.shape() == "turtle"
a.color("black", "red")
b.color("blue", "green")
a.begin_fill()
a.forward(20)
b.begin_fill()
b.left(90)
b.forward(30)
a.clear()
assert not a.filling() and b.filling()
a.dot(10, "yellow")
b.right(90)
b.forward(40)
b.end_fill()
assert not b.filling()
`);
    expect(result.segments).toMatchObject([
      { kind: 'fill', color: 'green', path: [{ kind: 'line', y2: 30 }, { kind: 'line', x2: 40 }] },
      { kind: 'line', color: 'blue', y2: 30 },
      { kind: 'dot', color: 'yellow', x: 20 },
      { kind: 'line', color: 'blue', x2: 40 },
    ]);
    expect(result.turtles.map(turtle => turtle.id)).toEqual([1, 2]);
    const moduleClear = drawing('a=Turtle()\na.dot(20,"red")\ndot(10,"blue")\nclear()');
    expect(moduleClear.segments).toMatchObject([{ kind: 'dot', color: 'red' }]);
  });

  it('sets shared background without creating an implicit cursor, and respects the shared command limit', () => {
    const result = drawing('assert bgcolor() == "white"\nbgcolor("lightblue")\na=Turtle(visible=False)\na.dot(20,"red")\na.clear()\nobservations=bgcolor()');
    expect(observed()).toBe('lightblue');
    expect(result.background).toBe('lightblue');
    expect(result.turtles).toMatchObject([{ id: 1, state: { visible: false } }]);
    expect(result.segments).toEqual([]);
    expect(drawing('bgcolor("#123456")').turtles).toEqual([]);
    commands('a=Turtle()\na.forward(20)\nbgcolor("red")\na.speed(0)\nb=Turtle("turtle")\nb.forward(10)\nobservations=[a.pos(), a.speed(), b.pos(), bgcolor()]', 2);
    expect(observed()).toEqual([[20, 0], 5, [0, 0], 'white']);
    expect(python.runPython('messages.count(\'{"type":"truncated"}\')')).toBe(1);
    expect(drawing('observations=bgcolor()').background).toBe('white');
  });

  it.each(['bgcolor("")', 'bgcolor("invalid")', 'bgcolor((1,0,0))', 'Turtle(shape="invalid")'])('rejects invalid scene settings before sending: %s', operation => {
    expect(() => commands(operation)).toThrow();
    expect(python.runPython('len(messages)')).toBe(0);
  });

  it('uses the selected initial speed and emits ordered changes while getters consume no budget', () => {
    expect(commands('observations=[speed()]\nspeed("fastest")\nobservations += [speed()]\nspeed("slow")\nobservations += [speed()]',50000,7)).toEqual([{type:'speed',speed:0},{type:'speed',speed:3}]);
    expect(observed()).toEqual([7,0,3]);
    commands('speed(1)\nspeed(0)\nobservations=speed()',1);
    expect(observed()).toBe(1);
  });

  it.each([['2.6',3],['-1',0],['11',0],['0.5',0],['10.4',10],['"fast"',10],['"normal"',6],['"slowest"',1]])('normalizes native speed %s to %s', (value, expected)=>{
    commands(`speed(${value})\nobservations=speed()`);
    expect(observed()).toBe(expected);
  });
  it('fills only on end_fill and leaves dots and text independent of position and pen state', () => {
    const result = drawing('color("black","red")\nbegin_fill()\nassert filling()\nforward(100)\nleft(90)\nforward(100)\nfillcolor("blue")\nend_fill()\nassert not filling()\npenup()\ndot(20,"green")\nwrite("Żółw", align="center", font=("Arial",16,"bold italic"))\nobservations=[pos(),heading(),pencolor(),pensize(),isdown()]');
    expect(observed()).toEqual([[100,100],90,'black',1,false]);
    expect(result.segments[0]).toMatchObject({ kind: 'fill', color: 'blue' });
    const fill = result.segments[0]!;
    if (fill.kind === 'fill') expect(fill.path).toHaveLength(2);
    expect(result.segments.at(-2)).toMatchObject({ kind: 'dot', size:20, color:'green' });
    expect(result.segments.at(-1)).toMatchObject({ kind:'text', text:'Żółw', align:'center', bold:true, italic:true });
  });

  it('tracks lifted-pen paths for filling, cancels fills on clear and supports restarting a fill', () => {
    const result = drawing('begin_fill()\nforward(100)\nbegin_fill()\npenup()\nleft(90)\nforward(100)\nleft(90)\nforward(100)\nend_fill()');
    const fill = result.segments[0]!;
    expect(result.segments).toHaveLength(2);
    if (fill.kind === 'fill') expect(fill.path).toHaveLength(2); else throw new Error('Missing fill');
    const cleared = drawing('begin_fill()\nforward(30)\nclear()\nassert not filling()\nend_fill()');
    expect(cleared.segments).toEqual([]);
    expect(drawing('dot()\npensize(8)\ndot("red")').segments).toMatchObject([{kind:'dot',size:5,color:'black'},{kind:'dot',size:16,color:'red'}]);
  });

  it.each(['dot(-1)', 'dot(10,"invalid")', 'write("x",align="bad")', 'write("x",font=("Arial",0,"normal"))', 'write("x",move=True)'])('rejects invalid drawing before emitting: %s', operation => {
    expect(() => commands(operation)).toThrow();
    expect(python.runPython('len(messages)')).toBe(0);
  });

  it('does not finish a fill early on animation preview or exceed the command budget', () => {
    const engine = new TurtleEngine();
    engine.apply({type:'begin_fill'});
    engine.preview({type:'forward',distance:100},0.5);
    engine.apply({type:'forward',distance:100});
    engine.apply({type:'end_fill'});
    const fill = engine.snapshot().segments[0]!;
    if (fill.kind === 'fill') expect(fill.path).toHaveLength(1);
    commands('begin_fill()\nforward(100)\nend_fill()\nobservations=filling()',2);
    expect(observed()).toBe(true);
  });
  it('reads default appearance without emitting commands', () => {
    expect(commands('observations = [shape(), shapesize(), turtlesize(), color(), fillcolor()]')).toEqual([]);
    expect(observed()).toEqual(['turtle', [1, 1, 1], [1, 1, 1], ['black', 'black'], 'black']);
  });

  it('keeps outline, fill and cursor size independent from the line width', () => {
    const result = drawing('color("red", "yellow")\npencolor("black")\nfillcolor("blue")\npensize(6)\nshape("turtle")\nshapesize(2,3,4)\nforward(20)\nclear()\nobservations = [color(), fillcolor(), pencolor(), shape(), shapesize(), pensize()]');
    expect(observed()).toEqual([['black', 'blue'], 'blue', 'black', 'turtle', [2, 3, 4], 6]);
    expect(result.state).toMatchObject({ penColor: 'black', fillColor: 'blue', shape: 'turtle', stretchWidth: 2, stretchLength: 3, shapeOutline: 4, penWidth: 6 });
  });
  it('reads the initial state without consuming drawing commands', () => {
    expect(commands('observations = [pos(), position(), xcor(), ycor(), heading(), pensize(), width(), pencolor(), isdown(), isvisible()]')).toEqual([]);
    expect(observed()).toEqual([[0, 0], [0, 0], 0, 0, 0, 1, 1, 'black', true, true]);
  });

  it('uses current coordinates for axis movement and preserves heading, pen settings and visibility', () => {
    const result = drawing('goto(20,30)\nleft(90)\npenup()\nsetx(50)\nsety(-10)\npendown()\nforward(25)\npensize(4)\npencolor("red")\nhideturtle()\nobservations = [pos(), heading(), pensize(), pencolor(), isdown(), isvisible()]');
    expect(observed()).toEqual([[50, 15], 90, 4, 'red', true, false]);
    expect(result.state).toMatchObject({ x: 50, y: 15, heading: 90, penColor: 'red', penWidth: 4, penDown: true, visible: false });
    expect(result.segments).toHaveLength(2);
  });

  it('calculates distance and absolute direction from coordinates or a saved position', () => {
    commands('goto(10,10)\nsetheading(90)\nstart = pos()\nobservations = [distance(13,14), distance((13,14)), distance(start), towards((0,0)), towards(20,10), towards(start)]');
    expect(observed()).toEqual([5, 5, 0, 225, 0, 0]);
  });

  it('leaves getters and canvas at the same accepted prefix after the drawing limit', () => {
    const emitted = commands('goto(10,20)\nsetx(30)\nsety(40)\npenup()\nhideturtle()\npensize(5)\nobservations = [pos(), heading(), pensize(), isdown(), isvisible()]', 2);
    expect(emitted).toEqual([{ type: 'goto', x: 10, y: 20 }, { type: 'goto', x: 30, y: 20 }, 'truncated']);
    expect(observed()).toEqual([[30, 20], 0, 1, true, true]);
  });

  it('keeps state synchronized with the renderer after every command of a mixed drawing', () => {
    const emitted = commands(`
import random
random.seed(1234)
for _ in range(60):
    forward(random.uniform(-80,80))
    left(random.uniform(-360,360))
    circle(random.uniform(-50,50), random.uniform(-360,360))
    setx(random.uniform(-100,100))
    sety(random.uniform(-100,100))
    circle(15, steps=3)
    penup()
    home()
    pendown()
color('#aabbcc')
pensize(3)
hideturtle()
clear()
color('black', 'green')
fillcolor('yellow')
pencolor('red')
shape('turtle')
shapesize(2,3,4)
    `);
    const checkpoints: TurtleState[] = JSON.parse(python.runPython('json.dumps(checkpoints)') as string);
    const engine = new TurtleEngine();
    emitted.forEach((command, index) => {
      if (command === null || typeof command !== 'object') throw new Error('Invalid Turtle command');
      engine.apply(command);
      const { x, y, heading, ...pen } = engine.snapshot().state;
      const logical = checkpoints[index]!;
      expect(logical.x).toBeCloseTo(x, 8);
      expect(logical.y).toBeCloseTo(y, 8);
      const delta = Math.abs(logical.heading - heading);
      expect(Math.min(delta, 360 - delta)).toBeLessThan(1e-8);
      const { x: _x, y: _y, heading: _heading, ...appearance } = logical;
      expect(pen).toEqual(appearance);
    });
  });

  it.each(['setx("bad")', 'sety(float("inf"))', 'goto(10, "bad")', 'pencolor("invalid")', 'pensize(-1)'])('keeps state unchanged after invalid input: %s', operation => {
    commands(`goto(12,34)\ntry:\n    ${operation}\nexcept (TypeError, ValueError, TurtleGraphicsError):\n    pass\nobservations = [pos(), heading(), pencolor(), pensize()]`);
    expect(observed()).toEqual([[12, 34], 0, 'black', 1]);
    expect(python.runPython('len(messages)')).toBe(1);
  });

  it('starts fresh state on the next run and leaves saved positions unchanged', () => {
    commands('start=pos()\nforward(20)\npenup()\npencolor("red")\nwidth(5)\nhideturtle()\nobservations = [start, pos()]');
    expect(observed()).toEqual([[0, 0], [20, 0]]);
    commands('observations = [pos(), heading(), pencolor(), pensize(), isdown(), isvisible()]');
    expect(observed()).toEqual([[0, 0], 0, 'black', 1, true, true]);
  });

  it('ignores overflowing movement consistently in Python and the renderer', () => {
    const result = drawing('forward(1e308)\nforward(1e308)\nobservations = [pos(), heading()]');
    expect(observed()).toEqual([[1e308, 0], 0]);
    expect(result.state).toMatchObject({ x: 1e308, y: 0, heading: 0 });
    expect(result.segments).toHaveLength(1);
  });

  it.each(['shape("missing")', 'shape(5)', 'color("red", "invalid")', 'fillcolor((1,0,0))', 'shapesize(0)', 'shapesize(2,-3)', 'shapesize(outline=-1)', 'shapesize(float("inf"))'])('rejects invalid appearance atomically: %s', operation => {
    expect(() => commands(operation)).toThrow();
    expect(python.runPython('len(messages)')).toBe(0);
    expect(JSON.parse(python.runPython('json.dumps([module.color(), module.shape(), module.shapesize()])') as string)).toEqual([['black', 'black'], 'turtle', [1, 1, 1]]);
  });

  it('updates both colors atomically and fences appearance after the command limit', () => {
    expect(commands('color("red","yellow")\nshape("turtle")\nshapesize(2)\nfillcolor("blue")\nobservations=[color(),shape(),shapesize()]', 1)).toEqual([
      { type: 'color', color: 'red', fillColor: 'yellow' }, 'truncated',
    ]);
    expect(observed()).toEqual([['red', 'yellow'], 'turtle', [1, 1, 1]]);
  });
});

describe('Python Turtle basic call compatibility', () => {
  it.each(fixtures.cases)('matches CPython geometry: $name', reference => {
    const result = drawing(reference.code);
    expect(result.state.x).toBeCloseTo(reference.position[0]!, 8);
    expect(result.state.y).toBeCloseTo(reference.position[1]!, 8);
    const headingDifference = Math.abs(result.state.heading - reference.heading);
    expect(Math.min(headingDifference, 360 - headingDifference)).toBeLessThan(1e-8);
    const logical: TurtleState = JSON.parse(python.runPython('json.dumps(read_state())') as string);
    expect(logical.x).toBeCloseTo(result.state.x, 8);
    expect(logical.y).toBeCloseTo(result.state.y, 8);
    const delta = Math.abs(logical.heading - result.state.heading);
    expect(Math.min(delta, 360 - delta)).toBeLessThan(1e-8);
    expect(result.state).toMatchObject(reference.state);
    expectCompatible(observed(), reference.observations);
    if (reference.lines !== null) {
      expect(result.segments).toHaveLength(reference.lines.length);
      reference.lines.forEach(([x1, y1, x2, y2], index) => {
        const segment = result.segments[index]!;
        expect(segment.kind).toBe('line');
        if (segment.kind !== 'line') return;
        expect(segment.x1).toBeCloseTo(x1!, 8);
        expect(segment.y1).toBeCloseTo(y1!, 8);
        expect(segment.x2).toBeCloseTo(x2!, 8);
        expect(segment.y2).toBeCloseTo(y2!, 8);
      });
    }
  });
  it('accepts coordinate pairs, the standard position aliases and keyword heading', () => {
    const result = drawing('from turtle import *\ngoto((10,20))\nsetpos([20,30])\nsetposition(x=40,y=50)\nsetheading(to_angle=90)\nforward(10)');
    expect(result.state).toMatchObject({ x: 40, y: 60, heading: 90 });
    expect(result.segments).toHaveLength(4);
  });

  it('keeps the previous angle keyword while rejecting ambiguous heading arguments', () => {
    expect(drawing('setheading(angle=90)\nforward(10)').state).toMatchObject({ x: 0, y: 10, heading: 90 });
    expect(() => commands('setheading(90, angle=180)')).toThrow(/both/);
    expect(python.runPython('len(messages)')).toBe(0);
  });

  it('draws an inscribed polygon using circle steps rather than a smooth arc', () => {
    const result = drawing('import turtle\nturtle.circle(50, steps=4)');
    expect(result.state.x).toBeCloseTo(0);
    expect(result.state.y).toBeCloseTo(0);
    expect(result.state.heading).toBeCloseTo(0);
    expect(result.segments).toHaveLength(4);
    expect(result.segments.every(segment => segment.kind === 'line')).toBe(true);
    expect(result.segments[0]).toMatchObject({ kind: 'line', x1: 0, y1: 0 });
    const first = result.segments[0]!;
    if (first.kind === 'line') { expect(first.x2).toBeCloseTo(50); expect(first.y2).toBeCloseTo(50); }
  });

  it.each(['0', '-1', '2.5', 'True', '"4"'])('rejects invalid steps %s before drawing', steps => {
    expect(() => commands(`circle(50, steps=${steps})`)).toThrow(/steps/);
    expect(python.runPython('len(messages)')).toBe(0);
  });

  it.each(['(1,)', '(1,2,3)', '(1,"bad")', '42'])('rejects invalid coordinate pair %s before drawing', pair => {
    expect(() => commands(`goto(${pair})`)).toThrow();
    expect(python.runPython('len(messages)')).toBe(0);
  });

  it('counts polygon movements against the command budget and stops generating at truncation', () => {
    const emitted = commands('circle(50, steps=10**9)', 7);
    expect(emitted).toHaveLength(8);
    expect(emitted.at(-1)).toBe('truncated');
  });

  it('retains the smooth circle command when steps is omitted or None', () => {
    expect(commands('circle(50)\ncircle(-20, -90, None)')).toEqual([
      { type: 'circle', radius: 50, extent: 360 }, { type: 'circle', radius: -20, extent: -90 },
    ]);
  });
});
