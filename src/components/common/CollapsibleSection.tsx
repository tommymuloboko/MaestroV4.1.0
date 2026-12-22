import { useState, type ReactNode } from 'react';
import { Collapse } from '@mantine/core';
import { IconChevronDown, type TablerIcon } from '@tabler/icons-react';
import './collapsibleSection.css';

const storageKey = (id: string) => 'maestro_section_' + id;

function readOpen(id: string, fallback: boolean) {
  try {
    const stored = localStorage.getItem(storageKey(id));
    return stored === null ? fallback : stored === '1';
  } catch {
    return fallback;
  }
}

/**
 * A panel whose body opens and closes from its header row. The header shows
 * a short summary so the key number is visible while collapsed. Open/closed
 * state is remembered per section on this PC.
 */
export function CollapsibleSection({
  id, title, icon: Icon, summary, actions, defaultOpen = false, className = '', children,
}: {
  id: string;
  title: ReactNode;
  icon?: TablerIcon;
  summary?: ReactNode;
  actions?: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(() => readOpen(id, defaultOpen));
  const toggle = () => {
    setOpen(!open);
    try { localStorage.setItem(storageKey(id), open ? '0' : '1'); } catch { /* storage unavailable */ }
  };
  return (
    <section className={'cs-section ' + className} data-open={open}>
      <div className="cs-head">
        <button type="button" className="cs-toggle" aria-expanded={open} onClick={toggle}>
          {Icon && <Icon className="cs-icon" />}
          <span className="cs-title">{title}</span>
          {summary != null && <span className="cs-summary">{summary}</span>}
          <IconChevronDown className="cs-chevron" />
        </button>
        {actions && <div className="cs-actions">{actions}</div>}
      </div>
      <Collapse in={open}>
        <div className="cs-body">{children}</div>
      </Collapse>
    </section>
  );
}
