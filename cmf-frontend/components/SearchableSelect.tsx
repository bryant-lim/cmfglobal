'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import { Search, ChevronDown, MapPin } from 'lucide-react';
import { COUNTRIES } from '@/lib/country-data';
import { clsx } from 'clsx';

interface SearchableSelectProps {
  label?: string;
  value: string;
  onChange: (val: string) => void;
  icon?: any;
  placeholder?: string;
  required?: boolean;
  hasError?: boolean;
  className?: string;
  inputClassName?: string;
}

export default function SearchableSelect({
  label,
  value,
  onChange,
  icon: Icon = MapPin,
  placeholder = 'Select Country',
  required = false,
  hasError = false,
  className = '',
  inputClassName = '',
}: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() =>
    COUNTRIES.filter((c) =>
      c.name.toLowerCase().includes(search.toLowerCase())
    ),
    [search]
  );

  useEffect(() => {
    function handleClickOutside(event: any) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [wrapperRef]);

  return (
    <div className={clsx('space-y-2 relative', className)} ref={wrapperRef}>
      {label && (
        <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
          {label} {required && '*'}
        </label>
      )}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className={clsx(
          'relative w-full pl-11 pr-10 py-3.5 bg-white border rounded-xl outline-none transition-all font-bold text-sm cursor-pointer flex items-center justify-between shadow-sm',
          hasError
            ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
            : isOpen
            ? 'border-[#E63946] ring-4 ring-red-50'
            : 'border-gray-200 hover:border-gray-300',
          inputClassName
        )}
      >
        <div className="flex items-center gap-3 truncate">
          {Icon && <Icon size={16} className="text-gray-400 shrink-0" />}
          <span className={clsx('truncate', value ? 'text-gray-900 font-bold' : 'text-gray-400 font-medium')}>
            {value || placeholder}
          </span>
        </div>
        <ChevronDown size={14} className={clsx('text-gray-400 shrink-0 transition-transform', isOpen && 'rotate-180')} />
      </div>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-200 rounded-2xl shadow-2xl z-[150] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          <div className="p-3 border-b border-gray-100 flex items-center space-x-2">
            <Search size={14} className="text-gray-400" />
            <input
              autoFocus
              className="w-full outline-none text-sm font-medium"
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="max-h-[250px] overflow-y-auto">
            {filtered.map((c) => (
              <div
                key={c.code || c.name}
                onClick={() => {
                  onChange(c.name);
                  setIsOpen(false);
                  setSearch('');
                }}
                className={clsx(
                  'px-5 py-3 text-sm font-bold cursor-pointer transition-colors flex items-center justify-between',
                  value === c.name
                    ? 'bg-red-50 text-[#E63946]'
                    : 'text-gray-600 hover:bg-red-50 hover:text-[#E63946]'
                )}
              >
                <span>{c.name}</span>
                <span className="text-xs text-gray-400">{c.dialCode}</span>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="p-5 text-xs text-gray-400 font-bold text-center">No results found</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
