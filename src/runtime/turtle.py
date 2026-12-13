"""Educational browser Turtle.

Python tracks the logical state of accepted commands immediately.
JavaScript replays the same commands to animate and render the drawing.
"""

import json as _json
import math as _math
import re as _re
import sys as _sys

__all__ = [
    "forward", "fd", "backward", "back", "bk", "left", "lt", "right", "rt",
    "goto", "setpos", "setposition", "setheading", "seth", "circle", "color", "pencolor", "pensize", "width",
    "penup", "pu", "up", "pendown", "pd", "down", "home", "clear",
    "hideturtle", "ht", "showturtle", "st", "speed", "done", "mainloop",
    "position", "pos", "xcor", "ycor", "heading", "distance", "towards",
    "isdown", "isvisible", "setx", "sety", "Vec2D", "TurtleGraphicsError",
    "shape", "shapesize", "turtlesize", "fillcolor",
]

_COLOR_NAMES = frozenset("""
aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown
burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan
darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid
darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet
deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro
ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki
lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow
lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine
mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen
mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace
olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred
papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue
saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey
snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow
yellowgreen
""".split())
_HEX_COLOR = _re.compile(r"#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})")


class TurtleGraphicsError(Exception):
    pass


class Vec2D(tuple):
    """Immutable coordinate pair returned by position(), like standard Turtle."""

    def __new__(cls, x, y):
        return super().__new__(cls, (x, y))

    def __repr__(self):
        return f"({self[0]:.2f},{self[1]:.2f})"

    def __add__(self, other):
        return Vec2D(self[0] + other[0], self[1] + other[1])

    def __sub__(self, other):
        return Vec2D(self[0] - other[0], self[1] - other[1])

    def __neg__(self):
        return Vec2D(-self[0], -self[1])

    def __mul__(self, other):
        if isinstance(other, Vec2D):
            return self[0] * other[0] + self[1] * other[1]
        return Vec2D(self[0] * other, self[1] * other)

    def __rmul__(self, other):
        if isinstance(other, (int, float)):
            return self * other
        return NotImplemented

    def __abs__(self):
        return _math.hypot(*self)

    def rotate(self, angle):
        radians = _math.radians(angle)
        cosine, sine = _math.cos(radians), _math.sin(radians)
        return Vec2D(self[0] * cosine - self[1] * sine, self[0] * sine + self[1] * cosine)

    def __getnewargs__(self):
        return tuple(self)


_send = None
_limit = 0
_count = 0
_truncated = False
_state = {"x": 0.0, "y": 0.0, "heading": 0.0, "penDown": True,
          "penColor": "black", "penWidth": 1, "visible": True, "fillColor": "black",
          "shape": "classic", "stretchWidth": 1, "stretchLength": 1, "shapeOutline": 1}
_UNSET = object()
_SHAPES = frozenset(("classic", "arrow", "turtle", "circle", "square", "triangle"))


def _direction(angle):
    angle %= 360
    # Match the renderer's exact cardinal directions, including after home().
    if angle == 0:
        return (1, 0)
    if angle == 90:
        return (0, 1)
    if angle == 180:
        return (-1, 0)
    if angle == 270:
        return (0, -1)
    radians = _math.radians(angle)
    return (_math.cos(radians), _math.sin(radians))


def _move_to(x, y):
    if _math.isfinite(x) and _math.isfinite(y):
        _state["x"], _state["y"] = x, y


