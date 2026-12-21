'use client';

import { Fragment, useMemo } from 'react';
import { parseDescription, type Inline } from '@/lib/markdown';

function Inlines({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((node, i) => {
        switch (node.kind) {
          case 'text':
            return <Fragment key={i}>{node.text}</Fragment>;
          case 'code':
            return (
              <code
                key={i}
                style={{
                  color: 'var(--lcb-gold)',
                  background: 'rgba(201,168,76,0.08)',
                  borderRadius: 2,
                  padding: '0 3px',
                }}
              >
                {node.text}
              </code>
            );
          case 'bold':
            return (
              <strong key={i} style={{ fontWeight: 600, opacity: 1 }}>
                <Inlines nodes={node.children} />
              </strong>
            );
          case 'italic':
            return (
              <em key={i}>
                <Inlines nodes={node.children} />
              </em>
            );
        }
      })}
    </>
  );
}

export default function LevelDescription({ text }: { text: string }) {
  const blocks = useMemo(() => parseDescription(text), [text]);

  return (
    <div
      className="text-xs leading-5 space-y-2 overflow-y-auto"
      tabIndex={0}
      role="region"
      aria-label="Level description"
      style={{
        maxHeight: '38vh',
        color: 'var(--lcb-white)',
        opacity: 0.8,
        fontFamily: 'var(--font-ibm-plex-mono)',
      }}
    >
      {blocks.map((block, i) => {
        if (block.kind === 'paragraph') {
          return (
            <p key={i} style={{ whiteSpace: 'pre-wrap' }}>
              <Inlines nodes={block.inline} />
            </p>
          );
        }
        if (block.kind === 'list') {
          const List = block.ordered ? 'ol' : 'ul';
          return (
            <List
              key={i}
              start={block.ordered ? block.start : undefined}
              className={block.ordered ? 'list-decimal pl-5' : 'list-disc pl-5'}
            >
              {block.items.map((item, j) => (
                <li key={j}>
                  <Inlines nodes={item.inline} />
                  {item.children.length > 0 && (
                    <ul className="list-disc pl-4">
                      {item.children.map((child, k) => (
                        <li key={k}>
                          <Inlines nodes={child} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </List>
          );
        }
        return (
          <table key={i} className="border-collapse">
            <thead>
              <tr>
                {block.header.map((cell, j) => (
                  <th
                    key={j}
                    className="px-2 py-1 text-left font-semibold"
                    style={{ border: '1px solid var(--lcb-border)' }}
                  >
                    <Inlines nodes={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, j) => (
                <tr key={j}>
                  {row.map((cell, k) => (
                    <td key={k} className="px-2 py-1" style={{ border: '1px solid var(--lcb-border)' }}>
                      <Inlines nodes={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        );
      })}
    </div>
  );
}
