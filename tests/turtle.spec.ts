import { expect, test, type Page } from '@playwright/test';

async function openTurtleExercise(page: Page) {
  await page.goto('/tests/fixtures/playground.html');
  await expect(page.getByRole('button', { name: 'Poprzednie zadanie' })).toBeDisabled();
  await page.getByRole('button', { name: 'Następne zadanie' }).click();
  await expect(page.getByRole('heading', { name: 'Narysuj kwadrat', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Ćwiczenia w tej lekcji', exact: true }).click();
  await expect(page.locator('.lesson-contents-list').getByRole('button', { name: 'Narysuj kwadrat', exact: true })).toHaveAttribute('aria-current', 'step');
  await page.getByRole('button', { name: 'Twoje zadanie', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Następne zadanie' })).toBeDisabled();
}

async function run(page: Page, code: string) {
  await page.getByRole('textbox', { name: 'Edytor kodu Python' }).fill(code);
  await page.getByRole('button', { name: 'Uruchom', exact: true }).click();
}

/** Darkest-channel colour around a logical Turtle point (y up, origin in the centre). */
async function pixelAt(page: Page, x: number, y: number, radius = 2) {
  return page.getByTestId('turtle-canvas').evaluate((element, [logicalX, logicalY, radius]) => {
    const canvas = element as HTMLCanvasElement;
    const scale = canvas.width / 400;
    const px = Math.round((logicalX! + 200) * scale);
    const py = Math.round((200 - logicalY!) * scale);
    const data = canvas.getContext('2d')!.getImageData(px - radius!, py - radius!, radius! * 2 + 1, radius! * 2 + 1).data;
    let best = [255, 255, 255];
    for (let i = 0; i < data.length; i += 4) {
      const pixel = [data[i]!, data[i + 1]!, data[i + 2]!];
      if (pixel[0]! + pixel[1]! + pixel[2]! < best[0]! + best[1]! + best[2]!) best = pixel;
    }
    return best;
  }, [x, y, radius]);
}

const isInk = ([r, g, b]: number[]) => r! + g! + b! < 600;
const isPaper = ([r, g, b]: number[]) => r! + g! + b! > 750;

test('draws independent turtle cursors over a shared background without an extra implicit cursor', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, `
import turtle
assert bgcolor() == "white"
bgcolor("lightblue")
a = turtle.Turtle(shape="square")
b = Turtle(shape="circle")
a.speed(0)
b.speed(0)
a.color("red")
b.color("blue")
a.penup()
b.penup()
a.goto(-70, 50)
b.goto(70, 50)
a.shapesize(2)
b.shapesize(2)
assert a.pos() == (-70, 50) and b.pos() == (70, 50)
assert a.color() == ("red", "red") and b.color() == ("blue", "blue")
print("ready")
`);
  await expect(page.getByTestId('stdout')).toHaveText('ready\n');
  await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
  const background = await pixelAt(page, 0, 0, 0);
  expect(background).toEqual([173, 216, 230]);
  expect(await hasRedNear(page, -70, 50)).toBe(true);
  const blue = await pixelAt(page, 70, 50, 0);
  expect(blue[2]).toBeGreaterThan(220);
  expect(blue[0]).toBeLessThan(30);
  await page.screenshot({ path: 'test-results/turtle-multiple-background.png', fullPage: true });
  await run(page, 'assert bgcolor() == "white"\nforward(20)\nprint("fresh")');
  await expect(page.getByTestId('stdout')).toHaveText('fresh\n');
  await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
  expect(isPaper(await pixelAt(page, -70, 50))).toBe(true);
});

test('clear removes only its turtle’s drawing and leaves another turtle’s fill intact', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, `
a = Turtle(visible=False)
b = Turtle(visible=False)
a.speed(0)
b.speed(0)
a.color("blue")
a.forward(150)
b.color("red")
b.begin_fill()
b.forward(80)
b.left(90)
b.forward(80)
a.clear()
assert b.filling()
b.left(90)
b.forward(80)
b.end_fill()
print("ready")
`);
  await expect(page.getByTestId('stdout')).toHaveText('ready\n');
  await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
  expect(await hasRedNear(page, 40, 40)).toBe(true);
  expect(isPaper(await pixelAt(page, 130, 0))).toBe(true);
});

test('animates each turtle at its own speed and applies background changes in command order', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, `
a = Turtle(visible=False)
b = Turtle(visible=False)
a.speed(0)
b.speed(1)
a.color("red")
b.color("blue")
a.forward(100)
b.left(90)
b.forward(100)
bgcolor("lightblue")
print(input("Dalej: "))
a.forward(50)
print("done")
`);
  await expect(page.getByRole('status')).toHaveText('Żółw rysuje…');
  await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
  expect(await hasRedNear(page, 50, 0)).toBe(true);
  expect(isPaper(await pixelAt(page, -100, -100))).toBe(true);
  const input = page.getByRole('textbox', { name: 'Twoja odpowiedź', exact: true });
  await expect(input).toHaveCount(0);
  await page.getByRole('button', { name: 'Pomiń animację', exact: true }).click();
  await expect(input).toBeVisible();
  await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
  expect(await pixelAt(page, -100, -100, 0)).toEqual([173, 216, 230]);
  await input.fill('tak');
  await input.press('Enter');
  await expect(page.getByTestId('stdout')).toContainText('done\n');
});

