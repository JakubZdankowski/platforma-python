# Kurs programowania w języku Python

Lekcje ucznia mają układ notebooka: treść, automatycznie rosnący edytor i wynik.
Pełną lekcję można importować i eksportować jako jeden plik Markdown z krokami `##`.
Format, zachowanie postępu i wymagana migracja: [notebook-lessons.md](docs/notebook-lessons.md).

Proste środowisko do nauki Pythona w przeglądarce, przeznaczone docelowo do lekcji z dziećmi w wieku około 9–12 lat.

Obecny zakres: M1–M3 oraz kroki **A — lekcje i autosave**, **B — dashboard i podgląd pracy klasy**, **C — publikacja na GitHub Pages i hostowanym Supabase** z [planu MVP](docs/mvp-plan.md). Aplikacja: https://jakubzdankowski.github.io/platforma-python/.

- Pod `/` działa strona startowa z wejściem dla ucznia i nauczyciela. Lekcje i ćwiczenia wymagają logowania. Python wykonuje się wyłącznie w przeglądarce, w Web Workerze.
- Administrator i nauczyciel logują się e-mailem pod `/login`. Administrator zarządza kontami i grupami; nauczyciel przegląda przypisane grupy i przygotowuje materiały do zatwierdzenia.
- Ze strony klasy nauczyciel otwiera „Podgląd pracy klasy” (`/teacher/classes/:id/live`): bieżące ćwiczenie każdego ucznia, szacowaną aktywność, ostatni wynik i kod tylko do odczytu. Zmiany docierają przez Supabase Realtime po autosave.
- Uczeń loguje się pod `/join` nazwą użytkownika i hasłem, bez kodu grupy i adresu e-mail. W Materiałach rozwija udostępnione moduły i ich lekcje. Ćwiczenia pod `/student/exercises/:id` zapisują kod i ostatni wynik uruchomienia na jego koncie.
- Backend to Supabase: Postgres z RLS, Auth i funkcje kont sprawdzające rolę administratora.

Podział na trzy role, edytor Markdown i procedura wdrożenia: [account-roles.md](docs/account-roles.md).

## Uruchomienie lokalne

Wymagania: Node.js 22.12+ (zalecany Node 24 LTS), pnpm 11.19.0 oraz aktualny Chrome lub Edge. Testy automatyczne wykonano na Chromium; działanie na fizycznym Chromebooku pozostaje do sprawdzenia.

Jeśli pnpm nie jest zainstalowany, można zainstalować przypiętą wersję za pomocą npm dostarczanego ze standardową instalacją Node.js:

```powershell
npm install --global pnpm@11.19.0
```

W katalogu projektu:

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Otwórz adres wypisany przez Vite, domyślnie `http://127.0.0.1:5173`.

`dev` i `build` automatycznie kopiują pliki Pyodide z zainstalowanego pakietu do `public/pyodide/`. Instalacja zależności wymaga internetu. Podczas używania aplikacji interpreter i biblioteka standardowa są pobierane z tego samego serwera co aplikacja, bez zewnętrznego CDN. Wygenerowane pliki runtime’u nie są commitowane.

Bez Supabase dostępna jest tylko strona startowa pod `/`. Strony logowania pokazują wtedy, że backend nie jest skonfigurowany.

## Supabase lokalnie

Wymagania: Docker Desktop (na Windows z WSL2), uruchomiony. Supabase CLI jest zależnością deweloperską projektu, więc nie trzeba go instalować osobno.

```powershell
pnpm db:start          # pierwszy start pobiera obrazy Dockera (kilka minut)
pnpm exec supabase status
```

Skopiuj `.env.example` do `.env` i wpisz `API URL` oraz `Publishable key` z `supabase status`. Potem uruchom `pnpm dev`.

- `pnpm db:reset` odtwarza bazę: uruchamia od nowa migracje z `supabase/migrations/` i seed z `supabase/seed.sql`. Stosuj to po zmianie migracji lub żeby wrócić do danych startowych.
- `pnpm db:types` generuje `src/database/database.types.ts` z lokalnej bazy po zmianie schematu.
- `pnpm db:stop` zatrzymuje kontenery (dane zostają).
- Supabase Studio: `http://127.0.0.1:54323`.
- Edge Function `teacher-students` jest serwowana automatycznie przez `db:start`.

### Dane deweloperskie (seed)

Wyłącznie do lokalnego developmentu:

