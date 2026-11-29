import { motion } from 'framer-motion';
import type { Book } from '../lib/types';
import { Spine } from './Spine';

export function ShelfRow({ label, books, readOnly, onOpen, emptyHint }: { label: string; books: Book[]; readOnly?: boolean; onOpen?: (b: Book) => void; emptyHint?: string }) {
  return (
    <section className="mb-7" aria-label={label}>
      <div className="flex items-center gap-2 mb-2 px-1">
        <span className="brass text-[11px] font-semibold uppercase tracking-[.14em] rounded px-2 py-[2px]">{label}</span>
        <span className="text-xs text-muted">{books.length}</span>
      </div>
      <div className="shelf-back rounded-t-md pt-4 px-2">
        <motion.div layout className="flex items-end gap-[3px] overflow-x-auto no-scrollbar min-h-[176px] pb-0 pr-6 snap-x">
          {books.length === 0 && <p className="self-center text-sm text-[#e7d3b0]/70 italic px-3">{emptyHint ?? 'This shelf is empty.'}</p>}
          {books.map((b) => <Spine key={b.id} book={b} readOnly={readOnly} onOpen={onOpen} />)}
        </motion.div>
      </div>
      <div className="plank" />
    </section>
  );
}