test('code controls drawing speed without a slider and each run starts at the default', async ({ page }) => {
  await openTurtleExercise(page);
  await expect(page.getByRole('slider')).toHaveCount(0);
  await run(page, 'assert speed() == 5\nspeed("slowest")\nforward(100)\nspeed(0)\nforward(100)\nassert speed() == 0\nhideturtle()\nprint("instant tail")');
  await expect(page.getByRole('status')).toHaveText('Żółw rysuje…');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '0');
  await expect(page.getByTestId('stdout')).toHaveText('instant tail\n');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '2');
  await run(page, 'assert speed() == 5\nforward(100)\nprint("fresh")');
  await expect(page.getByRole('status')).toHaveText('Żółw rysuje…');
  await expect(page.getByTestId('stdout')).toHaveText('fresh\n');
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
});

test('program speed after input restores animation and skip overrides later speed commands', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'speed(0)\nforward(10)\ninput("Dalej: ")\nassert speed() == 0\nspeed(1)\nforward(100)\ninput("Jeszcze: ")\nspeed(1)\nforward(100)\nprint("done")');
  const input = page.getByRole('textbox', { name: 'Twoja odpowiedź', exact: true });
  await expect(input).toBeVisible();
  await input.fill('tak');
  await input.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Żółw rysuje…');
  await expect(input).toHaveCount(0);
  await page.getByRole('button', { name: 'Pomiń animację', exact: true }).click();
  await expect(input).toBeVisible();
  await input.fill('tak');
  await input.press('Enter');
  await expect(page.getByTestId('stdout')).toContainText('done\n');
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
});

test('fills polygons and circles, draws dots and readable text, and clears all drawing kinds', async ({page}) => {
  await openTurtleExercise(page); await run(page, 'speed(10)\n' + 'color("black","red")\nbegin_fill()\nfor _ in range(4):\n    forward(80)\n    left(90)\nassert filling()\nend_fill()\nassert not filling()\npenup()\ngoto(-100,0)\nfillcolor("blue")\nbegin_fill()\ncircle(30)\nend_fill()\ngoto(-100,-100)\ndot(30,"green")\ngoto(0,-100)\nwrite("Żółw",font=("Arial",20,"bold"))\nhideturtle()');
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
  await page.waitForFunction(() => new Promise(resolve=>requestAnimationFrame(()=>resolve(true))));
  expect(await hasRedNear(page,40,40)).toBe(true);
  const blue=await pixelAt(page,-100,30,0); expect(blue[2]).toBeGreaterThan(200); expect(blue[0]).toBeLessThan(30);
  const green=await pixelAt(page,-100,-100,0); expect(green[1]).toBeGreaterThan(80); expect(green[0]).toBeLessThan(30);
  const textInk=await page.getByTestId('turtle-canvas').evaluate(element=>{
    const c=element as HTMLCanvasElement, s=c.width/400;
    const data=c.getContext('2d')!.getImageData(Math.round(200*s),Math.round(265*s),Math.round(100*s),Math.round(35*s)).data;
    let count=0; for(let i=0;i<data.length;i+=4) if(data[i]!+data[i+1]!+data[i+2]!<500) count++;
    return count;
  });
  expect(textInk).toBeGreaterThan(10);
  await page.screenshot({path:'test-results/turtle-fills-text.png',fullPage:true});
  await run(page,'speed(10)\n' + 'begin_fill()\nforward(10)\nclear()\nassert not filling()\nend_fill()\nhideturtle()');
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments','0');
});

