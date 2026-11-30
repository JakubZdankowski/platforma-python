import { fromMarkdown } from 'mdast-util-from-markdown';

const text = node => node.value ?? node.children?.map(text).join('') ?? '';
const fail = (filename, message) => { throw new Error(`${filename}: ${message}`); };
const trimBlankLines = source => source.replace(/^(?:[\t ]*\r?\n)+/, '').replace(/(?:\r?\n[\t ]*)+$/, '');

/** Explicit, root-level markers only. Stages never create exercises or work records. */
export function parseInstructionStages(markdown, filename = 'Instrukcja') {
  const nodes = fromMarkdown(markdown).children;
  const markers = [];
  const keys = new Set();
  for (const [index, node] of nodes.entries()) {
    if (node.type !== 'html' || !/^\s*<!--\s*stage\s*:/i.test(node.value)) continue;
    const marker = /^\s*<!-- stage:\s*(\{[^\n]*\})\s*-->\s*$/.exec(node.value);
    const heading = nodes[index - 1];
    if (!marker || heading?.type !== 'heading' || heading.depth < 3) fail(filename, 'oznaczenie etapu musi następować po nagłówku ### lub niższym.');
    let settings;
    try { settings = JSON.parse(marker[1]); } catch { fail(filename, 'nieprawidłowe metadane etapu.'); }
    if (!settings || typeof settings.slug !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(settings.slug)) fail(filename, 'nieprawidłowy klucz etapu.');
    if (keys.has(settings.slug)) fail(filename, `powtórzony klucz etapu: ${settings.slug}.`);
    keys.add(settings.slug);
    const title = text(heading).trim();
    if (!title || title.length > 200) fail(filename, 'tytuł etapu musi mieć od 1 do 200 znaków.');
    markers.push({ slug: settings.slug, title, start: heading.position.start.offset, body: node.position.end.offset });
  }
  if (!markers.length) return { overview: '', stages: [] };
  const stages = markers.map((marker, index) => {
    const body = trimBlankLines(markdown.slice(marker.body, markers[index + 1]?.start));
    if (!body.trim()) fail(filename, `uzupełnij treść etapu „${marker.title}”.`);
    return { slug: marker.slug, title: marker.title, markdown: body };
  });
  return { overview: trimBlankLines(markdown.slice(0, markers[0].start)), stages };
}
