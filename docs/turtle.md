# Turtle — Milestone 2

Edukacyjna warstwa zgodności z `turtle` działająca w przeglądarce. Nie jest to pełna biblioteka standardowa Pythona. Obejmuje podzbiór poleceń z sekcji 12 [specyfikacji](product-spec.md).

## Obsługiwane polecenia

| Polecenie | Działanie | Aliasy |
| --- | --- | --- |
| `forward(distance)` | idź do przodu | `fd` |
| `backward(distance)` | idź do tyłu | `back`, `bk` |
| `left(angle)` | obróć w lewo o kąt w stopniach | `lt` |
| `right(angle)` | obróć w prawo | `rt` |
| `goto(x, y=None)` | przejdź do punktu; przyjmuje też parę, np. `goto((20, 30))`; rysuje, jeśli pisak jest opuszczony | `setpos`, `setposition` |
| `setx(x)` / `sety(y)` | zmień jedną współrzędną, zachowując drugą i kierunek; rysuje z opuszczonym pisakiem | |
| `setheading(to_angle)` | ustaw kierunek: 0 = w prawo, 90 = w górę; zachowano starszy argument nazwany `angle` | `seth` |
| `circle(radius, extent=None, steps=None)` | okrąg lub łuk; domyślny wycinek to 360°. `steps` rysuje wielokąt wpisany w okrąg. Ujemny promień odwraca kierunek | |
| `penup()` / `pendown()` | podnieś / opuść pisak | `pu`, `up` / `pd`, `down` |
| `color()` / `color(name)` / `color(pen, fill)` | odczytaj parę kolorów, ustaw oba jednym kolorem albo ustaw je osobno | |
| `pencolor(name)` / `pencolor()` | ustaw lub odczytaj kolor linii i obrysu żółwia | |
| `fillcolor(name)` / `fillcolor()` | ustaw lub odczytaj kolor wnętrza żółwia | |
| `begin_fill()` / `end_fill()` / `filling()` | rozpocznij ścieżkę wypełnienia, zakończ i wypełnij, odczytaj stan | |
| `dot(size=None, color=None)` | punkt bez przesuwania żółwia; działa również `dot("red")` | |
| `write(arg, move=False, align="left", font=("Arial", 8, "normal"))` | napis w kolorze pisaka | |
| `shape(name=None)` | wybierz lub odczytaj kształt: `classic`, `arrow`, `turtle`, `circle`, `square`, `triangle` | |
| `shapesize(stretch_wid=None, stretch_len=None, outline=None)` | ustaw rozciągnięcie w poprzek i wzdłuż kierunku oraz grubość obrysu; bez argumentów zwraca trójkę | `turtlesize` |
| `pensize(width=None)` | ustaw grubość linii lub odczytaj ją bez argumentu | `width` |
| `home()` | wróć do `(0, 0)` i ustaw kierunek 0; rysuje, jeśli pisak jest opuszczony | |
| `clear()` | usuń rysunek, nie przesuwając żółwia | |
| `hideturtle()` / `showturtle()` | ukryj / pokaż żółwia | `ht` / `st` |
| `position()` | odczytaj pozycję jako niezmienny wektor `Vec2D`, zgodny z parą `(x, y)` | `pos` |
| `xcor()` / `ycor()` | odczytaj jedną współrzędną | |
| `heading()` | odczytaj kierunek w stopniach, w zakresie 0–360 | |
| `distance(x, y=None)` | odległość od bieżącej pozycji do współrzędnych lub pary | |
| `towards(x, y=None)` | bezwzględny kierunek do współrzędnych lub pary; nie obraca żółwia | |
| `isdown()` / `isvisible()` | sprawdź, czy pisak jest opuszczony / żółw jest widoczny | |
| `speed(speed=None)` | ustaw tempo 0–10 lub odczytaj logiczne tempo programu; 0 wyłącza animację | |
| `bgcolor(color)` / `bgcolor()` | ustaw lub odczytaj wspólny kolor tła | |
| `Turtle(shape="turtle", *, visible=True)` | utwórz niezależnego żółwia na wspólnym płótnie | |
| `done()`, `mainloop()` | akceptowane dla zgodności; widok pozostaje otwarty bez pętli Tk | |

W ćwiczeniach typu `python-turtle` funkcje są dostępne bez importu, jak po `from turtle import *`. Działają także `import turtle` z `turtle.forward(100)` oraz `from turtle import forward`.