test('reveals fill only after end_fill reaches the animation queue', async ({page})=>{
  await openTurtleExercise(page); await run(page,'speed(1)\n' + 'color("black","red")\nbegin_fill()\nfor _ in range(4):\n    forward(100)\n    left(90)\nassert filling()\nend_fill()\nhideturtle()');
  await expect(page.getByRole('status')).toHaveText('Żółw rysuje…');
  expect(isPaper(await pixelAt(page,50,50))).toBe(true);
  await page.getByRole('button',{name:'Pomiń animację',exact:true}).click();
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
  await page.waitForFunction(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(true))));
  expect(await hasRedNear(page,50,50)).toBe(true);
});

/** A border can share the sample with its fill. Look for red pixels instead
 * of selecting the darkest pixel, which can pick the neighboring blue fill. */
async function hasRedNear(page: Page, x: number, y: number) {
  return page.getByTestId('turtle-canvas').evaluate((element, [x, y]) => {
    const canvas = element as HTMLCanvasElement;
    const scale = canvas.width / 400;
    const pixels = canvas.getContext('2d')!.getImageData(Math.round((x! + 200) * scale) - 2, Math.round((200 - y!) * scale) - 2, 5, 5).data;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index]! > pixels[index + 1]! + 50 && pixels[index]! > pixels[index + 2]! + 50) return true;
    }
    return false;
  }, [x, y]);
}

for (const [shape, inside, outside] of [
  ['classic', [-10, 0], [8, 0]], ['arrow', [8, 0], [-8, 0]], ['turtle', [0, 0], [-24, 0]],
  ['circle', [12, 0], [26, 0]], ['square', [12, 12], [26, 12]], ['triangle', [12, 0], [-18, 0]],
] as const) {
  test(`renders the builtin ${shape} cursor with its own fill`, async ({ page }) => {
    await openTurtleExercise(page);
    await run(page, `shape("${shape}")\nshapesize(2)\ncolor("black","green")\nassert shape() == "${shape}"\nprint("ready")`);
    await expect(page.getByTestId('stdout')).toHaveText('ready\n');
    await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
    const [red, green, blue] = await pixelAt(page, inside[0], inside[1]);
    expect(red).toBeLessThan(30); expect(green).toBeGreaterThan(80); expect(blue).toBeLessThan(30);
    expect(isPaper(await pixelAt(page, outside[0], outside[1]))).toBe(true);
    if (shape === 'turtle') await page.screenshot({ path: 'test-results/turtle-shaped-cursor.png', fullPage: true });
  });
}

