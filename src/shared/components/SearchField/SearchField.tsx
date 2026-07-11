import type { ChangeEvent, ReactNode } from 'react';
import { useState } from 'react';
import { useDebouncedCallback } from '@/shared/hooks';

interface SearchFieldProps {
  id?: string;
  value?: string;
  onSearch: (term: string) => void;
  placeholder?: string;
  delay?: number;
  autoFocus?: boolean;
  icon?: ReactNode;
  ariaLabel?: string;
}

export function SearchField({
  id,
  value = '',
  onSearch,
  placeholder,
  delay = 300,
  autoFocus,
  icon,
  ariaLabel,
}: SearchFieldProps) {
  const [term, setTerm] = useState(value);
  const debouncedSearch = useDebouncedCallback(onSearch, delay);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setTerm(event.target.value);
    debouncedSearch(event.target.value);
  }

  return (
    <div className="relative">
      <input
        id={id}
        type="search"
        value={term}
        onChange={handleChange}
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        className={`w-full rounded-md border border-slate-300 py-2 text-slate-800 focus:border-primary-600 focus:outline-none ${icon ? 'pl-9 pr-3' : 'px-3'}`}
      />
      {icon && (
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2 text-slate-400">
          {icon}
        </div>
      )}
    </div>
  );
}