def _apply(command):
    """Logical counterpart of TurtleEngine; compatibility tests exercise both."""
    kind = command["type"]
    if kind in ("forward", "backward"):
        distance = command["distance"] * (-1 if kind == "backward" else 1)
        dx, dy = _direction(_state["heading"])
        _move_to(_state["x"] + dx * distance, _state["y"] + dy * distance)
    elif kind in ("left", "right"):
        angle = command["angle"] * (-1 if kind == "right" else 1)
        _state["heading"] = (_state["heading"] + angle) % 360
    elif kind == "setheading":
        _state["heading"] = command["angle"] % 360
    elif kind == "goto":
        _move_to(command["x"], command["y"])
    elif kind == "home":
        _move_to(0.0, 0.0)
        _state["heading"] = 0.0
    elif kind == "circle":
        radius, extent = command["radius"], command["extent"]
        sweep = -extent if radius < 0 else extent
        nx, ny = _direction(_state["heading"] + 90)
        cx, cy = _state["x"] + nx * radius, _state["y"] + ny * radius
        start = (_state["heading"] + (-90 if radius > 0 else 90)) % 360
        dx, dy = _direction(start + sweep)
        x, y = cx + dx * abs(radius), cy + dy * abs(radius)
        if _math.isfinite(x) and _math.isfinite(y):
            if abs(sweep) % 360 != 0:
                _move_to(x, y)
            _state["heading"] = (_state["heading"] + sweep) % 360
    elif kind == "color":
        _state["penColor"] = command["color"]
        _state["fillColor"] = command.get("fillColor", command["color"])
    elif kind == "pencolor":
        _state["penColor"] = command["color"]
    elif kind == "fillcolor":
        _state["fillColor"] = command["color"]
    elif kind == "shape":
        _state["shape"] = command["shape"]
    elif kind == "shapesize":
        _state["stretchWidth"] = command["stretchWidth"]
        _state["stretchLength"] = command["stretchLength"]
        _state["shapeOutline"] = command["outline"]
    elif kind == "pensize":
        _state["penWidth"] = command["width"]
    elif kind in ("penup", "pendown"):
        _state["penDown"] = kind == "pendown"
    elif kind in ("hideturtle", "showturtle"):
        _state["visible"] = kind == "showturtle"


def _configure(send, limit):
    global _send, _limit
    _send = send
    _limit = limit


def _emit(command):
    """Sends each command at once, so the worker knows its order relative to print()."""
    global _count, _truncated
    if _truncated or _send is None:
        return
    if _count >= _limit:
        _truncated = True
        _send('{"type":"truncated"}')
        return
    _count += 1
    _apply(command)
    # Text printed before this command must reach the worker first.
    _sys.stdout.flush()
    _sys.stderr.flush()
    _send(_json.dumps(command, separators=(",", ":")))


