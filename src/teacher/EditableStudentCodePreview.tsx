import type { AppSupabaseClient } from '../database/supabase';
import { StudentCodePreview } from './StudentCodePreview';
import { useTeacherWorkEditor, type WorkEditTarget } from './useTeacherWorkEditor';
import type { ComponentProps } from 'react';
import { Button } from '../app/ui/Button';

export function EditableStudentCodePreview({ client, target, onEditingChange, ...props }: ComponentProps<typeof StudentCodePreview> & {
  client: AppSupabaseClient; target: WorkEditTarget; onEditingChange: (editing: boolean) => void;
}) {
  const editor = useTeacherWorkEditor(client, target, onEditingChange);
  const editing = editor.mode !== 'viewing';
  return <StudentCodePreview {...props} code={editing && editor.mode !== 'starting' ? editor.code : props.code}
    editable={editor.mode === 'editing'} onChange={editor.change}
    editingNotice={editor.error || (editing ? 'Edycja nauczyciela — uczeń ma teraz kod tylko do odczytu. Zmiany zapisują się automatycznie.' : undefined)}
    editingActions={<>
      {editor.mode === 'viewing' ? <Button type="button" variant="secondary" size="compact" onClick={editor.start}>Edytuj kod ucznia</Button>
        : editor.mode === 'lost' ? <Button type="button" variant="secondary" size="compact" onClick={editor.close}>Zamknij zachowany kod</Button>
          : <>
            <span role="status" className="live-edit-save">{editor.mode === 'starting' ? 'Rozpoczynanie edycji…' : editor.mode === 'finishing' ? 'Kończenie edycji…' : editor.save === 'saving' ? 'Zapisywanie…' : 'Zapisano'}</span>
            <Button type="button" variant="secondary" size="compact" disabled={editor.mode !== 'editing'} onClick={editor.finish}>Zakończ edycję</Button>
          </>}
    </>} />;
}
