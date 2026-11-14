'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { FORM_LABEL_BN } from '@/lib/quantity';
import type { Medicine } from '@/lib/types';

/**
 * Medicine search box with keyboard navigation (↑ ↓ Enter Esc).
 * Queries /api/medicines (fuzzy over generic + brand + Bangla aliases).
 */
export default function MedicineAutocomplete({
  onSelect,
  initialQuery = '',
  autoFocus,
  placeholder = 'ওষুধের নাম লিখুন (যেমন napa, azithro)',
}: {
  onSelect: (m: Medicine) => void;
  initialQuery?: string;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const [q, setQ] = useState(initialQuery);
  const [options, setOptions] = useState<Medicine[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const reqId = useRef(0);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setOptions([]);
      return;
    }
    const id = ++reqId.current;
    const t = setTimeout(async () => {
      const res = await fetch(`/api/medicines?q=${encodeURIComponent(term)}`);
      const data = await res.json().catch(() => ({ medicines: [] }));
      if (id === reqId.current) {
        setOptions(data.medicines ?? []);
        setActive(0);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [q]);

  const choose = (m: Medicine) => {
    onSelect(m);
    setOpen(false);
  };

  return (
    <div className="relative">
      <input
        className="input"
        value={q}
        placeholder={placeholder}
        autoFocus={autoFocus}
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!options.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, options.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            choose(options[active]);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && options.length > 0 && (
        <ul id={listId} role="listbox" className="absolute z-30 mt-1 max-h-80 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          {options.map((m, i) => (
            <li
              key={m.id}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(m);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-2 px-4 py-2.5 ${i === active ? 'bg-brand-50' : ''}`}
            >
              <span className="min-w-0 flex-1">
                <span className="font-semibold text-slate-900">{m.brand_name ?? m.generic_name}</span>{' '}
                <span className="text-slate-600">{m.strength}</span>
                <span className="block truncate text-sm text-slate-500">
                  {m.generic_name} · {FORM_LABEL_BN[m.form ?? ''] ?? m.form}
                </span>
              </span>
              {m.is_antibiotic && <AntibioticTag />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AntibioticTag() {
  return <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800">অ্যান্টিবায়োটিক</span>;
}
