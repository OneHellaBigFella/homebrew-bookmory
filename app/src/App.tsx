import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { TabBar } from './components/TabBar';
import { BookOpenOverlay } from './components/BookOpenOverlay';
import { motionPref, reducedMotionSetting } from './lib/motion';
import LibraryPage from './pages/LibraryPage';

const AddPage = lazy(() => import('./pages/AddPage'));
const BookPage = lazy(() => import('./pages/BookPage'));
const StatsPage = lazy(() => import('./pages/StatsPage'));
const ImportPage = lazy(() => import('./pages/ImportPage'));
const FriendsPage = lazy(() => import('./pages/FriendsPage'));
const FriendShelfPage = lazy(() => import('./pages/FriendShelfPage'));
const MePage = lazy(() => import('./pages/MePage'));

/** Pages turn like leaves of a book. */
function Page({ children }: { children: React.ReactNode }) {
  // The library restores its own scroll position (see LibraryPage).
  useEffect(() => { if (location.pathname !== '/') window.scrollTo(0, 0); }, []);
  return (
    <motion.main
      initial={{ opacity: 0, rotateY: 8, x: 24 }}
      animate={{ opacity: 1, rotateY: 0, x: 0 }}
      exit={{ opacity: 0, rotateY: -6, x: -24 }}
      transition={{ duration: 0.28, ease: [0.3, 0.7, 0.2, 1] }}
      style={{ transformOrigin: 'left center', transformPerspective: 1400 }}
      className="max-w-xl mx-auto px-4 pb-28 safe-top"
    >
      <Suspense fallback={null}>{children}</Suspense>
    </motion.main>
  );
}

export default function App() {
  const location = useLocation();
  const { pref } = motionPref.use();
  return (
    <MotionConfig reducedMotion={reducedMotionSetting(pref)}>
      <AnimatePresence mode="wait" initial={false}>
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<Page><LibraryPage /></Page>} />
          <Route path="/add" element={<Page><AddPage /></Page>} />
          <Route path="/book/:id" element={<Page><BookPage /></Page>} />
          <Route path="/stats" element={<Page><StatsPage /></Page>} />
          <Route path="/import" element={<Page><ImportPage /></Page>} />
          <Route path="/friends" element={<Page><FriendsPage /></Page>} />
          <Route path="/u/:username" element={<Page><FriendShelfPage /></Page>} />
          <Route path="/me" element={<Page><MePage /></Page>} />
          <Route path="*" element={<Page><LibraryPage /></Page>} />
        </Routes>
      </AnimatePresence>
      <TabBar />
      <BookOpenOverlay />
    </MotionConfig>
  );
}