| Konto | Logowanie |
| --- | --- |
| Administrator | `/login`: `admin@example.test` / `admin-dev-password` |
| Nauczyciel | `/login`: `teacher@example.test` / `teacher-dev-password` |
| Uczniowie klasy „Python 101” | `/join`: użytkownik `ania`, `kuba` lub `ola`, hasło `<użytkownik>-dev-pass` (np. `ania-dev-pass`) |

Seed nie tworzy lekcji. Przykładowe treści można zaimportować z `course-example/` (instrukcja poniżej).

### Hostowany projekt Supabase

1. Utwórz projekt i połącz repozytorium: `pnpm exec supabase link --project-ref <ref>`.
2. Wyślij migracje: `pnpm exec supabase db push`. Nie uruchamiaj `seed.sql` na produkcji, bo zawiera hasła deweloperskie.
3. Wdróż funkcje: `pnpm exec supabase functions deploy teacher-students` oraz `pnpm exec supabase functions deploy admin-accounts`.
4. W panelu Authentication wyłącz publiczną rejestrację i podnieś limit logowań na IP (cała klasa loguje się zza jednego adresu szkolnego), tak jak w `supabase/config.toml`.
5. Utwórz pierwszego administratora. Klucz secret / service_role podaj tylko w bieżącej powłoce, nigdy w `.env` dla Vite:

   ```powershell
   $env:SUPABASE_URL = "https://<ref>.supabase.co"
   $env:SUPABASE_SECRET_KEY = "<secret key>"
   pnpm admin:create admin@szkola.example "Administrator"
   ```

