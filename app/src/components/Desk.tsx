import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import type { Book } from '../lib/types';
import { Cover } from './Cover';
import { activeRead, progressOf } from '../lib/progress';
import { FORMATS } from '../lib/types';

/** "On the desk": books in progress, with a bookmark ribbon showing how far along you are. */
export function Desk({ books }: { books: Book[] }) {
  if (!books.length) return null;
  return (
    <section className="mb-8" aria-label="Currently reading">
      <h2 className="font-serif text-xl mb-3 px-1">On the desk</h2>
      <div className="flex gap-4 overflow-x-auto no-scrollbar pb-3 -mx-4 px-4 snap-x">
        {books.map((b, i) => {
          const p = progressOf(b);
          const r = activeRead(b);
          return (
            <motion.div key={b.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="snap-start shrink-0">
              <Link to={`/book/${b.id}`} className="paper-card flex gap-3 p-3 w-[270px] relative overflow-hidden">
                <motion.div whileHover={{ rotate: -3, y: -2 }} className="relative">
                  <Cover book={b} className="w-[70px] h-[104px]" />
                  <span className="absolute -top-1 right-2 w-3 bg-accent shadow" style={{ height: 18 + p * 70, clipPath: 'polygon(0 0,100% 0,100% 100%,50% 85%,0 100%)' }} aria-hidden />
                </motion.div>
                <div className="flex-1 min-w-0 flex flex-col">
                  <p className="font-serif font-semibold leading-snug line-clamp-2">{b.title}</p>
                  <p className="text-xs text-muted truncate">{b.authors.join(', ')}</p>
                  <p className="text-[11px] text-muted mt-1">{FORMATS.find((f) => f.id === r?.format)?.icon} {FORMATS.find((f) => f.id === r?.format)?.label}</p>
                  <div className="mt-auto">
                    <div className="h-1.5 rounded-full bg-ink/10 overflow-hidden">
                      <motion.div className="h-full bg-accent" initial={{ width: 0 }} animate={{ width: `${p * 100}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} />
                    </div>
                    <p className="text-[11px] text-muted mt-1">{Math.round(p * 100)}%</p>
                  </div>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
