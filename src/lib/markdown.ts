export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'bold'; children: Inline[] }
  | { kind: 'italic'; children: Inline[] };

export interface ListItem {
  inline: Inline[];
  children: Inline[][];
}

export type Block =
  | { kind: 'paragraph'; inline: Inline[] }
  | { kind: 'list'; ordered: boolean; start: number; items: ListItem[] }
  | { kind: 'table'; header: Inline[][]; rows: Inline[][][] };

const isWordChar = (ch: string | undefined) => ch !== undefined && /\w/.test(ch);

function findClosing(text: string, marker: string, from: number): number {
  for (let j = from; j < text.length; j++) {
    if (text[j] === '`') {
      const end = text.indexOf('`', j + 1);
      if (end === -1) return -1;
      j = end;
    } else if (text.startsWith(marker, j)) {
      if (marker === '*' && text[j + 1] === '*') {
        j++;
        continue;
      }
      return j;
    }
  }
  return -1;
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let plain = '';
  const flush = () => {
    if (plain) out.push({ kind: 'text', text: plain });
    plain = '';
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i];

    if (ch === '`') {
      const end = text.indexOf('`', i + 1);
      if (end > i) {
        flush();
        out.push({ kind: 'code', text: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    if (text.startsWith('**', i)) {
      const end = findClosing(text, '**', i + 2);
      if (end > i + 2) {
        flush();
        out.push({ kind: 'bold', children: parseInline(text.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    if (ch === '*' && !isWordChar(text[i - 1]) && text[i + 1] !== undefined && !/[\s*]/.test(text[i + 1])) {
      const end = findClosing(text, '*', i + 1);
      if (end > i + 1 && !/\s/.test(text[end - 1]) && !isWordChar(text[end + 1])) {
        flush();
        out.push({ kind: 'italic', children: parseInline(text.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }

    plain += ch;
    i++;
  }

  flush();
  return out;
}

const LIST_LINE = /^(\s*)(-|\d+\.)\s+(.*)$/;
const TOP_LEVEL_INDENT = 1;
const TABLE_RULE = /^\|[\s|:-]+\|$/;

function splitRow(line: string): Inline[][] {
  return line
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => parseInline(cell.trim()));
}

function isBlockStart(line: string): boolean {
  return LIST_LINE.test(line) || line.startsWith('|');
}

export function parseDescription(source: string): Block[] {
  const lines = source.split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i++;
      continue;
    }

    if (line.startsWith('|')) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
      const [header, ...body] = rows.filter((row) => !TABLE_RULE.test(row));
      blocks.push({ kind: 'table', header: splitRow(header), rows: body.map(splitRow) });
      continue;
    }

    const first = LIST_LINE.exec(line);
    if (first && first[1].length <= TOP_LEVEL_INDENT) {
      const ordered = first[2] !== '-';
      const items: ListItem[] = [];
      while (i < lines.length) {
        const match = LIST_LINE.exec(lines[i]);
        if (!match) break;
        const nested = match[1].length > TOP_LEVEL_INDENT;
        if (nested && items.length > 0) {
          items[items.length - 1].children.push(parseInline(match[3]));
        } else if (!nested && (match[2] !== '-') === ordered) {
          items.push({ inline: parseInline(match[3]), children: [] });
        } else {
          break;
        }
        i++;
      }
      blocks.push({ kind: 'list', ordered, start: ordered ? parseInt(first[2], 10) : 1, items });
      continue;
    }

    const paragraph: string[] = [];
    while (i < lines.length && lines[i].trim() !== '' && (paragraph.length === 0 || !isBlockStart(lines[i]))) {
      paragraph.push(lines[i++]);
    }
    blocks.push({ kind: 'paragraph', inline: parseInline(paragraph.join('\n')) });
  }

  return blocks;
}