Błędne argumenty zgłaszają zwykłe wyjątki Pythona z numerem linii w `main.py`: `TypeError` dla wartości niebędącej liczbą, `ValueError` dla nieskończoności lub ujemnej grubości i `TurtleGraphicsError: bad color string` dla nieznanego koloru.

`steps` wymaga dodatniej liczby całkowitej (bez wartości logicznych). Nieprawidłowy parametr jest odrzucany przed rysowaniem. Jest to świadomie ściślejsza walidacja niż w niektórych brzegowych wywołaniach CPythona. Argumenty można przekazywać pozycyjnie lub nazwami, np. `circle(radius=50, steps=4)` i `setheading(to_angle=90)`.

## Odczyt stanu w programie

Stan logiczny zmienia się przy wydawaniu poleceń, więc można korzystać z niego w pętlach i obliczeniach. Gettery nie czekają na animację i nie zużywają limitu poleceń rysowania:

```python
setheading(90)
while ycor() < 100:
    forward(10)

start = pos()
setx(50)
assert start == (0, 100)  # zapisana pozycja nie zmienia się razem z żółwiem
goto(start)
print(distance(30, 140))  # 50.0
```

`position()` zwraca `Vec2D`: można odczytać współrzędne przez indeksy, rozpakować parę, dodać lub odjąć wektory, pomnożyć przez liczbę, wyznaczyć długość przez `abs()` i obrócić przez `rotate()`. `distance()` i `towards()` akceptują również pozycję zapisaną przez `pos()`. `TurtleGraphicsError` można importować i przechwytywać przy błędnym kolorze.

`clear()` zachowuje pozycję, kierunek, ustawienia pisaka i widoczność. `home()` zmienia pozycję i kierunek; zachowuje ustawienia pisaka i widoczność. Każde uruchomienie ćwiczenia zaczyna od nowego stanu.

## Kształt i kolory żółwia

```python
shape("turtle")
color("black", "green")  # czarny obrys i linia, zielone wnętrze
shapesize(2, 3, 2)       # 2× w poprzek, 3× wzdłuż kierunku, obrys 2
forward(100)
fillcolor("yellow")      # zmienia wnętrze, zachowuje kolor linii
print(shape(), shapesize(), color())
```

Domyślny kształt to `turtle`, oba kolory to czarny, a rozmiar i obrys to `(1, 1, 1)`. Domyślny kształt aplikacji różni się od `classic` w standardowym Pythonie; można nadal wybrać go przez `shape("classic")` lub `Turtle(shape="classic")`. Wielokąty sześciu kształtów odpowiadają standardowym kształtom CPythona. Obracają się razem z kierunkiem żółwia.

`shapesize(2)` ustawia oba rozciągnięcia na 2; `shapesize(stretch_len=3)` zmienia tylko długość, a `shapesize(outline=4)` tylko obrys. Grubość obrysu jest niezależna od grubości rysowanej linii (`pensize`). Rozciągnięcia muszą być dodatnie, obrys nieujemny, a wszystkie wartości skończone. Transformacje `resizemode`, pochylenie i rejestracja własnych kształtów nie są jeszcze obsługiwane.

Kolory przyjmują nazwy CSS oraz `#RGB` i `#RRGGBB`. Pusty tekst oznacza brak wypełnienia lub obrysu; `pencolor("")` sprawia również, że kolejne linie są niewidoczne. `color("red")` zmienia oba kolory, `pencolor("red")` tylko linię i obrys, a `fillcolor("red")` tylko wnętrze. Odczyty nie zmieniają rysunku ani limitu poleceń. Błędne argumenty są odrzucane przed zmianą któregokolwiek ustawienia.

`clear()` i `home()` zachowują kształt, kolory oraz rozmiar. Nowe uruchomienie przywraca domyślny wygląd.

## Tło i wiele żółwi

```python
from turtle import Turtle, bgcolor

bgcolor("lightblue")
ala = Turtle(shape="turtle")
ola = Turtle(shape="square")
ala.color("red")
ola.color("blue")
ala.speed(3)
ola.speed(8)

for _ in range(4):
    ala.forward(80)
    ala.left(90)
    ola.forward(50)
    ola.right(90)
```