6. Do builda produkcyjnego ustaw `VITE_SUPABASE_URL` i `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Lekcje z Markdown

Gotowe szablony lekcji oraz ćwiczeń konsolowych i Turtle: [course-template/README.md](course-template/README.md). Skopiuj katalog szablonu do prywatnego `course/` i uzupełnij treść.

Ustaw `SUPABASE_URL`, `SUPABASE_SECRET_KEY` i `SUPABASE_TEACHER_ID` (UUID nauczyciela z `profiles`, dostępny w Supabase Studio). Klucz serwisowy pozostaje tylko w powłoce. Następnie:

```powershell
pnpm content:sync course-example
# albo własny katalog course/ lub ścieżka do prywatnego repozytorium
pnpm content:sync course
```

Katalog kursu zawiera podkatalogi lekcji, np. `01-pierwsza-lekcja/`. Każdy ma `lesson.md` z frontmatter `title` oraz pliki `exercise-01.md`, `exercise-02.md` itd. Frontmatter ćwiczenia ma `title` i `runtime: python-console` albo `python-turtle`. Treść poniżej to instrukcja Markdown; blok ogrodzony oznaczony `python starter` dostarcza kod początkowy i jest usuwany z instrukcji. Opcjonalne bloki `python solution` są usuwane i **nigdy nie trafiają do bazy**. Umieszczaj rozwiązania wyłącznie w takich blokach albo osobnych prywatnych plikach, nigdy w instrukcji.

Slug lekcji pochodzi z nazwy katalogu, slug ćwiczenia z nazwy pliku. Kolejność lekcji wynika z nazw katalogów, ćwiczeń z numerów plików. Ponowny import aktualizuje te same rekordy i zachowuje kod uczniów; zmiana slugu tworzy nowy rekord. Import nie usuwa treści, które zniknęły z plików, i nie jest transakcją całego kursu — po błędzie można go ponowić.

Własny `course/` jest ignorowany przez Git. Przy publicznym repozytorium rzeczywiste materiały i rozwiązania trzymaj w ignorowanym katalogu lub prywatnym repozytorium. `course-example/` zawiera tylko publiczne przykłady bez rozwiązań. Po imporcie administrator dodaje lekcję do modułu w Modułach i dostępie i udostępnij moduł grupie lub uczniowi. Uczeń zobaczy go pod `/student/materials`.

## Konfiguracja i przykładowe dane

Zmienne środowiskowe opisuje `.env.example`: tylko URL projektu i klucz publishable, bezpieczne dla przeglądarki. Klucza secret / service_role nie wolno umieszczać w zmiennych `VITE_*` ani commitować.

Treść przykładowych ćwiczeń testowych i kod początkowy znajdują się w `src/exercises/sampleExercise.ts`. Izolowany ekran w `tests/fixtures/` służy testom runtime’u i nie trafia do buildu produkcyjnego. Pole `runtimeType` (`python-console` lub `python-turtle`) decyduje, czy ćwiczenie ma panel rysunku. Lekcje i ćwiczenia powstają w edytorze na stronie lub przez zaufany import `content:sync`.

Interfejs i treść ćwiczeń są po polsku. Przełącznik języka został usunięty.

## Obsługa

- **Uruchom** lub **Ctrl+Enter / Cmd+Enter** wykonuje aktualną kopię kodu. Wynik poprzedniego wykonania jest czyszczony.
- **Zatrzymaj** przerywa także nieskończoną pętlę lub oczekiwanie na załadowanie interpretera. Następne uruchomienie tworzy nowy worker.
- Edycja jest możliwa podczas wykonania. Zmiany będą użyte dopiero przy kolejnym uruchomieniu.
- Ciemny interfejs pokazuje zadanie po lewej, edytor pośrodku i konsolę po prawej. Przycisk w nagłówku zadania zwija instrukcję, powiększając edytor. Na mniejszych ekranach panele układają się w rzędach.
- Uchwyt między edytorem a prawą kolumną (rysunek / konsola) zmienia ich szerokość: zwężenie jednej strony poszerza drugą, a rysunek żółwia rośnie razem z kolumną, na ile pozwala wysokość ekranu. Działa myszą, dotykiem i strzałkami; podwójne kliknięcie lub Enter przywraca domyślny podział. Na węższych ekranach, gdzie panele są ułożone w rzędach, uchwytu nie ma.
- Tab wcina kod. Escape, a następnie Tab pozwala opuścić edytor klawiaturą.
- Strzałki „Poprzednie zadanie” / „Następne zadanie” nad panelami przełączają przykładowe ćwiczenia, a przycisk między nimi pokazuje nazwę bieżącego. Każde ćwiczenie zachowuje własny kod. W trakcie wykonania przełączanie jest zablokowane.
- W ćwiczeniu Turtle funkcje takie jak `forward(100)` i `left(90)` działają bez importu. Żółw rysuje stopniowo w panelu „Rysunek” nad konsolą. Suwak „Tempo” zmienia szybkość, „Pomiń animację” od razu pokazuje gotowy rysunek, a „Zatrzymaj” przerywa program i czyści ekran żółwia. Konsola pokazuje tekst dopiero wtedy, gdy żółw dojdzie do miejsca, w którym go wypisano. Lista poleceń, układ współrzędnych i ograniczenia: [docs/turtle.md](docs/turtle.md).
- W przypisanych ćwiczeniach kod zapisuje się 1,5 s po zakończeniu pisania, przed uruchomieniem i zmianą ćwiczenia oraz przy ukryciu lub opuszczaniu strony. Wskaźnik pokazuje zapis lub ponawianie po błędzie. Przycisk resetu wymaga potwierdzenia i przywraca kod początkowy.

Konta:

- **Administrator** (`/login`, potem `/admin`) zarządza kontami uczniów i nauczycieli, przypisuje ich do grup, widzi statystyki oraz tworzy, zatwierdza i udostępnia materiały.
- **Nauczyciel** (`/login`, potem `/teacher`) przegląda przypisane grupy i uczniów, tworzy lekcje w edytorze Markdown i wysyła je do zatwierdzenia. Podgląd kodu pozostaje tylko do odczytu.
- **Uczeń** (`/join`, potem `/student`) wpisuje globalnie unikalną nazwę użytkownika i hasło. Konto bez grup i materiałów również może się zalogować. Moduły są widoczne jako pełnoszerokościowe wiersze; dopiero rozwinięcie pokazuje lekcje. Dane wewnętrznych grup nie są udostępniane uczniom.
- Hasło nowego ucznia jest wyświetlane raz, razem z loginem. Kody klas i stare RPC logowania pozostają wyłącznie jako zgodność przejściowa, bez pola w interfejsie.
- Podgląd pracy grupy nadal jest tylko do odczytu. Pokazuje zapisany kod, ostatnie uruchomienie oraz szacowaną aktywność. Cofnięcie dostępu nie usuwa zapisanych prac; inna grupa lub przypisanie indywidualne może nadal zapewniać dostęp.

Szczegóły migracji i scenariusze odbioru: [materials-rollout.md](docs/materials-rollout.md).
## Architektura

```text
src/
  app/           aplikacja, routing, leniwie ładowana część z kontami (AccountApp), style
  auth/          sesja i profil (AuthProvider), strażnik ról, logowanie ucznia i nauczyciela
  classes/       zapytania o klasy i członkostwa, wywołania funkcji teacher-students
  teacher/       klasy, konta uczniów, dashboard i podgląd kodu przez Realtime
  database/      klient Supabase i typy bazy
  lessons/       odczyt dostępnych lekcji i ćwiczeń
  exercises/     typ ćwiczenia i lokalny przykład
  student/       strona ćwiczenia, przełącznik przykładowych ćwiczeń, strona startowa ucznia, ćwiczenia z bazy i autosave
  editor/        CodeMirror 6, ładowany jako osobny moduł
  markdown/      Markdown + GFM + sanitizacja
  runtime/       PythonRunner, protokół, worker, wrapper Pythona, moduł turtle.py i most Turtle
  turtle/        TurtleEngine (stan), renderer canvas, panel rysunku
  output/        konsola i komunikaty wykonania
  i18n/          etykiety polskie i typy komunikatów
