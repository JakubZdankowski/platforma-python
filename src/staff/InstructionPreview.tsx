import { useState } from 'react';
import { parseInstructionStages } from '../lessons/instructionStages.mjs';
import { MarkdownInstructions } from '../markdown/MarkdownInstructions';
import { Button } from '../app/ui/Button';

export function InstructionPreview({ markdown }: { markdown: string }) {
  const [slug, setSlug] = useState<string>();
  let instruction;
  try { instruction = parseInstructionStages(markdown); }
  catch (error) { return <><p role="alert">{error instanceof Error ? error.message : 'Sprawdź format etapów.'}</p><MarkdownInstructions markdown={markdown} /></>; }
  const index = Math.max(0, instruction.stages.findIndex(stage => stage.slug === slug));
  const stage = instruction.stages[index];
  if (!stage) return <MarkdownInstructions markdown={markdown} />;
  return <>
    <div className="authoring-stage-navigation" role="group" aria-label="Podgląd etapów">
      <Button size="compact" disabled={index === 0} onClick={() => setSlug(instruction.stages[index - 1]!.slug)}>Poprzedni etap</Button>
      <span>Etap {index + 1} z {instruction.stages.length}</span>
      <Button size="compact" disabled={index === instruction.stages.length - 1} onClick={() => setSlug(instruction.stages[index + 1]!.slug)}>Następny etap</Button>
    </div>
    <h3>{stage.title}</h3>
    {instruction.overview && <details><summary>Wprowadzenie do projektu</summary><MarkdownInstructions markdown={instruction.overview} /></details>}
    <MarkdownInstructions key={stage.slug} markdown={stage.markdown} />
  </>;
}
