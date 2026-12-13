# Etapy instrukcji ze wspólnym programem

Elementy bez edytora i dodawanie multimediów opisuje [Wyjaśnienia i multimedia](lesson-explanations.md).

Zaakceptowany wariant 2: ćwiczenie zachowuje swój UUID i jeden rekord pracy ucznia.
Etapy zmieniają wyłącznie fragment instrukcji. Kod, historia edycji, konsola, rysunek
i ukończenie są wspólne dla całego ćwiczenia. Zmiana ćwiczenia otwiera jego osobny program.

Implementacja powstała na `codex/shared-instruction-stages`. Prototyp referencyjny:
commit `9b5ec33`, gałąź `codex/prototype-shared-steps`.

## Format

Jeden plik lekcji nadal ma `format: notebook-v1` i stały slug lekcji. Każde zewnętrzne
`##` opisuje istniejące ćwiczenie z komentarzem `exercise`, kodem `python starter`,
środowiskiem i widocznością. Rozszerzenie jest zgodne ze starymi plikami.

W instrukcji ćwiczenia etapy oznacza się jawnie:

```markdown
Wspólne wprowadzenie do projektu (pokazywane w rozwijanej sekcji).

### Pobierz dane
<!-- stage: {"slug":"dane"} -->

Zapytaj użytkownika o imię.

### Podpowiedź

Użyj input().

### Wyświetl wynik
<!-- stage: {"slug":"wynik"} -->

Wyświetl imię w powitaniu.
```

Marker musi następować po głównym nagłówku `###` lub niższym. Klucz jest unikalny
w obrębie ćwiczenia i pozostaje ten sam przy zmianie tytułu lub kolejności.
Nagłówki bez markera nie tworzą etapów. Przykłady w blokach kodu, listach i cytatach
nie są dzielone. Instrukcje bez markerów działają jak dotychczas.

WWW ma przycisk „Dodaj etap ze wspólnym kodem”, podgląd kolejnych etapów i walidację
przed zapisem. Eksport i import zachowują komentarze i istniejące klucze ćwiczeń.
Ukończenie dotyczy całego projektu. Sam numer oglądanego etapu nie jest zapisywany
do `student_work`; ponowne otwarcie ćwiczenia zaczyna od pierwszego etapu.

## Nawigacja ucznia

„Przejdź dalej” w prawym dolnym rogu zastępuje checkbox i strzałki. Na ostatnim kroku
ostatniego ćwiczenia lekcji etykieta zmienia się na „Następna lekcja”. W projekcie
przycisk przechodzi do następnego etapu ze wspólnym programem; ostatni etap zapisuje ukończenie
całego ćwiczenia i otwiera kolejne ćwiczenie. Zwykłe ćwiczenie jest oznaczane jako
ukończone przy naciśnięciu przycisku. Na końcu lekcji otwiera się pierwsze widoczne
ćwiczenie następnej dostępnej lekcji. Na końcu listy zapisuje się ukończenie bieżącego
ćwiczenia i otwiera panel wyboru lekcji, bez deklarowania ukończenia pominiętych zadań.

Ręczny wybór ćwiczenia lub etapu odbywa się przez spis treści. Ikona książki otwiera
osobny panel wszystkich dostępnych lekcji, również spoza bieżącego modułu, i pozostawia
ucznia w edytorze. Wybór lekcji zawsze otwiera jej pierwsze widoczne ćwiczenie oraz
pierwszy etap, także przy ponownym wybraniu aktualnej lekcji. Wybór przez spis treści
nie zmienia ukończenia. Oba panele są domyślnie zamknięte; na telefonie używają dialogu.
Przejścia czekają na zapis, a błąd zachowuje bieżący kod i wynik. Instrukcje są na
białym, prostokątnym tle bez obrysu.
Uruchomienie programu przewija widok do konsoli; wynik i błąd również są odsłaniane.
Działa to dla przycisku i skrótu klawiaturowego. Pole `input()` zachowuje własne
przewijanie do aktywnej odpowiedzi, a ograniczenie animacji w systemie wyłącza płynny ruch.

## Zachowanie zapisu

- `student_work` nadal używa `(student_id, exercise_id)`. Nie dodajemy kolumn ani
  nie kopiujemy zapisów między ćwiczeniami. Istniejący kod ma pierwszeństwo przed starterem.
- Przejście do innego etapu czeka na `WorkAutosaver.flush()`. Błąd pozostawia bieżącą
  instrukcję, kod, konsolę i rysunek. Nawigacja jest blokowana podczas wykonania i zapisu.
- Edytor i runner nie są montowane ponownie przy zmianie etapu. Ich tożsamość nadal
  zależy od UUID ćwiczenia. Zmiana ćwiczenia czyści wynik jak dotychczas.
- Konsola i rysunek są stanem sesji; odświeżenie wymaga ponownego wykonania programu.
- Migracja `20261130120000_preserve_omitted_exercises.sql` zmienia starsze
  `save_material`: pominięte ćwiczenia zostają ukryte, bez kaskadowego usuwania prac.
  Zapisane ćwiczenia w WWW można ukrywać i przywracać. Usunięcie niezapisanego ćwiczenia
  i jawne, potwierdzane usunięcie całej lekcji pozostają osobnymi działaniami.

## Przygotowanie istniejących materiałów

```powershell
pnpm content:prepare-stages course/production-backups/<wdrozenie>/materials.before.local.json
```

Polecenie czyta wskazaną, świeżą prywatną kopię materiałów i zapisuje wyniki do
ignorowanego `course/shared-stages/`: jeden plik `.md` na lekcję, manifest oraz
`apply.local.sql` i `rollback.local.sql`. Nie łączy się z bazą. Bez argumentu używa
historycznej kopii demo `course/shared-steps-demo/materials.local.json`.

