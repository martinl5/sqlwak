import { describe, expect, it } from 'vitest';
import { levels } from '@/data/levels';
import { parseDescription, parseInline, type Inline } from '@/lib/markdown';

const text = (t: string): Inline => ({ kind: 'text', text: t });
const code = (t: string): Inline => ({ kind: 'code', text: t });

function walk(inline: Inline[], visit: (node: Inline) => void) {
  for (const node of inline) {
    visit(node);
    if (node.kind === 'bold' || node.kind === 'italic') walk(node.children, visit);
  }
}

describe('parseInline', () => {
  it('reads bold, italic and code', () => {
    expect(parseInline('a **b** and *c* and `d`')).toEqual([
      text('a '),
      { kind: 'bold', children: [text('b')] },
      text(' and '),
      { kind: 'italic', children: [text('c')] },
      text(' and '),
      code('d'),
    ]);
  });

  it('keeps code inside bold', () => {
    expect(parseInline('**`funnel`**: x')).toEqual([
      { kind: 'bold', children: [code('funnel')] },
      text(': x'),
    ]);
  });

  it('leaves asterisks in code, SQL and arithmetic alone', () => {
    expect(parseInline('`COUNT(*)` and `a * b`')).toEqual([code('COUNT(*)'), text(' and '), code('a * b')]);
    expect(parseInline('SUM(x*w) / SUM(y*z)')).toEqual([text('SUM(x*w) / SUM(y*z)')]);
    expect(parseInline('100.0 * x and 2 * y')).toEqual([text('100.0 * x and 2 * y')]);
  });

  it('leaves unclosed markers as text', () => {
    expect(parseInline('**oops and `tick')).toEqual([text('**oops and `tick')]);
  });
});

describe('parseDescription', () => {
  it('keeps line breaks inside a paragraph', () => {
    expect(parseDescription('one\n  • two\nthree')).toEqual([
      { kind: 'paragraph', inline: [text('one\n  • two\nthree')] },
    ]);
  });

  it('reads bullet and numbered lists with nested bullets', () => {
    const blocks = parseDescription('Intro\n- a\n- b\n\n1. first\n   - x\n   - y\n2. second');
    expect(blocks).toEqual([
      { kind: 'paragraph', inline: [text('Intro')] },
      { kind: 'list', ordered: false, start: 1, items: [
        { inline: [text('a')], children: [] },
        { inline: [text('b')], children: [] },
      ] },
      { kind: 'list', ordered: true, start: 1, items: [
        { inline: [text('first')], children: [[text('x')], [text('y')]] },
        { inline: [text('second')], children: [] },
      ] },
    ]);
  });

  it('reads a table and drops its rule row', () => {
    expect(parseDescription('| a | b |\n|---|---|\n| 1 | 2 |')).toEqual([
      { kind: 'table', header: [[text('a')], [text('b')]], rows: [[[text('1')], [text('2')]]] },
    ]);
  });
});

describe('level descriptions', () => {
  it.each(levels)('level $id uses only markdown the panel renders', (level) => {
    expect(level.description).not.toMatch(/```|^#{1,6} |\]\(|^> /m);
    for (const block of parseDescription(level.description)) {
      const cells = block.kind === 'table' ? [...block.header, ...block.rows.flat()]
        : block.kind === 'list' ? block.items.flatMap((item) => [item.inline, ...item.children])
        : [block.inline];
      for (const inline of cells) {
        walk(inline, (node) => {
          if (node.kind === 'text') expect(node.text).not.toMatch(/\*\*|`/);
        });
      }
      if (block.kind === 'table') {
        for (const row of block.rows) expect(row).toHaveLength(block.header.length);
      }
    }
  });

  it('italicises only the emphasis the authors wrote', () => {
    const emphasised: string[] = [];
    for (const level of levels) {
      for (const block of parseDescription(level.description)) {
        const inlines = block.kind === 'paragraph' ? [block.inline]
          : block.kind === 'list' ? block.items.flatMap((item) => [item.inline, ...item.children])
          : [];
        for (const inline of inlines) {
          walk(inline, (node) => {
            if (node.kind === 'italic') emphasised.push(`${level.id}:${node.children.map((c) => (c.kind === 'text' ? c.text : '')).join('')}`);
          });
        }
      }
    }
    expect(emphasised).toEqual(['47:trading', '56:departure dates', '71:row', '77:default']);
  });
});
