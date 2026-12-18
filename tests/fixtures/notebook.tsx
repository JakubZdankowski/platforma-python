// Isolated notebook harness, including an asynchronous save failure. Never shipped in the app build.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { SiteHeader } from '../../src/app/App';
import { ExercisePage } from '../../src/student/ExercisePage';
import { pl } from '../../src/i18n/pl';
import { sampleExercises } from '../../src/exercises/sampleExercise';
import '../../src/app/styles.css';

const exercises = [sampleExercises[0]!, {
  ...sampleExercises[0]!, id: 'input-test', title: 'Rozmowa', starterCode: 'print("Cześć", input("Jak masz na imię? "))',
  instructionsMarkdown: '### Pobierz imię\n<!-- stage: {"slug":"imie"} -->\n\nZapytaj użytkownika o imię.\n\n### Zmień powitanie\n<!-- stage: {"slug":"powitanie"} -->\n\nZmień tekst powitania.',
}, sampleExercises[1]!];
function NotebookHarness() {
  const [index, setIndex] = useState(0);
  const [codes, setCodes] = useState(() => exercises.map(e => e.starterCode));
  const [completed, setCompleted] = useState(() => exercises.map(() => false));
  const [failSave, setFailSave] = useState(false);
  const [warning, setWarning] = useState<string>();
  const [saved, setSaved] = useState(true);
  useEffect(() => {
    const change = (event: Event) => setFailSave((event as CustomEvent<boolean>).detail);
    window.addEventListener('test-save-failure', change);
    return () => window.removeEventListener('test-save-failure', change);
  }, []);
  return <ExercisePage notebook messages={pl} locale="pl" lessonTitle="Pierwsze programy" exercise={exercises[index]!} exercises={exercises}
    exerciseIndex={index} code={codes[index]!} saveStatus={saved ? 'Zapisano' : 'Zapisywanie…'} completed={completed[index]}
    warning={warning} onChange={code => { setCodes(previous => previous.map((value, i) => i === index ? code : value)); setSaved(false); }}
    onCompletedChange={value => setCompleted(previous => previous.map((old, i) => i === index ? value : old))}
    beforeRun={async () => true} onReset={() => setCodes(previous => previous.map((value, i) => i === index ? exercises[index]!.starterCode : value))}
    onSelect={async next => {
      await new Promise(resolve => setTimeout(resolve, 50));
      if (failSave) { setWarning('Zmiany nie zostały zapisane. Pozostań w bieżącym kroku.'); return; }
      setWarning(undefined); setSaved(true); setIndex(next);
    }} />;
}
createRoot(document.getElementById('root')!).render(<MemoryRouter initialEntries={['/student/exercises/test']}>
  <SiteHeader setHeaderTarget={() => {}} /><NotebookHarness />
</MemoryRouter>);