Każdy obiekt ma własną pozycję, kierunek, pisak, kolory, kształt, widoczność, wypełnienie i tempo (początkowo 5). Udostępnia opisane wyżej polecenia żółwia i ich aliasy, np. `ala.fd(50)`, `ola.pos()`, `ala.write("Ala")`. `distance()` i `towards()` przyjmują też innego żółwia, np. `ala.distance(ola)`.

Zwykłe funkcje, np. `forward(100)`, nadal sterują osobnym, domyślnym żółwiem. Same obiekty `Turtle()` i `bgcolor()` nie dodają nieużywanego domyślnego kursora. Wszystkie polecenia są odtwarzane kolejno zgodnie z programem; żółwie nie ruszają się jednocześnie.

`ala.clear()` usuwa tylko linie, wypełnienia, punkty i napisy Ali; zachowuje pozostałe żółwie oraz tło. Zwykłe `clear()` dotyczy domyślnego żółwia. Każdy może niezależnie rozpocząć i zakończyć wypełnienie.

`bgcolor()` bez argumentu zwraca kolor tła, początkowo `"white"`. Ustawienie przyjmuje nazwy CSS oraz `#RGB` i `#RRGGBB`; pusty kolor jest odrzucany. Zmiana tła obowiązuje po wcześniejszych poleceniach animacji, nie usuwa rysunków ani nie zmienia ustawień żółwi. Każde uruchomienie przywraca białe tło i usuwa wcześniejsze obiekty. Tworzenie obiektu i ustawienie tła zużywają po jednym poleceniu ze wspólnego limitu 50 000; odczyty go nie zużywają.

Konstruktor obsługuje kształt i nazwany argument `visible`. Bufor cofania (`undobuffersize`), `clone()`, klasa `Screen()` i zdarzenia nie są częścią tej implementacji.

## Wypełnienia, punkty i napisy

```python
color("black", "yellow")
begin_fill()
for _ in range(4):
    forward(80)
    left(90)
end_fill()
dot(12, "red")
write("Start", align="center", font=("Arial", 14, "bold"))
```

Wypełnienie pojawia się po dojściu animacji do `end_fill()`, w kolorze obowiązującym w tej chwili. Zachowuje obrys i obsługuje łuki. Ścieżka uwzględnia ruchy z podniesionym pisakiem, choć te ruchy nie rysują linii. Ponowne `begin_fill()` rozpoczyna ścieżkę od nowa; `clear()` anuluje aktywne wypełnienie. `end_fill()` bez aktywnej ścieżki niczego nie zmienia. Przecięcia ścieżki używają reguły nonzero Canvas; szczegóły figur samoprzecinających mogą różnić się od Tk.

Punkt używa koloru pisaka lub podanego koloru i nie zmienia ustawień pisaka. Domyślna średnica to większa z wartości `pensize()+4` oraz `2*pensize()`. Punkty i napisy działają również przy podniesionym pisaku i są usuwane przez `clear()`.

`write()` przyjmuje dowolną wartość zamienianą na tekst, polskie znaki i nowe wiersze. Obsługuje wyrównanie `left`, `center`, `right`, rodzinę fontu, dodatni rozmiar w punktach oraz styl `normal`, `bold`, `italic` lub `bold italic`. Wymiary tekstu zależą od fontów przeglądarki; nie gwarantujemy identycznych pikseli jak w Tk. `move=True` jawnie zgłasza `NotImplementedError`, ponieważ zgodne przesunięcie wymaga metryk fontu; do przesunięcia należy użyć `goto()`. Maksymalna długość jednego napisu wynosi 65 536 znaków.

## Współrzędne

- `(0, 0)` to środek; dodatnie x w prawo, dodatnie y w górę.
- Widoczny obszar logiczny ma 400 × 400 kroków: x i y od −200 do 200. Rysunek poza nim jest przycinany.
- Canvas skaluje się do szerokości panelu, ale współrzędne logiczne pozostają te same. Grubość linii jest wyrażona w krokach logicznych, minimum to jeden piksel ekranu.
- Żółw zaczyna w `(0, 0)`, skierowany w prawo, z opuszczonym czarnym pisakiem o grubości 1.
- Kąty są w stopniach, przeciwnie do ruchu wskazówek zegara, normalizowane do zakresu 0–360. Ruchy o wielokrotność 90° są liczone dokładnie, więc kwadrat wraca dokładnie do punktu startu.
- Zerowy promień nie rysuje łuku, ale zmienia kierunek o podany wycinek: `circle(0, 90)` obraca żółwia w lewo o 90°.

