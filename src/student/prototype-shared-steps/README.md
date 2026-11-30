# Lokalne demo etapów projektu — prototyp

Pytanie do sprawdzenia: czy wyświetlanie jednego etapu instrukcji przy wspólnym
kodzie, konsoli i ukończeniu całego ćwiczenia dobrze pasuje do rzeczywistych materiałów?
Użytkownik wybrał wariant 2; demo zachowuje istniejący wygląd VS Code i nie proponuje
innych kierunków wizualnych. Użytkownik zaakceptował wariant; właściwa integracja
jest przygotowywana na `codex/shared-instruction-stages`, bez merge'a i publikacji
do czasu odbioru. Instrukcje: `docs/shared-instruction-stages.md`.

## Uruchomienie

```powershell
pnpm demo:steps
```

Adres domyślny: http://127.0.0.1:4175/ (gdy port jest zajęty, Vite wybiera kolejny
i wypisuje adres). Python działa przez istniejący lokalny Pyodide.

Materiały pochodzą z prywatnej kopii `course/shared-steps-demo/materials.local.json`.
Plik jest ignorowany przez Git i nie może trafić do publicznego repozytorium.
Przygotowano go osobnym zapytaniem SELECT; uruchamianie dema nie łączy się z bazą.
Na innym komputerze trzeba przekazać tę kopię prywatnie albo ponownie przygotować
odczyt materiałów. Nie uruchamiać importera `content:sync` do testowania tego dema.

## Co wypróbować

1. Otwórz „Jak sprawdzić wspólny zapis” i wstaw program demonstracyjny albo wpisz własny.
2. Uruchom program. Przejdź do kolejnego etapu strzałką lub przez spis treści.
3. Sprawdź, że kod, konsola, historia edycji i klucz zapisu pozostają te same.
4. Oznacz cały projekt jako ukończony. Zmiana etapu zachowuje ukończenie.
5. Odśwież stronę: kod i ukończenie wrócą z lokalnego zapisu. Konsola pozostaje
   stanem sesji i po odświeżeniu wymaga ponownego uruchomienia programu.
6. Zmień materiał na „Tajemnicę opuszczonej stacji kosmicznej” (8 części) lub
   „Matematycznego żółwia” (3 etapy i rysunek), potem wróć do poprzedniego projektu.

## Granice prototypu

- Jest to osobny lokalny serwer i wejście HTML, poza routingiem publikowanej aplikacji.
- Serwer nie ładuje `.env`, nie ma klienta Supabase ani proxy. CSP blokuje połączenia
  przeglądarki poza serwer lokalnego dema.
- Kod i ukończenie są w `localStorage` pod osobnym kluczem
  `python-classroom:prototype-shared-steps:v1`, według oryginalnego UUID ćwiczenia.
  Etapy nie tworzą oddzielnych zapisów programu.
- Odczytywana jest wyłącznie kopia treści lekcji i kodów początkowych, bez prac uczniów.
- Dwa niedomknięte bloki Markdown i tytuł „Nowe ćwiczenie” są poprawiane tylko
  w lokalnej prezentacji. Opublikowane treści pozostają bez zmian.
- Prototyp nie został podłączony do importu ani bazy i nie stanowi wdrożenia funkcji.

## Wynik sprawdzenia technicznego

Wariant jest wykonalny: zmiana etapu zachowuje ten sam edytor, historię cofania,
kod, konsolę, rysunek i ukończenie, ponieważ kluczem pracy pozostaje UUID ćwiczenia.
Sprawdzono działający Python, odtworzenie lokalnego zapisu po odświeżeniu, osobne
programy różnych ćwiczeń, `input()`, błędy, Stop, blokadę nawigacji podczas wykonania
oraz układ komputera i telefonu. Sprawdzenie typów i produkcyjny build przechodzą;
prywatna kopia materiałów i wejście prototypu nie trafiają do produkcyjnego buildu.
Ocena wygody i decyzja o wdrożeniu pozostają do sprawdzenia przez użytkownika.