test('scales and rotates the cursor while keeping outline, fill and drawn lines separate', async ({ page }) => {
  await openTurtleExercise(page);
  const setup = 'shape("square")\nshapesize(2,3,3)\ncolor("red","blue")\npenup()\ngoto(-100,-100)\npendown()\nforward(100)\npenup()\nhome()';
  await run(page, 'speed(10)\n' + `${setup}\nprint("ready")`);
  await expect(page.getByTestId('stdout')).toHaveText('ready\n');
  await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
  const center = await pixelAt(page, 0, 0);
  expect(center[2]).toBeGreaterThan(200); expect(center[0]).toBeLessThan(30);
  expect(await hasRedNear(page, 30, 0)).toBe(true);
  expect(await hasRedNear(page, -50, -100)).toBe(true);
  expect(isPaper(await pixelAt(page, 0, 27))).toBe(true);
  await run(page, 'speed(10)\n' + `${setup}\nsetheading(90)\nprint("rotated")`);
  await expect(page.getByTestId('stdout')).toHaveText('rotated\n');
  await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
  const rotated = await pixelAt(page, 0, 25, 0);
  expect(rotated[2]).toBeGreaterThan(200); expect(rotated[0]).toBeLessThan(30);
  expect(isPaper(await pixelAt(page, 27, 0))).toBe(true);
  await run(page, 'speed(10)\n' + 'assert shape() == "classic"\nassert shapesize() == (1,1,1) and color() == ("black","black")\nshape("square")\nshapesize(3)\nfillcolor("")\nprint("transparent")');
  await expect(page.getByTestId('stdout')).toHaveText('transparent\n');
  await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
  expect(isPaper(await pixelAt(page, 0, 0))).toBe(true);
  expect(isInk(await pixelAt(page, 30, 0))).toBe(true);
});

test('acceptance: the starter loop draws a square on the canvas', async ({ page }) => {
  await openTurtleExercise(page);
  await expect(page.getByRole('img', { name: 'Rysunek żółwia' })).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveText('for i in range(4):    forward(100)    left(90)');
  await page.getByRole('button', { name: 'Uruchom', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '4');
  await page.waitForFunction(() => new Promise((resolve) => requestAnimationFrame(() => resolve(true))));
  for (const [x, y] of [[50, 0], [100, 50], [50, 100], [0, 50]] as const) expect(isInk(await pixelAt(page, x, y))).toBe(true);
  expect(isPaper(await pixelAt(page, 50, 50))).toBe(true);
  expect(isPaper(await pixelAt(page, -50, -50))).toBe(true);
  await page.screenshot({ path: 'test-results/turtle-desktop.png', fullPage: true });
});

test('supports pen, colour, goto, circle and import styles', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'speed(10)\n' + [
    'import turtle',
    'from turtle import penup, pendown',
    'penup()', 'goto(-150, 150)', 'pendown()',
    'color("red")', 'pensize(6)', 'forward(100)',
    'penup()', 'home()', 'pendown()',
    'turtle.color("blue")', 'turtle.circle(50)',
    'hideturtle()',
  ].join('\n'));
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '2');
  await page.waitForFunction(() => new Promise((resolve) => requestAnimationFrame(() => resolve(true))));
  const [r, g, b] = await pixelAt(page, -100, 150);
  expect(r).toBeGreaterThan(200);
  expect(g! + b!).toBeLessThan(120);
  const top = await pixelAt(page, 0, 100);
  expect(top[2]).toBeGreaterThan(150);
  expect(top[0]).toBeLessThan(100);
  expect(isPaper(await pixelAt(page, -175, 150))).toBe(true);
});

test('supports coordinate pairs, position aliases, polygon steps and zero-radius turns', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'speed(10)\n' + [
    'import turtle', 'from turtle import setpos, setposition',
    'penup()', 'goto((10,20))', 'setpos([20,30])', 'setposition(x=0, y=0)', 'pendown()',
    'setheading(to_angle=0)', 'turtle.circle(radius=50, steps=4)',
    'penup()', 'goto((100,-100))', 'pendown()', 'circle(0, 90)', 'forward(50)', 'hideturtle()',
  ].join('\n'));
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '5');
  await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
  expect(isInk(await pixelAt(page, 25, 25))).toBe(true);
  expect(isPaper(await pixelAt(page, 35, 15))).toBe(true);
  expect(isInk(await pixelAt(page, 100, -75))).toBe(true);
  expect(isPaper(await pixelAt(page, 125, -100))).toBe(true);
});

test('rejects invalid polygon steps before drawing and recovers on the next run', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'speed(10)\n' + 'circle(50, steps=0)');
  await expect(page.getByTestId('python-error')).toContainText("'steps' must be positive");
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '0');
  await run(page, 'speed(10)\n' + 'circle(50, 180, 3)');
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '3');
});

