# Porównanie Turtle przeglądarkowego z Pythonem lokalnym

Stan sprawdzenia: 13 grudnia 2026. Kod aplikacji: commit `3820e88`.
Punkt odniesienia wykonawczego: lokalny CPython 3.13.9, Tk 8.6.15. Sprawdzenie natywnego Turtle odbyło się na ukrytym płótnie Tk, bez zmieniania aplikacji.
Dokumentacja: [Turtle w Pythonie 3.13](https://docs.python.org/3.13/library/turtle.html).

## Aktualizacja po sześciu etapach rozbudowy

Pierwszy etap dodał poprawkę `circle(0, extent)`, pary współrzędnych w `goto`, aliasy `setpos` / `setposition`, standardowy argument `setheading(to_angle=...)` oraz wielokąty przez `circle(..., steps=...)`. Starszy argument `setheading(angle=...)` nadal działa. Wtedy moduł eksportował 34 nazwy, a testy Pyodide → most → silnik porównywały 16 przypadków z zapisanymi wynikami CPythona 3.13.9 i Tk 8.6.15. Szczegóły bieżącego interfejsu opisuje [turtle.md](turtle.md).

Drugi etap dodaje stan logiczny po stronie Pythona: `position` / `pos`, `xcor`, `ycor`, `heading`, `distance`, `towards`, `isdown`, `isvisible`, odczyt `pensize` / `width` i `pencolor`, a także `setx` / `sety`. Stan odpowiada kolejce wydanych poleceń, więc jest dostępny przed zakończeniem animacji. Zapisane pozycje są niezmiennymi wektorami `Vec2D`. Liczba eksportowanych nazw wynosi 47, a porównań z CPythonem — 26. Testy sprawdzają także zgodność z rendererem po każdym poleceniu oraz zachowanie po wyczerpaniu limitu rysowania.

Trzeci etap dodaje sześć standardowych kształtów przez `shape()`, rozmiar przez `shapesize()` / `turtlesize()`, niezależne `fillcolor()` oraz odczyt i ustawianie pary kolorów przez `color()`. `pencolor()` steruje linią i obrysem, a `fillcolor()` wnętrzem żółwia. Stan domyślny to `classic`, czarny obrys i wnętrze oraz rozmiar `(1,1,1)`. Moduł eksportuje obecnie 51 nazw i jest porównywany z 38 przypadkami CPythona. Testy przeglądarkowe sprawdzają też piksele rzeczywistych kształtów i kolorów.

Czwarty etap dodaje `begin_fill()`, `end_fill()`, `filling()`, `dot()` i `write()`. Wypełnienia obsługują linie i łuki, są rysowane pod obrysem dopiero po zakończeniu ścieżki. Punkty i napisy nie przesuwają żółwia. `write(move=True)` pozostaje jawnie nieobsługiwane, a wygląd fontów zależy od przeglądarki. Moduł ma 56 eksportowanych nazw i 42 wzorce porównawcze CPythona.

Piąty etap dodaje rzeczywiste `speed()`: polecenia tempa w kolejce rysowania, tryb 0 bez animacji oraz standardowe nazwy prędkości. Tempo jest sterowane wyłącznie kodem Pythona i zaczyna się od 5 przy każdym uruchomieniu. Odczyt w Pythonie pozostaje logicznym stanem programu. „Pomiń animację” ma pierwszeństwo do końca danego uruchomienia. Zestaw wzorców CPythona obejmuje teraz 44 przypadki.

Szósty etap dodaje wspólne `bgcolor()` oraz niezależne obiekty `Turtle(shape="turtle", *, visible=True)`. Każdy żółw ma własny stan, wygląd, wypełnienie, rysunki i tempo. Funkcje modułu sterują osobnym domyślnym żółwiem; `clear()` usuwa tylko rysunki adresowanego żółwia. Kolejka odtwarza polecenia w kolejności programu. Wspólny limit obejmuje tworzenie żółwi i zmianę tła. Moduł eksportuje 58 nazw, a wzorce CPythona obejmują 47 przypadków. Nie dodano `Screen`, zdarzeń ani innych rozszerzeń z wcześniejszej listy. Domyślny kształt aplikacji został następnie ustawiony na `turtle` dla funkcji modułu i nowych obiektów. Wzorce CPythona jawnie ustawiają ten sam kształt początkowy; natywny domyślny kształt to `classic`.

Poniższe tabele i wyniki audytu opisują stan bazowy z commita `3820e88`, przed rozbudową. Aktualny zakres opisują etapy powyżej oraz [turtle.md](turtle.md).

## Wniosek

Obecna implementacja nadaje się do podstawowych ćwiczeń z rysowania figur i pętli. Jest własnym, ograniczonym modułem o nazwie `turtle`, a nie standardową biblioteką uruchomioną w przeglądarce. Nie można zakładać, że dowolny przykład dla lokalnego Pythona zadziała bez zmian.

Moduł eksportuje 32 nazwy: 15 poleceń rysowania i sterowania żółwiem, 14 aliasów oraz 3 nazwy akceptowane bez działania (`speed`, `done`, `mainloop`). Lokalny moduł eksportuje 122 nazwy. Te liczby obejmują aliasy i klasy; nie stanowią procentowej miary zgodności.

## Zakres funkcji

| Obszar | Aplikacja | Lokalny Python |
| --- | --- | --- |
| Ruch i obrót | `forward`, `backward`, `left`, `right`, `goto(x,y)`, `setheading`, `home`, podstawowe aliasy | Dodatkowo m.in. pary współrzędnych w `goto`, `setpos`, `setposition`, `setx`, `sety`, `teleport` |
| Pisak | Podnoszenie, opuszczanie, ustawienie grubości i koloru | Także odczyt ustawień, niezależny kolor wypełnienia, RGB |
| Okręgi | Promień, wycinek, ujemny promień i ujemny wycinek; gładki łuk Canvas | Także parametr `steps`; okrąg aproksymowany wielokątem |
| Wypełnienia | Brak | `fillcolor`, `begin_fill`, `end_fill`, `filling` |
| Napisy i punkty | Brak | `write`, `dot` |
| Pozycja i kierunek | Brak odczytu w Pythonie | `position` / `pos`, `xcor`, `ycor`, `heading`, `distance`, `towards` |
| Tempo | Suwak 1–10 i „Pomiń animację”; `speed()` ignorowane | Ustawianie i odczyt tempa w kodzie; `speed(0)` wyłącza animację |
| Żółwie | Jeden, bez klasy `Turtle` | Osobne obiekty, wiele żółwi, klonowanie i kształty |
| Ekran | Stała biała powierzchnia logiczna 400 × 400 | `Screen`, konfiguracja tła, rozmiaru, współrzędnych i odświeżania |
| Zdarzenia | Brak zdarzeń Turtle; działa zwykłe `input()` w konsoli aplikacji | Obsługa klawiatury, myszy, przeciągania i timerów |
| Czyszczenie | `clear` oraz nowy rysunek przy każdym uruchomieniu | Także `reset`, cofanie, stemple i ich usuwanie |
| Import | Działa w ćwiczeniu `python-turtle`; funkcje również wstrzykiwane jako globalne | Standardowy import; lokalny skrypt wymaga odpowiedniego importu |

## Potwierdzone różnice w wywołaniach

Próby uruchomiono na lokalnym `RawTurtle` oraz bezpośrednio na źródle naszego modułu Pythona. Oba używały tego samego interpretera, co pozwoliło oddzielić różnice interfejsu od środowiska Pyodide. Integrację z Pyodide sprawdzają osobne testy przeglądarkowe.

| Wywołanie | Lokalnie | Aplikacja |
| --- | --- | --- |
| `goto(20, 30)` | Działa | Działa |
| `goto((20, 30))` | Działa | `TypeError` |
| `circle(50, 360, 4)` | Rysuje wielokąt | `TypeError` |
| `color()`, `pencolor()`, `pensize()` | Zwracają aktualne ustawienia | `TypeError` |
| `color('red', 'yellow')` | Ustawia pisak i wypełnienie | `TypeError` |
| `color((0.1, 0.2, 0.3))` | Działa przy domyślnym trybie kolorów | `TypeError` |
| `color('gray50')` | Działa w Tk | `TurtleGraphicsError` |
| `speed(0); speed()` | Zwraca `0` i wyłącza animację | Zwraca `None`, bez wpływu na animację |
| `position()`, `heading()`, `isdown()` | Zwracają stan | Brak funkcji |
| `begin_fill()`, `write('Python')`, `dot(10)`, `reset()`, `setpos(20,30)`, `setx(20)`, `teleport(20,30)`, `undo()` | Funkcje dostępne | Brak funkcji |
| `forward(True)` | Przesuwa o 1 | `TypeError`; nasza walidacja odrzuca wartości logiczne |

Nazwy kolorów aplikacji pochodzą z listy CSS, a nie z pełnej listy Tk. Nie należy traktować tych zbiorów jako identycznych.

## Wykryta niezgodność geometrii

Porównano końcową pozycję i kierunek lokalnego Turtle z rzeczywistym `TurtleEngine`, odtwarzając polecenia wyemitowane przez nasz moduł. Tolerancja porównania: `1e-8`.

- Zgodne w sprawdzonych przypadkach: kwadrat, łuk z ujemnym promieniem, łuk z ujemnym wycinkiem, powrót `home`, zachowanie pozycji i kierunku po `clear`.
- **Niezgodne: `circle(0, 90)`**. Lokalny Turtle pozostaje w miejscu, ale obraca się o 90°. Nasz silnik pozostaje w miejscu bez obrotu. Kolejne `forward(100)` narysuje więc linię w innym kierunku. Źródłem jest `Math.sign(radius)` w `TurtleEngine.circle()`.

To rzeczywisty przypadek brzegowy implementacji, odrębny od świadomie nieobsługiwanych funkcji. Nie został zmieniony w ramach tego przeglądu.

## Różnice środowiska wykonania

- Stan żółwia żyje wyłącznie w JavaScript. Python emituje polecenia JSON. Dlatego dodanie funkcji odczytujących stan wymaga utrzymywania logicznego stanu po stronie Pythona albo nowego mechanizmu komunikacji zwrotnej.
- Python może skończyć obliczenia przed animacją. Kolejka odtwarza rysunek i synchronizuje z nim konsolę; nie jest to lokalna pętla zdarzeń Tk.
- `done()` i `mainloop()` niczego nie uruchamiają. Widok aplikacji utrzymuje rysunek po zakończeniu programu. Nie zapewnia to obsługi zdarzeń natywnego Turtle.
- Limit wykonania Pythona wynosi domyślnie 10 sekund; oczekiwanie na `input()` jest wyłączone z tego czasu. Animacja może trwać dłużej.
- Limit wynosi 50 000 poleceń, łącznie z obrotami i zmianami pisaka. Po osiągnięciu limitu kolejne polecenia rysowania są pomijane z komunikatem; sam program nie kończy się przez ten limit.
- Obszar logiczny ma x/y od −200 do 200. Rysunki poza widokiem są przycinane, ale współrzędne żółwia nie są ograniczane do tego zakresu. Brak przewijania i powiększania świata.
- W ćwiczeniu konsolowym nasz moduł nie jest instalowany. Kopiowany na lokalny komputer kod korzystający z automatycznych funkcji globalnych wymaga np. `from turtle import *`; dla skryptu okienkowego zwykle potrzebne jest także końcowe `done()`.

## Zalecana kolejność rozbudowy

1. Poprawić przypadek `circle(0, extent)` oraz zgodność prostych wywołań: pary współrzędnych, brakujące aliasy i `steps`.
2. Dodać logiczny stan po stronie Pythona i odczyt pozycji, kierunku oraz ustawień pisaka. Utrzymać testy porównawcze z CPythonem, żeby stan Pythona i renderer się nie rozchodziły.
3. Rozszerzyć możliwości typowych lekcji: wypełnienia, `dot`, `write`, `reset`, rzeczywiste `speed`. Samo dodanie nazw bez działania utrudniałoby przenoszenie przykładów.
4. Osobno zaprojektować `Turtle` / `Screen`, wiele żółwi i zdarzenia. Wiele żółwi wymaga identyfikatorów w poleceniach i osobnych stanów; zdarzenia wymagają również obsługi callbacków i dłużej żyjącego wykonania Pythona.

Pełna zgodność z Tk nie jest potrzebna do podstawowych lekcji. Największą korzyść dla uczniów dadzą zgodne podstawowe wywołania, stan, wypełnienia i napisy.

## Sprawdzenia

- 44 testy jednostkowe: silnik, animacja, odtwarzanie, most i runner — przeszły.
- 22 próby interfejsu lokalnego Turtle i naszego modułu Pythona — różnice opisane powyżej.
- 6 porównań geometrii z lokalnym Turtle — 5 zgodnych, 1 rozbieżność (`circle(0,90)`).
- 11 testów przeglądarkowych (`tests/turtle.spec.ts`, Chrome) — przeszły. Sprawdzają m.in. obraz na canvasie, importy, animację, czyszczenie, przerwanie, konsolę, `input()` i układ na różnych ekranach.

Sam audyt nie zmieniał modułu. Późniejsze zmiany sześciu etapów opisano na początku dokumentu.
