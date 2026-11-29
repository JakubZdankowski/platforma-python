# Lekcje w układzie notebooka

Widok kodowania zajmuje całe okno i ma układ zbliżony do VS Code: wąski pasek
narzędzi po lewej, zwijany spis treści, kompaktowy tytuł kroku i płaskie panele
kodu oraz konsoli. Górny nagłówek witryny jest pomijany wyłącznie na stronach
ćwiczeń ucznia. Logo Sky Blue znajduje się na dole lewego paska; nad nim są
ikony pomocy i wylogowania. Powrót do materiałów również jest ikoną na pasku.

Uczeń widzi jeden krok lekcji: polecenie, rosnący edytor i wynik pod kodem.
Edytor wykorzystuje wolną wysokość okna; dłuższy kod i wynik powiększają stronę.
Nawigacja, ukończenie i status zapisu mieszczą się w jednym niskim pasku na dole.
Strzałki na dole oraz domyślnie zwinięty spis treści przełączają kroki. Spis zwija
się również po zmianie kroku. Na telefonie spis
treści otwiera się jako panel nakładany, zamykany również klawiszem Escape.
Każdy krok ma niezależny kod i osobne uruchomienie Pythona.
Rysunek Turtle znajduje się po prawej stronie kodu i konsoli; gdy obszar pracy
jest wąski, przechodzi pod kod, przed konsolę.

## Jeden plik na lekcję

Przykład: [01-pierwsza-lekcja.md](../notebook-example/01-pierwsza-lekcja.md).

````markdown
---
format: notebook-v1
slug: 01-pierwsza-lekcja
title: "Pierwsza lekcja"
---

## Powitanie
<!-- exercise: {"slug":"exercise-01","runtime":"python-console","hidden":false} -->

Wypisz swoje imię.

### Podpowiedź

Użyj `print()`.

```python starter
print("Cześć!")
```
````

- Każdy główny nagłówek `##` rozpoczyna krok. W poleceniu używaj `###` i niższych
  poziomów. Nagłówki w przykładach kodu, listach, cytatach i HTML nie dzielą lekcji.
- `slug` lekcji i `slug` kroku są stałymi kluczami, z małych liter a–z, cyfr,
  myślników i podkreśleń. Nie zmieniaj ich podczas zmiany tytułu lub kolejności.
- Komentarz `exercise` zawiera klucz, `runtime` (`python-console` albo
  `python-turtle`) i `hidden` (`true` lub `false`). Nie jest wyświetlany uczniowi.
- Każdy krok ma treść polecenia i dokładnie jeden blok `python starter`. Pusty
  blok oznacza pusty edytor. Zwykły blok `python` pozostaje przykładem w instrukcji.
- Bloki `python solution` są usuwane podczas importu i eksportu. Prywatnych
  rozwiązań nie publikuj w repozytorium, nawet jeśli importer je odrzuca.
- Tekst umieszczaj w krokach, od razu po metadanych pliku. Tytuł lekcji znajduje się
  w `title`; nie dodawaj osobnego wprowadzenia przed pierwszym `##`.

## Panel nauczyciela i administratora

„Pobierz lekcję .md” eksportuje pełny dokument, w tym klucze, kod początkowy,
środowisko i widoczność. „Importuj lekcję .md” wczytuje dokument do szkicu;
zapis lub zatwierdzenie stosuje zmiany. Dotychczasowy edytor kroków pozostaje dostępny.
Eksport instrukcji do HTML nadal służy do czytania i drukowania.

Plik aktualizujący otwartą lekcję musi mieć jej klucz. W nowej lekcji importer
rozpoznaje istniejącą własną lekcję po kluczu; obowiązują dotychczasowe blokady
edycji i zatwierdzanie przez administratora. Kopia lekcji otrzymuje nowy klucz.
Nie trzeba zmieniać kluczy jej kroków, bo są unikalne tylko w obrębie lekcji.

Pominięte przy imporcie kroki zostają ukryte. Ich kod i postęp uczniów pozostają
w bazie. Można przywrócić krok przez import z tym samym kluczem i `hidden:false`
lub przyciskiem „Pokaż uczniom”. Jawne usunięcie ćwiczenia w panelu nadal jest
osobną operacją z potwierdzeniem trwałego usunięcia prac.

## Import z dysku i konwersja dotychczasowych lekcji

Skrypt obsługuje pojedynczy plik, katalog plików `.md` oraz dotychczasowe katalogi
z `lesson.md` i plikami `exercise-NN.md`. Można też umieścić pełny notebook
w dotychczasowym `lesson.md`; jego `format: notebook-v1` wybiera nowy parser.

```powershell
pnpm content:sync notebook-example
pnpm content:sync notebook-example/01-pierwsza-lekcja.md
```

Wymagane zmienne środowiskowe pozostają takie same jak dla dotychczasowego
importera. Nie umieszczaj klucza serwisowego w przeglądarce. Import z CLI nadal
zatwierdza treści; każda lekcja notebookowa jest zapisywana w jednej transakcji.
Nie zmienia kolejności istniejących lekcji w modułach.

Do konwersji istniejącej lekcji użyj eksportu z panelu. Zachowuje jej rzeczywiste
klucze, również dla lekcji utworzonych przez WWW. Nagłówki wewnętrzne instrukcji
zostają przeniesione poniżej poziomu `##`; przykłady kodu pozostają niezmienione.
Przykład notebookowy używa kluczy z `course-example`, więc ponowny import pod tym
samym właścicielem zachowuje UUID ćwiczeń.

## Wdrożenie i zgodność danych

1. Zastosuj migrację `20261129120000_notebook_lessons.sql` przed wdrożeniem
   nowego panelu i użyciem importera: lokalnie `pnpm exec supabase migration up --local`,
   na hostowanym projekcie standardowo `pnpm exec supabase db push`.
2. Opublikuj frontend. Widok notebooka działa od razu na obecnych lekcjach,
   bez ponownego importu i bez przenoszenia prac.
3. Eksportuj i aktualizuj lekcje w nowym formacie według potrzeb.

Tabela `student_work`, UUID ćwiczeń, stare linki, status ukończenia, zapisany kod,
informacje o ostatnim uruchomieniu i podgląd nauczyciela pozostają zgodne.
Nowe RPC `save_notebook` uzgadnia kroki po kluczach i ukrywa pominięte w jednej
transakcji, z kontrolą sesji, ról i RLS. Dotychczasowe `save_material` zachowuje
sygnaturę; opcjonalny `slug` w kroku pozwala zachować klucz nowych kroków z WWW.
Nie wolno zmieniać klucza istniejącego kroku przez ten endpoint.

Zmiana kroku czeka na zapis kodu i ukończenia. Podczas uruchamiania, oczekiwania
na `input()` i animacji Turtle nawigacja jest nieaktywna. Nieudany zapis pozostawia
treść edytora i wynik na ekranie. Pełny output i rysunek nie są zapisywane na koncie;
po udanej zmianie kroku konsola jest czyszczona, zgodnie z dotychczasowym działaniem.
