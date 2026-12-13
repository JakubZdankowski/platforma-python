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
    "begin_fill", "end_fill", "filling", "dot", "write", "bgcolor", "Turtle",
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
_INITIAL_STATE = {"x": 0.0, "y": 0.0, "heading": 0.0, "penDown": True,
          "penColor": "black", "penWidth": 1, "visible": True, "fillColor": "black",
          "shape": "classic", "stretchWidth": 1, "stretchLength": 1, "shapeOutline": 1, "filling": False}
_UNSET = object()
_background = "white"
_next_id = 0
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


def _configure(send, limit, initial_speed=5):
    global _send, _limit
    _send = send
    _limit = limit
    _default._speed = initial_speed


def _emit(command, apply):
    """Sends each command at once, so the worker knows its order relative to print()."""
    global _count, _truncated
    if _truncated or _send is None:
        return
    if _count >= _limit:
        _truncated = True
        _send('{"type":"truncated"}')
        return
    _count += 1
    apply(command)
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


def _point(function, x, y=None):
    if y is None:
        if isinstance(x, Turtle):
            x = x.position()
        x, y = x
    return (_number(function, "x", x), _number(function, "y", y))


def _color(name):
    if not isinstance(name, str):
        raise TypeError(f"color() argument must be a colour name such as 'red', not {type(name).__name__!r}")
    value = name.strip().lower()
    if value and value not in _COLOR_NAMES and not _HEX_COLOR.fullmatch(value):
        raise TurtleGraphicsError(f"bad color string: {name!r}")
    return value