test('reads shared Turtle state and uses axis coordinates in a drawing loop', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'speed(10)\n' + [
    'import turtle', 'from turtle import setx, sety, pos, xcor, ycor, heading, distance, towards',
    'assert pos() == (0,0)', 'assert turtle.isdown() and turtle.isvisible()',
    'turtle.pencolor("blue")', 'turtle.width(4)', 'turtle.goto(20,30)', 'turtle.setheading(90)',
    'setx(50)', 'sety(-40)', 'assert xcor() == 50 and heading() == 90',
    'while ycor() < 0:', '    turtle.forward(10)',
    'assert pos() == (50,0)', 'assert distance((80,40)) == 50', 'assert towards(50,50) == 90',
    'assert turtle.pensize() == 4 and turtle.pencolor() == "blue"',
    'saved=pos()', 'turtle.penup()', 'turtle.hideturtle()', 'turtle.home()',
    'assert saved == (50,0) and pos() == (0,0) and heading() == 0',
    'assert not turtle.isdown() and not turtle.isvisible()', 'print("getters ok")',
  ].join('\n'));
  await expect(page.getByTestId('stdout')).toHaveText('getters ok\n');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '7');
  await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
  expect(isInk(await pixelAt(page, 50, -20))).toBe(true);
  // A new execution must not inherit position, style, pen or visibility.
  await run(page, 'speed(10)\n' + 'assert pos() == (0,0) and heading() == 0\nassert pencolor() == "black" and pensize() == 1\nassert isdown() and isvisible()\nprint("fresh")');
  await expect(page.getByTestId('stdout')).toHaveText('fresh\n');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '0');
});

test('state queries use issued commands while the slow animation is still catching up', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'speed(1)\n' + 'forward(100)\nassert pos() == (100,0)\nsetheading(towards(100,100))\nassert heading() == 90\nsety(100)\nassert pos() == (100,100)\nprint("logical-ready")');
  await expect(page.getByRole('status')).toHaveText('Żółw rysuje…');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '0');
  await expect(page.getByTestId('stdout')).toHaveText('logical-ready\n');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '2');
});

test('clear erases earlier lines and each run starts a fresh drawing', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'speed(10)\n' + 'forward(100)\nclear()\nleft(90)\nforward(50)');
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '1');
  await run(page, 'speed(10)\n' + 'print("bez rysowania")');
  await expect(page.getByTestId('stdout')).toHaveText('bez rysowania\n');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '0');
});

test('invalid Turtle arguments show readable Python errors', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'forward(50)\ncolor("nieznany")');
  await expect(page.getByTestId('python-error')).toContainText('bad color string');
  await expect(page.getByTestId('python-error')).toContainText('main.py", line 2');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '1');
  await run(page, 'forward("sto")');
  await expect(page.getByTestId('python-error')).toContainText('must be a number');
});

test('the turtle draws gradually and the console waits for it', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'speed(1)\n' + 'print("start")\nforward(120)\nprint("koniec")');
  await expect(page.getByTestId('stdout')).toHaveText('start\n');
  await expect(page.getByRole('status')).toHaveText('Żółw rysuje…');
  await expect(page.getByRole('button', { name: 'Uruchom', exact: true })).toBeDisabled();
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '0');
  await expect(page.getByTestId('stdout')).toHaveText('start\nkoniec\n', { timeout: 10_000 });
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '1');
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
  await expect(page.getByRole('button', { name: 'Pomiń animację' })).toBeDisabled();
});

test('Skip animation jumps to the finished drawing and output', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'speed(1)\n' + 'forward(150)\nleft(90)\nforward(150)\nprint("gotowe")');
  await expect(page.getByRole('status')).toHaveText('Żółw rysuje…');
  await page.getByRole('button', { name: 'Pomiń animację' }).click();
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '2');
  await expect(page.getByTestId('stdout')).toHaveText('gotowe\n');
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
});