## Architektura

```mermaid
flowchart LR
  Student[main.py] --> Module[turtle.py w Pyodide]
  Module -->|polecenie JSON| Bridge[turtleBridge: walidacja, paczki]
  Bridge -->|turtle runId commands| Runner[PythonRunner: limit]
  Worker[stdout / stderr + turtleIndex] --> Runner
  Runner --> Hook[usePythonRunner]
  Hook --> Playback[TurtlePlayback: oś czasu, konsola, wynik]
  Playback --> Animator[TurtleAnimator] --> Engine[TurtleEngine: stan i odcinki]
  Playback --> Canvas[TurtleCanvas / renderTurtle]
```

- `src/runtime/turtle.py` sprawdza argumenty, aktualizuje stan logiczny zaakceptowanego polecenia i przekazuje je do workera, np. `{"type": "forward", "distance": 100}`. Wcześniej opróżnia `sys.stdout` i `sys.stderr`, aby tekst wypisany przed poleceniem dotarł do workera przed nim. Gettery odczytują stan Pythona bez komunikacji zwrotnej z rendererem.
- `execute.py` tworzy nowy moduł `turtle` dla każdego uruchomienia i rejestruje go w `sys.modules`. W ćwiczeniach konsolowych moduł nie jest instalowany.
- `src/runtime/turtleBridge.ts` w workerze parsuje polecenia, odbudowuje je pole po polu i pomija niepoprawne. `TurtleBatcher` łączy je w paczki co 500 poleceń lub około 40 ms. Worker liczy przekazane polecenia. Każdy fragment wyjścia dostaje `turtleIndex`, czyli liczbę poleceń wydanych przed nim. Przed policzeniem nowego polecenia bufor wyjścia jest opróżniany, więc wszystkie fragmenty w jednej wiadomości mają ten sam indeks.
- `PythonRunner` przekazuje polecenia tylko bieżącego `runId` i egzekwuje łączny limit 50 000 poleceń. Moduł Pythona ma ten sam limit, ale zabezpieczenie po stronie głównego wątku działa także wtedy, gdy program go obejdzie.
- `src/turtle/TurtleEngine.ts` to deterministyczna maszyna stanów: `x`, `y`, `heading`, `penDown`, `penColor`, `penWidth`, `visible` oraz lista odcinków i łuków. Nie zależy od Pythona ani od DOM i ma testy jednostkowe.
- `TurtleEngine.cost()` podaje długość polecenia w krokach: ruch to droga, a obrót o 3° to jeden krok. `preview()` pokazuje częściowo wykonane polecenie bez zmiany stanu.
- `src/turtle/TurtleAnimator.ts` odtwarza kolejkę poleceń w czasie przekazywanym z zewnątrz, więc testy są deterministyczne.
- `src/turtle/TurtlePlayback.ts` łączy animację, konsolę i wynik programu. Napędza animację przez `requestAnimationFrame` i ogranicza skok po długiej przerwie do 100 ms.
- `src/turtle/renderTurtle.ts` rysuje odcinki na canvasie w układzie z osią y skierowaną w górę, razem z częściowo narysowanym odcinkiem. Kolejne odcinki o tym samym stylu łączy w jedną ścieżkę.

## Animacja