class Turtle:
    """An independent turtle sharing the exercise canvas and command queue."""

    def __init__(self, shape="classic", *, visible=True):
        global _next_id
        if not isinstance(shape, str) or shape not in _SHAPES:
            raise TurtleGraphicsError(f"There is no shape named {shape!r}")
        _next_id += 1
        self._initialize(_next_id)
        self._emit({"type": "create", "shape": shape, "visible": bool(visible)})

    def _initialize(self, identifier):
        self._id = identifier
        self._state = dict(_INITIAL_STATE)
        self._speed = 5

    def _emit(self, command):
        if self._id:
            command["turtleId"] = self._id
        _emit(command, self._apply)

    def _move_to(self, x, y):
        if _math.isfinite(x) and _math.isfinite(y):
            self._state["x"], self._state["y"] = x, y


    def _apply(self, command):
        """Logical counterpart of TurtleEngine; compatibility tests exercise both."""
        kind = command["type"]
        if kind == "create":
            self._state["shape"] = command["shape"]
            self._state["visible"] = command["visible"]
        if kind == "speed":
            self._speed = command["speed"]
        if kind in ("forward", "backward"):
            distance = command["distance"] * (-1 if kind == "backward" else 1)
            dx, dy = _direction(self._state["heading"])
            self._move_to(self._state["x"] + dx * distance, self._state["y"] + dy * distance)
        elif kind in ("left", "right"):
            angle = command["angle"] * (-1 if kind == "right" else 1)
            self._state["heading"] = (self._state["heading"] + angle) % 360
        elif kind == "setheading":
            self._state["heading"] = command["angle"] % 360
        elif kind == "goto":
            self._move_to(command["x"], command["y"])
        elif kind == "home":
            self._move_to(0.0, 0.0)
            self._state["heading"] = 0.0
        elif kind == "circle":
            radius, extent = command["radius"], command["extent"]
            sweep = -extent if radius < 0 else extent
            nx, ny = _direction(self._state["heading"] + 90)
            cx, cy = self._state["x"] + nx * radius, self._state["y"] + ny * radius
            start = (self._state["heading"] + (-90 if radius > 0 else 90)) % 360
            dx, dy = _direction(start + sweep)
            x, y = cx + dx * abs(radius), cy + dy * abs(radius)
            if _math.isfinite(x) and _math.isfinite(y):
                if abs(sweep) % 360 != 0:
                    self._move_to(x, y)
                self._state["heading"] = (self._state["heading"] + sweep) % 360
        elif kind == "color":
            self._state["penColor"] = command["color"]
            self._state["fillColor"] = command.get("fillColor", command["color"])
        elif kind == "pencolor":
            self._state["penColor"] = command["color"]
        elif kind == "fillcolor":
            self._state["fillColor"] = command["color"]
        elif kind == "shape":
            self._state["shape"] = command["shape"]
        elif kind == "shapesize":
            self._state["stretchWidth"] = command["stretchWidth"]
            self._state["stretchLength"] = command["stretchLength"]
            self._state["shapeOutline"] = command["outline"]
        elif kind == "pensize":
            self._state["penWidth"] = command["width"]
        elif kind in ("penup", "pendown"):
            self._state["penDown"] = kind == "pendown"
        elif kind in ("hideturtle", "showturtle"):
            self._state["visible"] = kind == "showturtle"
        elif kind == "begin_fill":
            self._state["filling"] = True
        elif kind in ("end_fill", "clear"):
            self._state["filling"] = False


    def forward(self, distance):
        self._emit({"type": "forward", "distance": _number("forward", "distance", distance)})


    def backward(self, distance):
        self._emit({"type": "backward", "distance": _number("backward", "distance", distance)})


    def left(self, angle):
        self._emit({"type": "left", "angle": _number("left", "angle", angle)})


    def right(self, angle):
        self._emit({"type": "right", "angle": _number("right", "angle", angle)})


    def goto(self, x, y=None):
        x, y = _point("goto", x, y)
        self._emit({"type": "goto", "x": x, "y": y})


    def position(self):
        return Vec2D(self._state["x"], self._state["y"])


    def xcor(self):
        return self._state["x"]


    def ycor(self):
        return self._state["y"]


    def heading(self):
        return round(self._state["heading"], 10) % 360


    def distance(self, x, y=None):
        x, y = _point("distance", x, y)
        return _math.hypot(x - self.xcor(), y - self.ycor())


    def towards(self, x, y=None):
        x, y = _point("towards", x, y)
        return round(_math.degrees(_math.atan2(y - self.ycor(), x - self.xcor())), 10) % 360


    def setx(self, x):
        self.goto(_number("setx", "x", x), self.ycor())


    def sety(self, y):
        self.goto(self.xcor(), _number("sety", "y", y))


    def setheading(self, to_angle=None, *, angle=None):
        # Keep the older browser-only keyword while accepting the standard one.
        if angle is not None:
            if to_angle is not None:
                raise TypeError("setheading() got both 'to_angle' and 'angle'")
            to_angle = angle
        self._emit({"type": "setheading", "angle": _number("setheading", "to_angle", to_angle)})


    def circle(self, radius, extent=None, steps=None):
        radius = _number("circle", "radius", radius)
        extent = 360.0 if extent is None else _number("circle", "extent", extent)
        if steps is None:
            self._emit({"type": "circle", "radius": radius, "extent": extent})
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
        self.left(half_angle)
        for _ in range(steps):
            if _truncated:
                break
            self.forward(distance)
            self.left(angle)
        self.right(half_angle)


    def color(self, name=_UNSET, fill=_UNSET):
        if name is _UNSET:
            if fill is not _UNSET:
                raise TypeError("color() requires a pen color before a fill color")
            return (self._state["penColor"], self._state["fillColor"])
        pen = _color(name)
        if fill is _UNSET:
            self._emit({"type": "color", "color": pen})
        else:
            self._emit({"type": "color", "color": pen, "fillColor": _color(fill)})


    def pencolor(self, name=_UNSET):
        if name is _UNSET:
            return self._state["penColor"]
        self._emit({"type": "pencolor", "color": _color(name)})


    def fillcolor(self, name=_UNSET):
        if name is _UNSET:
            return self._state["fillColor"]
        self._emit({"type": "fillcolor", "color": _color(name)})


    def shape(self, name=None):
        if name is None:
            return self._state["shape"]
        if not isinstance(name, str) or name not in _SHAPES:
            raise TurtleGraphicsError(f"There is no shape named {name!r}")
        self._emit({"type": "shape", "shape": name})


    def shapesize(self, stretch_wid=None, stretch_len=None, outline=None):
        if stretch_wid is stretch_len is outline is None:
            return (self._state["stretchWidth"], self._state["stretchLength"], self._state["shapeOutline"])
        width = self._state["stretchWidth"] if stretch_wid is None else _number("shapesize", "stretch_wid", stretch_wid)
        if stretch_len is None:
            length = self._state["stretchLength"] if stretch_wid is None else width
        else:
            length = _number("shapesize", "stretch_len", stretch_len)
        border = self._state["shapeOutline"] if outline is None else _number("shapesize", "outline", outline)
        if width <= 0 or length <= 0:
            raise TurtleGraphicsError("shapesize() stretch factors must be positive")
        if border < 0:
            raise TurtleGraphicsError("shapesize() outline must not be negative")
        self._emit({"type": "shapesize", "stretchWidth": width, "stretchLength": length, "outline": border})


    def pensize(self, width=None):
        if width is None:
            return self._state["penWidth"]
        value = _number("pensize", "width", width)
        if value < 0:
            raise ValueError("pensize() argument 'width' must not be negative")
        self._emit({"type": "pensize", "width": value})


    def penup(self):
        self._emit({"type": "penup"})


    def pendown(self):
        self._emit({"type": "pendown"})


    def isdown(self):
        return self._state["penDown"]


    def home(self):
        self._emit({"type": "home"})


    def clear(self):
        self._emit({"type": "clear"})


    def hideturtle(self):
        self._emit({"type": "hideturtle"})


    def showturtle(self):
        self._emit({"type": "showturtle"})


    def isvisible(self):
        return self._state["visible"]


    def begin_fill(self):
        self._emit({"type": "begin_fill"})


    def end_fill(self):
        if self.filling():
            self._emit({"type": "end_fill"})


    def filling(self):
        return self._state["filling"]


    def dot(self, size=None, color=None):
        if isinstance(size, str) and color is None:
            color, size = size, None
        diameter = max(self.pensize() + 4, 2 * self.pensize()) if size is None else _number("dot", "size", size)
        if diameter < 0:
            raise ValueError("dot() size must not be negative")
        ink = self.pencolor() if color is None else _color(color)
        self._emit({"type": "dot", "size": diameter, "color": ink})


    def write(self, arg, move=False, align="left", font=("Arial", 8, "normal")):
        if move:
            raise NotImplementedError("write(move=True) requires font metrics and is not supported; use goto() to move explicitly")
        if align not in ("left", "center", "right"):
            raise ValueError("write() align must be left, center or right")
        if not isinstance(font, (tuple, list)) or len(font) != 3:
            raise TypeError("write() font must be (family, size, style)")
        family, size, style = font
        if not isinstance(family, str) or not family.strip() or len(family) > 200:
            raise ValueError("write() invalid font family")
        size = _number("write", "font size", size)
        if size <= 0 or not isinstance(style, str) or not set(style.split()) <= {"normal", "bold", "italic"}:
            raise ValueError("write() invalid font size or style")
        text = str(arg)
        if len(text) > 65536:
            raise ValueError("write() text exceeds 65536 characters")
        self._emit({"type": "write", "text": text, "align": align, "family": family, "size": size,
               "bold": "bold" in style.split(), "italic": "italic" in style.split()})


    def speed(self, speed=None):
        if speed is None:
            return self._speed
        names = {"fastest": 0, "fast": 10, "normal": 6, "slow": 3, "slowest": 1}
        if isinstance(speed, str) and speed in names:
            value = names[speed]
        else:
            number = _number("speed", "speed", speed)
            value = int(round(number)) if 0.5 < number < 10.5 else 0
        self._emit({"type": "speed", "speed": value})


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


_default = object.__new__(Turtle)
_default._initialize(0)
# The traditional module functions always address the implicit turtle.
for _name in __all__:
    if _name in {"Turtle", "bgcolor", "Vec2D", "TurtleGraphicsError", "done", "mainloop"}:
        continue
    globals()[_name] = getattr(_default, _name)


def bgcolor(color=_UNSET):
    """Read or set the shared canvas background; does not create a turtle."""
    global _background
    if color is _UNSET:
        return _background
    value = _color(color)
    if not value:
        raise TurtleGraphicsError("bgcolor() requires a non-empty color")
    def apply(command):
        global _background
        _background = command["color"]
    _emit({"type": "bgcolor", "color": value}, apply)


def done():
    """Accepted for compatibility; the drawing stays visible after the program ends."""


mainloop = done