supabase/
  migrations/    schemat, RLS, wyzwalacze, funkcja logowania ucznia
  functions/     Edge Function teacher-students (konta uczniów)
  seed.sql       dane deweloperskie
  config.toml    lokalny stos Supabase (rejestracja wyłączona, limity logowania)
scripts/         przygotowanie Pyodide, tworzenie nauczyciela, import Markdown
tests/           testy Playwright playgroundu; tests/db i tests/auth — testy z lokalnym Supabase
docs/            specyfikacja i decyzje architektoniczne
```

Stan kodu należy do React. `PythonRunner` zarządza workerem niezależnie od UI. Pyodide inicjalizuje się przy pierwszym uruchomieniu; zwykłe kolejne uruchomienia korzystają z tego samego interpretera i nowej przestrzeni nazw programu. Uprawnienia egzekwuje baza (RLS) i Edge Function. Role w przeglądarce służą tylko nawigacji. Szczegóły, diagramy oraz granice bezpieczeństwa: [docs/architecture.md](docs/architecture.md). Tabele, logowanie bez e-maila i RLS: [docs/database.md](docs/database.md).

## Zależności

| Zależność | Zastosowanie |
| --- | --- |
| React, React DOM | Interfejs i stan kodu ucznia |
| TypeScript, Vite, plugin React | Kontrola typów, lokalny serwer i build |
| Pakiety CodeMirror, Lezer highlight | Edycja Pythona, kolorowanie składni, historia zmian, wcięcia |
| react-markdown, remark-gfm, rehype-sanitize | Markdown, tabele GFM oraz sanitizacja wyjścia |
| Pyodide | Python i WebAssembly w workerze |
| Vitest | Testy cyklu życia runnera, bufora wyjścia, Markdown, silnika i mostu Turtle |
| Playwright | Testy interfejsu z rzeczywistym Pyodide w Chromium |
| @supabase/supabase-js | Logowanie, zapytania do bazy z RLS i wywołanie Edge Function (M3) |
| React Router | Osobne adresy `/join`, `/login`, `/student`, `/teacher` wymagane przez specyfikację (M3) |
| supabase (CLI, dev) | Lokalny stos Supabase, migracje, seed, generowanie typów (M3) |

Wersje bezpośrednie są przypięte w `package.json`, a cały graf zależności w `pnpm-lock.yaml`. Nie ma frameworka UI ani globalnego magazynu stanu. Milestone 2 nie dodał zależności: Turtle to własny kod, a rysowanie korzysta z Canvas 2D przeglądarki. Milestone 3 dodał trzy zależności z tabeli powyżej, zgodnie ze stosem ze specyfikacji.

## Testy i sprawdzenia

Pierwsze przygotowanie przeglądarki testowej:

```powershell
pnpm exec playwright install chromium
```

Pełna weryfikacja:

```powershell
pnpm check
```

Oddzielne kroki:

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

Testy E2E wymagają wcześniejszego buildu. Playwright sam uruchamia serwer pod `http://127.0.0.1:4173` i zamyka go po testach. W CI instalacja Chromium na Linuksie może wymagać `pnpm exec playwright install --with-deps chromium`.

`pnpm check` nie wymaga Supabase. Testy kont i uprawnień potrzebują lokalnego stosu (`pnpm db:start`):

```powershell
pnpm check:db          # db:reset + test:db + test:e2e:auth
```

`test:e2e:auth` sam pobiera klucze z `supabase status` i uruchamia serwer deweloperski pod `http://127.0.0.1:5174`, więc `.env` nie jest potrzebny. Testy sprzątają po sobie utworzone konta.

Testy jednostkowe obejmują runtime, Turtle, Markdown, konta, autosave, parser treści i granice aktywności dashboardu. Testy bazy sprawdzają izolację danych, przypisania i prywatność zdarzeń Realtime. E2E obejmują playground, konta, trwały zapis oraz podgląd w dwóch przeglądarkach: aktualizacja w ciągu 3 s, tylko do odczytu, ostatni wynik i odzyskanie zmian po rozłączeniu. Zestawy Playwright uruchamiaj kolejno, ponieważ współdzielą katalog wyników.

