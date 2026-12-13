# Edycja kodu ucznia przez nauczyciela

W podglądzie pracy nauczyciel wybiera **Edytuj kod ucznia**. Otrzymuje najnowszy zapisany kod, a edytor ucznia przechodzi w tryb tylko do odczytu. Zmiany zapisują się automatycznie po 1,5 sekundy i trafiają do ucznia przez Realtime. Odczyt co 2 sekundy uzupełnia zdarzenia pominięte po rozłączeniu.

**Zakończ edycję** czeka na zapis ostatniej zmiany i oddaje edycję uczniowi. W czasie edycji wybór ucznia i ćwiczenia jest zablokowany. Uruchomienie kodu w podglądzie pozostaje lokalne; nie zmienia ukończenia ćwiczenia ani historii uruchomień ucznia. Edycja dotyczy ćwiczeń, nie wyjaśnień.

## Blokada i zapis

- `teacher_edit_work` sprawdza aktualną sesję, rolę, przypisanie nauczyciela do grupy, członkostwo ucznia i dostęp ucznia do ćwiczenia przy każdej operacji.
- Dzierżawa obowiązuje przez 60 sekund. Podgląd odnawia ją co 15 sekund; zapis kodu również ją odnawia. Inny podgląd, również tego samego nauczyciela, nie może jej przejąć przed wygaśnięciem.
- Przejęcie blokuje wiersz `student_work` i zwiększa `teacher_edit_epoch`. Wyzwalacz bazy odrzuca zapis ucznia podczas aktywnej dzierżawy oraz zapis ze starej epoki po jej zwolnieniu lub wygaśnięciu. Samo odblokowanie edytora w przeglądarce nie wystarcza do obejścia blokady.
- Zapis ucznia przesyła epokę w nagłówku `x-work-edit-epoch`. Po przejęciu edycji starsze wersje aplikacji bez tego nagłówka muszą zostać odświeżone; ich zapisy zostają odrzucone, żeby chronić poprawki.
- Niezapisane szkice ucznia pozostają osobno w tej karcie do skopiowania. Nie są automatycznie nakładane na kod nauczyciela. Należy je skopiować przed opuszczeniem widoku.
- Błąd zapisu, utrata sieci lub brak potwierdzenia odnowienia blokuje edytor nauczyciela i pozostawia jego szkic do skopiowania. Opóźnione żądanie nie może zapisać kodu po wygaśnięciu lub przejęciu dzierżawy.
- Zamknięcie podglądu nie zwalnia dzierżawy równolegle z trwającym zapisem. Blokada wygasa po maksymalnie minucie od ostatniego zapisu lub odnowienia; klient ucznia sprawdza jej stan na serwerze.

## Wdrożenie

Najpierw zastosuj migrację `20261213150000_teacher_work_editing.sql`, następnie opublikuj aplikację. Migracja dodaje pola i funkcje, nie zmienia istniejącego kodu uczniów. Działanie sprawdzono na lokalnym Supabase; migracja produkcyjna wymaga osobnego wdrożenia.

## Weryfikacja

```sh
pnpm typecheck
pnpm test
pnpm exec vitest run --config vitest.db.config.ts tests/db/teacher-work-editing.test.ts tests/db/lessons.test.ts
pnpm exec playwright test --config playwright.auth.config.ts tests/auth/teacher-work-editing.spec.ts
pnpm build
```

Testy wymagają lokalnego Supabase z zastosowaną migracją. Sprawdzają przejęcie, odnowienie, wygaśnięcie, konkurencję podglądów, odebranie uprawnień, stare zapisy po oddaniu edycji i dwie niezależne sesje przeglądarki.
