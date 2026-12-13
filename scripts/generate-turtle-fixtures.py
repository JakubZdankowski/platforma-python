"""Regenerate native Turtle reference results; requires local Python with Tk.

CI consumes the checked-in JSON using Pyodide and does not need Tk or a display.
Run from any directory: python scripts/generate-turtle-fixtures.py
"""

import json
import platform
from pathlib import Path
import tkinter as tk
import turtle

CASES = [
    ('zero radius', 'circle(0, 90)\nforward(100)', False),
    ('zero radius negative extent', 'circle(0, -90)\nforward(100)', False),
    ('negative zero radius', 'circle(-0.0, 90)\nforward(100)', False),
    ('coordinate pairs and aliases', 'goto((10,20))\nsetpos([20,30])\nsetposition(x=40,y=50)\nsetheading(to_angle=90)\nforward(10)', True),
    ('inscribed square', 'circle(50, steps=4)', True),
    ('partial polygon', 'circle(60, 180, 6)', True),
    ('negative extent polygon', 'circle(60, -180, 6)', True),
    ('negative radius polygon', 'circle(-50, steps=4)', True),
    ('negative radius and extent polygon', 'circle(-50, -180, 4)', True),
    ('pentagon', 'circle(60, None, 5)', True),
    ('rotated partial polygon', 'goto(23,-17)\nseth(33)\ncircle(20,240,7)', True),
    ('one step', 'circle(50, steps=1)', True),
    ('two steps', 'circle(50, steps=2)', True),
    ('zero extent polygon', 'circle(50, 0, 4)', True),
    ('zero radius polygon', 'circle(0, 180, 4)\nforward(100)', True),
    ('smooth arc', 'goto(23,-17)\nseth(33)\ncircle(-20,-240)', False),
    ('initial getters', 'observations = [pos(), position(), xcor(), ycor(), heading(), pensize(), width(), pencolor(), isdown(), isvisible()]', True),
    ('axis moves with pen down', 'goto(20,30)\nseth(73)\nsetx(-40)\nsety(80)\nobservations = [pos(), heading()]', True),
    ('axis moves with pen up', 'goto(20,30)\nleft(90)\npenup()\nsetx(50)\nsety(-10)\npendown()\nfd(25)\nobservations = [pos(), heading(), isdown()]', True),
    ('pen getters and clear', 'color("red")\nwidth(4)\npenup()\nhideturtle()\ngoto(30,-40)\nleft(135)\nclear()\nobservations = [pos(), heading(), pensize(), width(None), pencolor(), isdown(), isvisible()]', True),
    ('home preserves pen state', 'goto(30,-40)\nleft(135)\npenup()\ncolor("blue")\npensize(3)\nhideturtle()\nhome()\nobservations = [pos(), heading(), pensize(), pencolor(), isdown(), isvisible()]', True),
    ('state queries after smooth arc', 'setheading(33)\ncircle(-30,-137)\nobservations = [pos(), xcor(), ycor(), heading(), distance(0,0), towards((0,0))]', False),
    ('state queries after polygon', 'goto(20,-30)\nsetheading(173)\ncircle(-30,-137,7)\nobservations = [pos(), xcor(), ycor(), heading(), distance(0,0), towards((0,0))]', True),
    ('distances and absolute directions', 'goto(10,10)\nsetheading(90)\nstart = pos()\nobservations = [distance(13,14), distance((13,14)), distance(start), towards((0,0)), towards(20,10), towards(start), towards(10,20), towards(10,0)]', True),
    ('saved positions are immutable vectors', 'goto(3,4)\nstart=pos()\nforward(20)\nobservations = [start, start+Vec2D(1,2), pos()-start, -start, abs(start), start*2, 2*start, start*Vec2D(2,3), start.rotate(90), str(start)]\ngoto(start)', True),
    ('pen and visibility toggles', 'pu()\nht()\nobservations = [isdown(), isvisible()]\npd()\nst()\nobservations += [isdown(), isvisible()]', True),
    ('default appearance', 'observations = [shape(), shapesize(), turtlesize(), color(), fillcolor()]', True),
    ('separate outline and fill', 'color("red","yellow")\npencolor("black")\nfillcolor("blue")\npensize(6)\nshape("turtle")\nshapesize(2,3,4)\nforward(20)\nclear()\nobservations = [color(), fillcolor(), pencolor(), shape(), shapesize(), pensize()]', True),
    ('single color sets both', 'color("red","yellow")\nobservations=[color()]\ncolor("green")\nobservations += [color()]\nfillcolor("blue")\nobservations += [color()]\npencolor("black")\nobservations += [color()]', True),
    ('partial shapesize arguments', 'shapesize(2,3,4)\nobservations=[shapesize()]\nshapesize(outline=5)\nobservations += [shapesize()]\nshapesize(stretch_len=6)\nobservations += [shapesize()]\nturtlesize(4)\nobservations += [shapesize()]', True),
    ('transparent cursor colors', 'fillcolor("")\nobservations=[color()]\npencolor("")\nobservations += [color()]', True),
    ('home and clear preserve appearance', 'color("black","green")\nshape("square")\nshapesize(2,3,4)\ngoto(30,40)\nhome()\nclear()\nobservations=[color(),shape(),shapesize()]', True),
    *[(f'builtin shape {name}', f'shape("{name}")\nshapesize(2)\nobservations=[shape(),shapesize()]', True)
      for name in ['classic', 'arrow', 'turtle', 'circle', 'square', 'triangle']],
]

root = tk.Tk()
root.withdraw()
try:
    screen = turtle.TurtleScreen(tk.Canvas(root, width=400, height=400))
    screen.tracer(0)
    native = turtle.RawTurtle(screen)
    original_goto = native._goto
    original_clear = native.clear
    lines = []

    def trace_goto(end):
        start = native.position()
        if native.isdown() and tuple(start) != tuple(end):
            lines.append([start[0], start[1], end[0], end[1]])
        original_goto(end)

    native._goto = trace_goto

    def trace_clear():
        lines.clear()
        original_clear()

    native.clear = trace_clear
    results = []
    for name, code, compare_lines in CASES:
        native.reset()
        native.shape('classic')
        native.speed(0)
        lines = []
        namespace = {name: getattr(native, name) for name in turtle.__all__ if hasattr(native, name)}
        namespace['Vec2D'] = turtle.Vec2D
        exec(code, namespace)
        results.append({'name': name, 'code': code, 'position': list(native.position()),
                        'heading': native.heading(), 'lines': lines if compare_lines else None,
                        'state': {'penDown': native.isdown(), 'penColor': native.pencolor(),
                                  'penWidth': native.pensize(), 'visible': native.isvisible(),
                                  'fillColor': native.fillcolor(), 'shape': native.shape(),
                                  'stretchWidth': native.shapesize()[0], 'stretchLength': native.shapesize()[1],
                                  'shapeOutline': native.shapesize()[2]},
                        'observations': namespace.get('observations')})

    target = Path(__file__).resolve().parents[1] / 'src/runtime/fixtures/turtle-cpython.json'
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps({'python': platform.python_version(), 'tk': root.tk.call('info', 'patchlevel'), 'cases': results}, indent=2) + '\n', encoding='utf-8')
    print(f'Generated {len(results)} native Turtle reference cases in {target.name}')
finally:
    root.destroy()