Konwersja rozpoznaje istniejące „Krok/Etap” tylko przy jednorazowej adaptacji starego
tekstu; zapisany format i aplikacja korzystają już wyłącznie z jawnych markerów.
W historycznej kopii demo zachowane pozostają 29 ćwiczeń i ich klucze.
Pięć projektów ma 3, 4, 3, 5 i 8 etapów.
Dwa ostatnie bloki kodu zostają domknięte; projekt „Nowe ćwiczenie” otrzymuje opisowy
tytuł. Podpowiedzi i przykłady pozostają przy właściwych etapach.

SQL aktualizuje wyłącznie tytuł i Markdown istniejących ćwiczeń, bez zmiany UUID,
starterów, widoczności, przypisań, kolejności ani prac uczniów. Sprawdza komplet
UUID, slugi, liczbę ćwiczeń oraz zgodność treści ze źródłową kopią. Każda różnica
przerywa transakcję. Plik wycofania ma analogiczne sprawdzenia; nie nadpisze późniejszych
zmian nauczyciela. Plików SQL nie wykonujemy automatycznie i nie publikujemy ich w repo.

## Lokalny odbiór

```powershell
pnpm preview:stages
```

Wymagany jest działający lokalny Supabase i prywatna kopia materiałów. Na tym komputerze
stos `python-classroom-stages` ma porty `5542x`, ponieważ Windows blokuje standardowy
port bazy. Jego konfiguracja jest w `course/shared-stages-db/`; oryginalny wolumen
`python-classroom` został zachowany. Uruchomienie stosu:

```powershell
pnpm exec supabase start --workdir course/shared-stages-db
```

Serwer podglądu odmawia działania z adresem bazy innym niż lokalny, nie ładuje `.env`
i ogranicza połączenia przeglądarki do lokalnego serwera i API. Klucz administracyjny
pozostaje w procesie Node. Używa osobnych fikcyjnych kont:

- Uczeń `/join`: `demo-etapy` / `stages-demo-local`.
- Administrator `/login`: `shared-stages-review@example.test` / `stages-review-local`.

Przy pierwszym uruchomieniu kopiuje stare materiały, tworzy fikcyjne wcześniejsze
prace, następnie zmienia instrukcje i porównuje całe rekordy pracy. Kolejne uruchomienia
nie nadpisują kodu ani zmian dokonanych w lokalnym panelu. „Kreator Postaci” ma przykładową
ukończoną pracę sprzed adaptacji. Nie są to kody ani konta rzeczywistych uczniów.

Testy bazy mogą wskazać osobny stos przez `SUPABASE_TEST_WORKDIR`. Test prywatnej kopii
29 ćwiczeń jest opcjonalny w CI; uruchomiono go lokalnie. Sprawdza także wykonanie SQL,
odmowę ponownego zastosowania nieaktualnej aktualizacji i wycofanie na kopii
z oryginalnymi UUID, z porównaniem wszystkich pól `student_work`.

Weryfikacja tej gałęzi: build i sprawdzenie typów, 127 testów jednostkowych,
7 testów parsera/konwersji, 17 wybranych testów bazy oraz 11 testów przeglądarkowych
przeszły. Zakres obejmuje format, eksport/import, stare i nowe zapisy, uprawnienia,
podgląd nauczyciela, ukończenie, historię edycji, awarię zapisu, `input()`, Turtle,
telefon, ukrywanie i zgodność szkiców. Po zmianie UI ponownie przeszło 7 testów
widoku ucznia, w tym panel lekcji, przejścia do kolejnej lekcji i ukończenie na końcu
projektu. Nie jest to wynik pełnego zestawu wszystkich
historycznych testów E2E ani sprawdzenie rzeczywistych prac na produkcji.

## Kolejność wdrożenia

1. Potwierdzić działanie gałęzi i uzyskać zgodę na merge i publikację.
2. Przygotować prywatny backup bazy obejmujący materiały, przypisania i `student_work`.
   Odświeżyć kopię treści odczytem administracyjnym, wygenerować pliki i przejrzeć diff.
   Do sprawdzeń nie logować się kontami uczniów ani aktywnych nauczycieli.
3. Sprawdzić historię migracji. Wymagane są funkcje stabilnych kluczy z migracji
   `20261129120000_notebook_lessons.sql`, ukrywanie pominiętych ćwiczeń z
   `20261130120000_preserve_omitted_exercises.sql` i typy elementów z
   `20261130150000_lesson_explanations.sql`. Migracje nie przepisują prac uczniów.
4. Wdrożyć zgodną wstecznie aplikację, sprawdzić dotychczasowe linki i autosave na
   osobnym koncie kontrolnym. Stare materiały bez markerów nadal wyświetlają się w całości.
5. Wykonać przejrzaną transakcję `apply.local.sql`. Nie zastępować lekcji nowymi
   kopiami ani nie tworzyć nowych UUID. W razie wykrycia zmienionych materiałów
   odświeżyć kopię i ponownie przejrzeć konwersję.
6. Sprawdzić UUID, dostęp do lekcji, liczbę zapisów, podgląd nauczyciela i starsze linki.
   Nie porównywać bezwarunkowo hashy prac w aktywnej produkcji: uczniowie mogą w tym
   czasie poprawnie edytować kod. Aktualizacja treści sama nie zapisuje `student_work`.
7. W razie potrzeby wrócić do starego widoku lub wycofać wyłącznie instrukcje przejrzanym
   plikiem `rollback.local.sql`. Nie przywracać całej bazy kosztem nowych prac uczniów.
