# Wyjaśnienia i multimedia w lekcji

Lekcja może mieszać ćwiczenia z kodem i wyjaśnienia. Kolejność, spis treści, ukrywanie,
stałe klucze i przycisk przejścia działają wspólnie. Wyjaśnienie nie pokazuje edytora,
konsoli, Turtle ani przycisku uruchomienia; nie pobiera interpretera Pythona.

## Edytor WWW

1. W edytorze lekcji wybierz **+ Wyjaśnienie** i wpisz tytuł oraz treść.
2. **Grafika / GIF** wstawia obraz z podanego adresu i opisu alternatywnego.
3. **Film / animacja** wstawia odtwarzacz MP4 lub WebM. Podaj adres pliku i tytuł.
4. Podgląd pokazuje multimedia tak samo jak uczeń. Przesuń element na właściwe miejsce
   i zapisz lekcję lub wyślij ją do zatwierdzenia.

Źródłem multimediów jest adres pliku HTTP/HTTPS, a nie strona z osadzonym filmem.
Formularz nie wysyła plików do nowego magazynu. W Markdown można też używać ścieżek
do plików serwowanych razem z aplikacją. Eksport zachowuje odnośniki; nie dołącza
samych plików. GIF i animowane SVG są wstawiane jak obrazy, a film ma kontrolki,
które pozwalają uruchomić, wstrzymać i przewinąć materiał. Skrypty, iframe, automatyczne
odtwarzanie filmów i wykonywalne atrybuty HTML są usuwane.

Pole **Typ elementu** pozwala zmienić ćwiczenie na wyjaśnienie i odwrotnie.
Zmiana nie usuwa istniejącego kodu początkowego ani prac uczniów. Ukończenie wyjaśnienia
zapisuje się po „Przejdź dalej”; na końcu lekcji przycisk ma etykietę „Następna lekcja”.
Błąd zapisu zatrzymuje przejście. Powrót do ćwiczenia odtwarza jego osobny zapis kodu.

## Jeden plik Markdown

Wyjaśnienie nadal używa zewnętrznego nagłówka `##` i stabilnego klucza elementu:

````markdown
---
format: notebook-v1
slug: zmienne
title: "Zmienne"
---

## Czym jest zmienna?
<!-- exercise: {"slug":"zmienne-wstep","kind":"explanation","hidden":false} -->

Zmienna przechowuje wartość.

![Przypisanie wartości do zmiennej](https://example.edu/media/zmienna.gif)

<video controls src="https://example.edu/media/zmienna.webm" title="Przypisanie w ruchu"></video>

## Wypróbuj zmienną
<!-- exercise: {"slug":"zmienne-kod","runtime":"python-console","hidden":false} -->

Wyświetl wartość x.

```python starter
x = 7
```
````

`kind` ma wartości `exercise` lub `explanation`. Brak pola zachowuje stary format
ćwiczenia. Wyjaśnienie nie wymaga bloku `python starter` ani określania środowiska.
Wyeksportowany wcześniejszy starter jest zachowany, jeżeli element zmieniono z ćwiczenia.
Etapy z markerami `stage` są opcjonalne i działają też dla dłuższego wyjaśnienia.
Starszy format osobnych plików akceptuje `kind: explanation` w metadanych.

## Dane i wdrożenie

Migracja `20261130150000_lesson_explanations.sql` dodaje `exercises.kind` z domyślną
wartością `exercise`; nie zmienia UUID ani tabeli `student_work`. Funkcje zapisu
zachowują dotychczasową walidację, role i ukrywanie pominiętych elementów. Zapis typu
jest częścią tej samej transakcji co treść i publikacja, także przy wysłaniu przez
nauczyciela do zatwierdzenia. Starszy klient, który nie przekazuje typu, zachowuje
go w istniejącym rekordzie. Nowy importer rozpoznaje typ jawnie z pliku.

Przy przyszłym wdrożeniu zastosować najpierw migracje, następnie aplikację, dopiero
potem dodawać wyjaśnienia. Wycofanie do starszej aplikacji wymaga ukrycia nowych
wyjaśnień, ponieważ starszy widok nie rozpoznaje tego typu. Nie usuwać elementów ani
nie odtwarzać ich z nowymi UUID. Migracja nie jest obecnie zastosowana na produkcji;
gałąź nadal czeka na odbiór i merge.

## Lokalny przykład

`pnpm preview:stages` dodaje osobną lekcję **Wyjaśnienia i multimedia — demo** do
lokalnego modułu. Zawiera grafikę, krótki film pokazujący przypisanie wartości i
ćwiczenie do samodzielnego napisania kodu. Powtórne uruchomienie nie nadpisuje zmian.
`node scripts/preview-shared-stages.mjs --seed-only` dodaje brakujący przykład bez
restartowania serwera. Oba polecenia odmawiają połączenia z bazą inną niż lokalna.
Konta testowe opisano w [instrukcji lokalnego podglądu](shared-instruction-stages.md).

Sprawdzono tworzenie elementu w WWW, zapis i ponowny import, ładowanie oraz odtwarzanie
filmu, brak edytora/interpretera przy wyjaśnieniu, ukończenie i błąd zapisu, powrót do
istniejącego kodu oraz układ komputera i telefonu. Testy bazy porównują całe rekordy
prac przy zmianie typu i sprawdzają wysyłanie szkiców przez nauczyciela do zatwierdzenia.
