import { Button } from '../app/ui/Button';
import type { Messages } from '../i18n/en';
import { TurtleCanvas } from './TurtleCanvas';
import type { TurtleDrawing } from './turtleTypes';

interface Props {
  messages: Messages;
  drawing: TurtleDrawing;
  canSkip: boolean;
  onSkip: () => void;
}

export function TurtlePanel({ messages: t, drawing, canSkip, onSkip }: Props) {
  return (
    <section className="turtle-panel" aria-labelledby="turtle-title">
      <div className="panel-heading">
        <h2 id="turtle-title">{t.turtleTitle}</h2>
      </div>
      <div className="turtle-controls">
        <Button unstyled type="button" className="turtle-skip" disabled={!canSkip} onClick={onSkip}>{t.skipAnimation}</Button>
      </div>
      <div className="turtle-stage">
        <div className="turtle-viewport">
          <TurtleCanvas drawing={drawing} label={t.turtleCanvasLabel} />
        </div>
        {drawing.truncated && <p className="output-notice">{t.turtleTruncated}</p>}
      </div>
    </section>
  );
}
