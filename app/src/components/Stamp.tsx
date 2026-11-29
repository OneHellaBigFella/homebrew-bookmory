import { motion, AnimatePresence } from 'framer-motion';

/** A library "FINISHED" stamp slammed onto the page when you finish a book. */
export function Stamp({ show, text }: { show: boolean; text: string }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center pointer-events-none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }}>
          <motion.div initial={{ scale: 2.6, rotate: -4, opacity: 0 }} animate={{ scale: 1, rotate: -12, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}
            className="border-[5px] border-accent text-accent rounded-lg px-6 py-3 font-serif font-bold text-3xl tracking-widest uppercase bg-card/80 backdrop-blur-sm text-center">
            Finished
            <div className="text-sm tracking-[.3em] font-sans font-semibold">{text}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
