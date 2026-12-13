import { createRoot } from 'react-dom/client';
import { MarkdownInstructions } from '../../src/markdown/MarkdownInstructions';
import '../../src/app/styles.css';
import '../../src/student/notebook.css';

const markdown = 'Użyj `print()`.\n\n```python\nfor i in range(3):\n    print("Żółw <&>", i)\n\n```\n\n    print("drugi przykład")\n\n<pre>Zwykły tekst</pre>';

createRoot(document.getElementById('root')!).render(
  <div className="notebook-instructions"><MarkdownInstructions markdown={markdown} /></div>,
);