test('Stop ends the drawing and clears the turtle screen', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'speed(1)\n' + 'for i in range(4):\n    forward(100)\n    left(90)\nprint("koniec")');
  await expect(page.getByRole('status')).toHaveText('Żółw rysuje…');
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Zatrzymaj' }).click();
  await expect(page.getByRole('status')).toContainText('Program zatrzymany.');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '0');
  await page.waitForFunction(() => new Promise((resolve) => requestAnimationFrame(() => resolve(true))));
  expect(isPaper(await pixelAt(page, 50, 0))).toBe(true);
  await expect(page.getByTestId('stdout')).toHaveCount(0);
  await run(page, 'speed(10)\n' + 'forward(10)');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '1');
});

test('Stop interrupts an endless Turtle loop', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'while True:\n    forward(10)\n    left(10)');
  await expect(page.getByRole('status')).toHaveText('Żółw rysuje…');
  await page.getByRole('button', { name: 'Zatrzymaj' }).click();
  await expect(page.getByRole('status')).toContainText('Program zatrzymany.');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '0');
  await expect(page.getByRole('button', { name: 'Uruchom', exact: true })).toBeEnabled();
});


test('Turtle stays out of console exercises and switching keeps each exercise code', async ({ page }) => {
  await openTurtleExercise(page);
  await page.getByRole('textbox').fill('forward(20)');
  await page.getByRole('button', { name: 'Poprzednie zadanie' }).click();
  await page.getByRole('button', { name: 'Ćwiczenia w tej lekcji', exact: true }).click();
  await expect(page.locator('.lesson-contents-list').getByRole('button', { name: 'Pierwszy program', exact: true })).toHaveAttribute('aria-current', 'step');
  await page.getByRole('button', { name: 'Twoje zadanie', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Rysunek żółwia' })).toHaveCount(0);
  await expect(page.getByRole('textbox')).toHaveText('print("Hello!")');
  await run(page, 'forward(20)');
  await expect(page.getByTestId('python-error')).toContainText('NameError');
  await page.getByRole('button', { name: 'Następne zadanie' }).click();
  await expect(page.getByTestId('python-error')).toHaveCount(0);
  await expect(page.getByRole('textbox')).toHaveText('forward(20)');
});

test('Turtle layout fits laptop, tablet and phone widths', async ({ page }) => {
  await openTurtleExercise(page);
  const canvasBox = await page.getByTestId('turtle-canvas').boundingBox();
  const consoleBox = await page.getByRole('region', { name: 'Konsola' }).boundingBox();
  expect(canvasBox!.width).toBeGreaterThan(200);
  expect(Math.abs(canvasBox!.width - canvasBox!.height)).toBeLessThanOrEqual(1);
  expect(consoleBox!.y).toBeGreaterThan(canvasBox!.y + canvasBox!.height);
  expect(consoleBox!.y + consoleBox!.height).toBeLessThan(768);
  for (const [width, height] of [[900, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const box = await page.getByTestId('turtle-canvas').boundingBox();
    const viewport = await page.locator('.turtle-viewport').boundingBox();
    expect(box!.width).toBeCloseTo(Math.min(viewport!.width, viewport!.height), 0);
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(Math.abs(box!.width - box!.height)).toBeLessThanOrEqual(1);
  }
  await run(page, 'for i in range(4):\n    forward(100)\n    left(90)');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '4');
  await page.screenshot({ path: 'test-results/turtle-mobile.png', fullPage: true });
});

test('input follows preceding drawing and skip reveals its form', async ({ page }) => {
  await openTurtleExercise(page);
  await run(page, 'speed(1)\n' + 'forward(200)\nprint(input("Dalej: "))\nleft(90)\nforward(10)');
  const answer = page.getByRole('textbox', { name: 'Twoja odpowiedź', exact: true });
  await expect(page.getByRole('status')).toHaveText('Żółw rysuje…');
  await expect(answer).toHaveCount(0);
  await page.getByRole('button', { name: 'Pomiń animację', exact: true }).click();
  await expect(answer).toBeFocused();
  await expect(page.getByTestId('stdout')).toHaveText('Dalej: ');
  await answer.fill('tak');
  await answer.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Program zakończony');
  await expect(page.getByTestId('turtle-canvas')).toHaveAttribute('data-segments', '2');
});
