'use client';

import { ChevronLeft, ChevronRight, List, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type Section = { reportKey: string; title: string };

export function useReadingSize() {
  const [size, setSize] = useState(16);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem('stockdepth.readingSize'));
      if ([14, 16, 18, 20].includes(saved)) setSize(saved);
    } catch { /* Private browsing may disable storage. */ }
  }, []);
  function resize(value: number) {
    setSize(value);
    try { localStorage.setItem('stockdepth.readingSize', String(value)); } catch { /* Keep the session preference. */ }
  }
  return { size, resize };
}

function label(section: Section) {
  return section.reportKey === 'progress' ? 'Interactions' : section.title;
}

export function ReportNavigation({ reports, active, select, preload, reading }: {
  reports: Section[];
  active: string;
  select: (key: string) => void;
  preload?: (key: string) => void;
  reading: ReturnType<typeof useReadingSize>;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const index = reports.findIndex(item => item.reportKey === active);
  useEffect(() => {
    const node = rail.current;
    const tab = node?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (node && tab) node.scrollLeft = tab.offsetLeft - (node.clientWidth - tab.offsetWidth) / 2;
  }, [active, reports.length]);
  if (!reports.length) return null;

  return (
    <nav aria-label="Report sections" className="reader-nav">
      <label className="reader-index" title="All report sections">
        <List size={17} />
        <span className="reader-count">{index + 1} / {reports.length}</span>
        <span className="reader-current">{reports[index] && label(reports[index])}</span>
        <select aria-label="Jump to report section" value={active} onChange={event => select(event.target.value)}>
          {reports.map((item, i) => <option key={item.reportKey} value={item.reportKey}>{i + 1}. {label(item)}</option>)}
        </select>
      </label>
      <div className="reader-tabs" ref={rail}>
        {reports.map(item => (
          <button key={item.reportKey} type="button" title={label(item)}
            aria-pressed={active === item.reportKey}
            onClick={() => select(item.reportKey)}
            onPointerEnter={() => active !== item.reportKey && preload?.(item.reportKey)}
            onFocus={() => active !== item.reportKey && preload?.(item.reportKey)}>
            {label(item)}
          </button>
        ))}
      </div>
      {reports.length > 1 && <div className="reader-step">
        <button type="button" aria-label="Previous section" disabled={index <= 0}
          onClick={() => select(reports[index - 1].reportKey)}><ChevronLeft size={16} /></button>
        <button type="button" aria-label="Next section" disabled={index < 0 || index === reports.length - 1}
          onClick={() => select(reports[index + 1].reportKey)}><ChevronRight size={16} /></button>
      </div>}
      {active !== 'progress' && <div className="reader-size" aria-label="Reading size" role="group">
        <button type="button" disabled={reading.size <= 14} aria-label="Decrease text size"
          onClick={() => reading.resize(reading.size - 2)}><Minus size={13} /></button>
        <span aria-live="polite">{reading.size}</span>
        <button type="button" disabled={reading.size >= 20} aria-label="Increase text size"
          onClick={() => reading.resize(reading.size + 2)}><Plus size={13} /></button>
      </div>}
    </nav>
  );
}