## Build i publikacja

Etapy ze wspólnym programem, lokalny podgląd i bezpieczną adaptację istniejących
materiałów opisuje [docs/shared-instruction-stages.md](docs/shared-instruction-stages.md).

```powershell
pnpm build
pnpm preview
```

Wynik znajduje się w `dist/`. Można opublikować go na statycznym hostingu przez HTTPS. Należy wysłać **cały katalog**, łącznie z `dist/pyodide/`, oraz serwować `.mjs` jako JavaScript, a `.wasm` jako `application/wasm`. Hosting nie może zamieniać odpowiedzi dla plików runtime’u na `index.html`.

Adresy `/join`, `/login`, `/student` i `/teacher/...` obsługuje routing w przeglądarce. Hosting musi więc zwracać `index.html` dla ścieżek, które **nie są istniejącymi plikami** (typowa reguła „SPA fallback”). Istniejące pliki, w tym `pyodide/`, muszą być serwowane bez zmian. Zmienne `VITE_SUPABASE_*` są wbudowywane w build, więc trzeba je ustawić przed `pnpm build`.

Pliki w `assets/` mają hashe. Pliki `pyodide/` zachowują nazwy, więc przy aktualizacji zależności muszą być wdrażane razem i ponownie walidowane przez cache; nie należy nadawać im bezwarunkowego wieloletniego cache. `VITE_APP_BASE_PATH` ustawia katalog publikacji (lokalnie domyślnie `/`, na Pages `/platforma-python/`). Nie wymaga nagłówków dla SharedArrayBuffer, ponieważ Stop korzysta z zakończenia workera.

## Ograniczenia

- Podgląd pokazuje zapisany kod, z opóźnieniem autosave; bez rzeczywistego online/offline, historii wykonań, przejmowania sterowania i odtwarzania konsoli lub rysunku ucznia.
- Kontami uczniów i nauczycieli zarządza administrator w aplikacji. Zmiana własnego hasła nadal wymaga obsługi poza interfejsem.
- Uczeń, którego nauczyciel ma kilka klas, może zalogować się kodem dowolnej klasy, do której należy.
- Reset hasła kończy wszystkie sesje ucznia. Wydany już token dostępu działa jednak do wygaśnięcia, najdłużej godzinę (`jwt_expiry`).
- Turtle obsługuje podzbiór poleceń z jednym żółwiem; `speed()` jest ignorowane, a duże rysunki nie są automatycznie przyspieszane. Szczegóły w [docs/turtle.md](docs/turtle.md).
- `input()` przyjmuje odpowiedź w konsoli (Enter lub Wyślij), także pusty wiersz. Wymaga WebAssembly JSPI; brak wsparcia daje czytelny komunikat, a programy bez wejścia działają nadal. Odpowiedzi nie są zapisywane na koncie ani dodawane do stdout wyniku.
- Maksymalny łączny czas aktywnego wykonania programu to 10 sekund (bez oczekiwania na odpowiedź); inicjalizacji interpretera — 60 sekund. Stop i timeout usuwają stan interpretera, ale pozostawiają kod w edytorze.
- Wynik stdout i stderr jest ograniczony łącznie do 50 000 znaków. Przy Stop część jeszcze zbuforowanego wyjścia może nie zdążyć dotrzeć do UI.
- Nowa przestrzeń nazw usuwa zwykłe zmienne między uruchomieniami, ale nie resetuje wszystkich zaimportowanych modułów i wirtualnego systemu plików. Pełny reset następuje po odtworzeniu workera.
- Surowy HTML w Markdown jest pomijany; `<details>` nie jest jeszcze obsługiwane.
- Brak instalowania dodatkowych pakietów i gwarancji pełnego offline. Niezapisany kod pozostaje w pamięci; bez kopii localStorage zamknięcie karty podczas awarii sieci może go utracić. Zapis przy opuszczaniu strony jest best effort; małe żądania używają `keepalive`, a większe niż około 60 KB wymagają pozostawienia strony otwartej do potwierdzenia zapisu.

Kroki A, B i C są zakończone. Aplikacja działa pod https://jakubzdankowski.github.io/platforma-python/ z produkcyjnym Supabase. Konfigurację i odbiór publikacji opisuje [docs/deployment.md](docs/deployment.md).
