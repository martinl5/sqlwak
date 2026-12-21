'use client';

import { useState } from 'react';
import { SCHEMA } from '@/lib/schema';
import { Database, Table, ChevronDown, ChevronRight, Search, BookOpen } from 'lucide-react';

const PG_DOCS = [
  { label: 'SELECT syntax',                path: 'sql-select.html' },
  { label: 'Functions and operators',      path: 'functions.html' },
  { label: 'Date/time functions',          path: 'functions-datetime.html' },
  { label: 'Formatting (TO_CHAR)',         path: 'functions-formatting.html' },
  { label: 'Aggregate functions',          path: 'functions-aggregate.html' },
  { label: 'Window functions',             path: 'tutorial-window.html' },
  { label: 'WITH queries (CTEs)',          path: 'queries-with.html' },
  { label: 'Data types',                   path: 'datatype.html' },
];

export default function SchemaViewer() {
  const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set(['customers']));
  const [searchTerm, setSearchTerm]         = useState('');

  const toggle = (t: string) => {
    const next = new Set(expandedTables);
    if (next.has(t)) next.delete(t); else next.add(t);
    setExpandedTables(next);
  };

  const filtered = Object.entries(SCHEMA).filter(([t]) =>
    t.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div
      className="h-full flex flex-col overflow-hidden fade-in-up"
      style={{ background: 'var(--lcb-panel)', border: '1px solid var(--lcb-border)', borderRadius: 6 }}
    >
      <div className="px-3 py-3" style={{ borderBottom: '1px solid var(--lcb-border)', background: 'var(--lcb-panel-2)' }}>
        <div className="flex items-center gap-2 mb-2 lcb-header">
          <Database className="w-3.5 h-3.5" style={{ color: 'var(--lcb-gold)' }} />
          <h3 className="text-xs font-semibold uppercase tracking-widest" style={{ fontFamily: 'var(--font-ibm-plex-mono)', color: 'var(--lcb-white)' }}>
            LCB Database Schema
          </h3>
        </div>
        <div className="relative">
          <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2" style={{ color: 'var(--lcb-muted)' }} />
          <input
            type="text"
            placeholder="Search tables…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-6 pr-2 py-1.5 text-xs"
            style={{
              fontFamily: 'var(--font-ibm-plex-mono)',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid var(--lcb-border)',
              borderRadius: 4,
              color: 'var(--lcb-white)',
              outline: 'none',
            }}
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto p-2">
        {filtered.map(([tableName, info]) => (
          <div key={tableName} className="mb-1">
            <button
              onClick={() => toggle(tableName)}
              className="w-full flex items-center gap-2 px-2 py-1.5 text-left transition-colors hover:bg-white/5"
              style={{ borderRadius: 4 }}
            >
              {expandedTables.has(tableName)
                ? <ChevronDown  className="w-3 h-3 flex-shrink-0" style={{ color: 'var(--lcb-gold)' }} />
                : <ChevronRight className="w-3 h-3 flex-shrink-0" style={{ color: 'var(--lcb-muted)' }} />}
              <Table className="w-3 h-3 flex-shrink-0" style={{ color: 'var(--lcb-green)' }} />
              <span className="text-xs font-medium" style={{ fontFamily: 'var(--font-ibm-plex-mono)', color: 'var(--lcb-white)' }}>
                {tableName}
              </span>
              <span className="text-xs" style={{ color: 'var(--lcb-muted)' }}>({info.columns.length})</span>
            </button>

            {expandedTables.has(tableName) && (
              <div
                className="ml-5 mb-2 p-2"
                style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid var(--lcb-border)', borderRadius: 4 }}
              >
                <p className="text-xs mb-2 px-1" style={{ color: 'var(--lcb-muted)', fontFamily: 'var(--font-ibm-plex-mono)' }}>
                  {info.description}
                </p>
                <div className="space-y-0.5">
                  {info.columns.map((col) => (
                    <div key={col.name} className="flex items-start gap-2 px-2 py-0.5 rounded lcb-table-row text-xs">
                      <span style={{ color: col.primaryKey ? '#fbbf24' : col.foreignKey ? '#f472b6' : 'var(--lcb-border)', fontSize: 10, marginTop: 1 }}>
                        {col.primaryKey ? '⬡' : col.foreignKey ? '◈' : '○'}
                      </span>
                      <span
                        className="min-w-[120px]"
                        style={{ fontFamily: 'var(--font-ibm-plex-mono)', color: col.primaryKey ? '#fbbf24' : col.foreignKey ? '#f472b6' : '#7dd3fc' }}
                      >
                        {col.name}
                      </span>
                      <span style={{ fontFamily: 'var(--font-ibm-plex-mono)', color: 'var(--lcb-muted)' }}>{col.type}</span>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => navigator.clipboard.writeText(info.sample)}
                  className="mt-2 px-2 py-0.5 text-xs transition-opacity hover:opacity-70"
                  style={{
                    fontFamily: 'var(--font-ibm-plex-mono)',
                    color: 'var(--lcb-muted)',
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid var(--lcb-border)',
                    borderRadius: 3,
                  }}
                  title="Click to copy"
                >
                  {info.sample}
                </button>
              </div>
            )}
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="text-xs text-center py-6" style={{ color: 'var(--lcb-muted)', fontFamily: 'var(--font-ibm-plex-mono)' }}>
            No tables found
          </p>
        )}
      </div>

      <details className="px-3 py-2" style={{ borderTop: '1px solid var(--lcb-border)' }}>
        <summary
          className="flex items-center gap-2 cursor-pointer text-xs font-semibold uppercase tracking-widest"
          style={{ fontFamily: 'var(--font-ibm-plex-mono)', color: 'var(--lcb-gold)' }}
        >
          <BookOpen className="w-3.5 h-3.5" />
          PostgreSQL reference
        </summary>
        <ul className="mt-2 space-y-1">
          {PG_DOCS.map(({ label, path }) => (
            <li key={path}>
              <a
                href={`https://www.postgresql.org/docs/current/${path}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs underline-offset-2 hover:underline"
                style={{ fontFamily: 'var(--font-ibm-plex-mono)', color: '#7dd3fc' }}
              >
                {label} ↗
              </a>
            </li>
          ))}
        </ul>
      </details>

      <div
        className="px-3 py-2 text-xs"
        style={{ borderTop: '1px solid var(--lcb-border)', color: 'var(--lcb-muted)', fontFamily: 'var(--font-ibm-plex-mono)', background: 'var(--lcb-panel-2)' }}
      >
        {Object.keys(SCHEMA).length} tables · Click to expand · Click query to copy
      </div>
    </div>
  );
}
