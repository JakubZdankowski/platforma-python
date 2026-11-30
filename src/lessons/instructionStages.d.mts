export interface InstructionStage { slug: string; title: string; markdown: string }
export interface StagedInstructions { overview: string; stages: InstructionStage[] }
export function parseInstructionStages(markdown: string, filename?: string): StagedInstructions;