def _number(function, name, value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{function}() argument '{name}' must be a number, not {type(value).__name__!r}")
    number = float(value)
    if not _math.isfinite(number):
        raise ValueError(f"{function}() argument '{name}' must be a finite number")
    return number


def forward(distance):
    _emit({"type": "forward", "distance": _number("forward", "distance", distance)})


def backward(distance):
    _emit({"type": "backward", "distance": _number("backward", "distance", distance)})


def left(angle):
    _emit({"type": "left", "angle": _number("left", "angle", angle)})


def right(angle):
    _emit({"type": "right", "angle": _number("right", "angle", angle)})


def goto(x, y=None):
    x, y = _point("goto", x, y)
    _emit({"type": "goto", "x": x, "y": y})


def _point(function, x, y=None):
    if y is None:
        x, y = x
    return (_number(function, "x", x), _number(function, "y", y))


def position():
    return Vec2D(_state["x"], _state["y"])


def xcor():
    return _state["x"]


def ycor():
    return _state["y"]


def heading():
    return round(_state["heading"], 10) % 360


def distance(x, y=None):
    x, y = _point("distance", x, y)
    return _math.hypot(x - xcor(), y - ycor())


def towards(x, y=None):
    x, y = _point("towards", x, y)
    return round(_math.degrees(_math.atan2(y - ycor(), x - xcor())), 10) % 360


def setx(x):
    goto(_number("setx", "x", x), ycor())


def sety(y):
    goto(xcor(), _number("sety", "y", y))


def setheading(to_angle=None, *, angle=None):
    # Keep the older browser-only keyword while accepting the standard one.
    if angle is not None:
        if to_angle is not None:
            raise TypeError("setheading() got both 'to_angle' and 'angle'")
        to_angle = angle
    _emit({"type": "setheading", "angle": _number("setheading", "to_angle", to_angle)})


def circle(radius, extent=None, steps=None):
    radius = _number("circle", "radius", radius)
    extent = 360.0 if extent is None else _number("circle", "extent", extent)
    if steps is None:
        _emit({"type": "circle", "radius": radius, "extent": extent})
        return
    if isinstance(steps, bool) or not isinstance(steps, int):
        raise TypeError("circle() argument 'steps' must be an integer")
    if steps <= 0:
        raise ValueError("circle() argument 'steps' must be positive")
    # Inscribed polygon: the initial half-turn aligns its first chord.
    # Negative radii reverse turns, as in standard Turtle.
    angle = extent / steps
    half_angle = angle / 2
    distance = 2 * radius * _math.sin(_math.radians(half_angle))
    if radius < 0:
        angle, half_angle, distance = -angle, -half_angle, -distance
    left(half_angle)
    for _ in range(steps):
        if _truncated:
            break
        forward(distance)
        left(angle)
    right(half_angle)


def _color(name):
    if not isinstance(name, str):
        raise TypeError(f"color() argument must be a colour name such as 'red', not {type(name).__name__!r}")
    value = name.strip().lower()
    if value and value not in _COLOR_NAMES and not _HEX_COLOR.fullmatch(value):
        raise TurtleGraphicsError(f"bad color string: {name!r}")
    return value


def color(name=_UNSET, fill=_UNSET):
    if name is _UNSET:
        if fill is not _UNSET:
            raise TypeError("color() requires a pen color before a fill color")
        return (_state["penColor"], _state["fillColor"])
    pen = _color(name)
    if fill is _UNSET:
        _emit({"type": "color", "color": pen})
    else:
        _emit({"type": "color", "color": pen, "fillColor": _color(fill)})


def pencolor(name=_UNSET):
    if name is _UNSET:
        return _state["penColor"]
    _emit({"type": "pencolor", "color": _color(name)})


def fillcolor(name=_UNSET):
    if name is _UNSET:
        return _state["fillColor"]
    _emit({"type": "fillcolor", "color": _color(name)})


def shape(name=None):
    if name is None:
        return _state["shape"]
    if not isinstance(name, str) or name not in _SHAPES:
        raise TurtleGraphicsError(f"There is no shape named {name!r}")
    _emit({"type": "shape", "shape": name})


def shapesize(stretch_wid=None, stretch_len=None, outline=None):
    if stretch_wid is stretch_len is outline is None:
        return (_state["stretchWidth"], _state["stretchLength"], _state["shapeOutline"])
    width = _state["stretchWidth"] if stretch_wid is None else _number("shapesize", "stretch_wid", stretch_wid)
    if stretch_len is None:
        length = _state["stretchLength"] if stretch_wid is None else width
    else:
        length = _number("shapesize", "stretch_len", stretch_len)
    border = _state["shapeOutline"] if outline is None else _number("shapesize", "outline", outline)
    if width <= 0 or length <= 0:
        raise TurtleGraphicsError("shapesize() stretch factors must be positive")
    if border < 0:
        raise TurtleGraphicsError("shapesize() outline must not be negative")
    _emit({"type": "shapesize", "stretchWidth": width, "stretchLength": length, "outline": border})


def pensize(width=None):
    if width is None:
        return _state["penWidth"]
    value = _number("pensize", "width", width)
    if value < 0:
        raise ValueError("pensize() argument 'width' must not be negative")
    _emit({"type": "pensize", "width": value})


def penup():
    _emit({"type": "penup"})


def pendown():
    _emit({"type": "pendown"})


def isdown():
    return _state["penDown"]


def home():
    _emit({"type": "home"})


def clear():
    _emit({"type": "clear"})


def hideturtle():
    _emit({"type": "hideturtle"})


def showturtle():
    _emit({"type": "showturtle"})


def isvisible():
    return _state["visible"]


def speed(speed=None):
    """Accepted for compatibility; the speed is set with the slider above the drawing."""


def done():
    """Accepted for compatibility; the drawing stays visible after the program ends."""


mainloop = done
fd = forward
back = bk = backward
lt = left
rt = right
setpos = setposition = goto
pos = position
turtlesize = shapesize
seth = setheading
width = pensize
pu = up = penup
pd = down = pendown
ht = hideturtle
st = showturtle