- Żółw rysuje stopniowo: linie i łuki rosną, obroty są płynne. Zmiany pisaka, koloru i widoczności są natychmiastowe.
- **Tempo** ustawia kod Pythona przez `speed(n)`, w skali 0–10, domyślnie 5 przy każdym uruchomieniu. Zmiana trafia do kolejki rysowania i obowiązuje po wcześniejszych poleceniach. Getter `speed()` zwraca logiczne tempo programu. Tempo 1 to 40 kroków na sekundę, a każdy poziom jest 1,5 raza szybszy (około 1540 kroków na sekundę przy 10).
- `speed(0)` wykonuje ruchy natychmiast, ale kolejne `speed(1)` przywraca animację. Dostępne są również standardowe nazwy: `fastest` (0), `fast` (10), `normal` (6), `slow` (3), `slowest` (1). Skończone liczby są zaokrąglane jak w CPythonie; wartości poza zakresem `0.5 < n < 10.5` oznaczają 0. Getter nie zużywa limitu poleceń, ustawienie tempa zużywa jedno polecenie.
- **Pomiń animację** od razu pokazuje gotowy rysunek. Polecenia, które przyjdą później w tym samym uruchomieniu, też są rysowane natychmiast.
- **Konsola jest zsynchronizowana z rysunkiem**: tekst wypisany po n-tym poleceniu Turtle pojawia się, gdy żółw skończy to polecenie. Komunikat końcowy, w tym traceback, timeout i informacja o skróceniu wyjścia, pojawia się po zakończeniu animacji.
- W trakcie animacji status brzmi **„Żółw rysuje…”**. Uruchom i przełączanie ćwiczeń są wtedy zablokowane, a Zatrzymaj jest dostępne.
- **Zatrzymaj** przerywa program, jeśli jeszcze działa, kończy animację i czyści ekran żółwia. Tekst, który już był widoczny w konsoli, zostaje. Tekst, do którego żółw jeszcze nie doszedł, nie jest pokazywany. Status: „Program zatrzymany”.
- Rysunek jest czyszczony przy każdym uruchomieniu. Ćwiczenia konsolowe działają bez zmian, bo bez poleceń Turtle wyjście pojawia się od razu.

## Znane ograniczenia

- `tracer()` i `update()` nie są jeszcze obsługiwane. Szybkość odtwarzania jest przybliżona do skali natywnego Turtle; nie obiecuje identycznych czasów jak Tk.
- Animacja nie przyspiesza automatycznie przy dużych rysunkach. Rysunek z tysiącami poleceń może trwać długo, wtedy warto użyć „Pomiń animację”.
- Program kończy się zwykle szybciej niż animacja. Limit 10 sekund dotyczy wykonania Pythona, a nie animacji.
- `Screen()`, klonowanie, stemple, cofanie oraz zdarzenia klawiatury i myszy nie są obsługiwane. Wiele obiektów `Turtle()` współdzieli stały obszar 400 × 400.
- Krotki RGB i `colormode()` nie są jeszcze obsługiwane. Nazwy kolorów pochodzą z listy CSS, a nie z pełnej listy Tk.
- `circle()` bez `steps` rysuje gładki łuk, a z `steps` — wielokąt z odcinków. Każdy obrót i ruch wielokąta jest liczony do limitu poleceń; bardzo duże `steps` kończy generowanie po osiągnięciu limitu.
- Limit 50 000 poleceń na uruchomienie. Po jego przekroczeniu program działa dalej, ale kolejne polecenia są ignorowane: nie zmieniają rysunku ani stanu logicznego, a pod rysunkiem pojawia się komunikat. Gettery nadal pokazują stan ostatniego zaakceptowanego polecenia. Programy z pętlą zależną od pozycji nadal podlegają limitowi czasu wykonania.
- W ćwiczeniu konsolowym `import turtle` kończy się `ModuleNotFoundError`: warstwa nie jest instalowana, a biblioteka standardowa Pyodide nie zawiera `turtle` ani Tk.

## Testy zgodności podstawowych wywołań

`src/runtime/turtle.test.ts` uruchamia rzeczywiste źródło modułu w Pyodide, waliduje polecenia przez most i odtwarza je w `TurtleEngine`. Wyniki porównuje z 47 zapisanymi przypadkami lokalnego CPythona i Tk w `src/runtime/fixtures/turtle-cpython.json`: pozycją, kierunkiem, ustawieniami pisaka, wyglądem, widocznością, odczytami funkcji i odcinkami wielokątów oraz niezależnością kilku żółwi i wspólnym tłem. Osobny test porównuje stan Pythona i renderera po każdym poleceniu mieszanego rysunku.

Wzorce można odtworzyć poleceniem `python scripts/generate-turtle-fixtures.py` na komputerze z Pythonem i Tk. Zestaw CI korzysta z gotowego pliku JSON, więc nie wymaga instalacji lokalnego Pythona ani Tk. Testy obejmują również walidację, limity, zachowanie gładkich łuków i świeży stan kolejnego uruchomienia. `tests/turtle.spec.ts` sprawdza widoczne linie, sześć kształtów, niezależne kolory, przezroczystość, obrót i rozciągnięcie kursora oraz działanie getterów podczas spowolnionej animacji.
