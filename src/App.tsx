import React, { useCallback, useEffect, useState } from 'react';
import { AuthView } from './components/AuthView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { PortalShell } from './components/PortalShell';
import { PublicPages } from './components/PublicPages';
import { AuthProvider, useAuth } from './context/AuthContext';
import { fetchPublicCatalog } from './services/academyService';
import type {
  AcademyClass,
  Announcement,
  PublicPage,
  StudyMaterial,
  Subject,
} from './types/academy';

const PORTAL_PAGES: PublicPage[] = ['dashboard', 'student-portal', 'teacher-portal', 'admin-portal'];

function parsePageFromHash(): PublicPage {
  if (typeof window === 'undefined') return 'home';
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  const valid: PublicPage[] = [
    'home',
    'about',
    'classes',
    'subjects',
    'materials',
    'announcements',
    'contact',
    'login',
    'dashboard',
    'student-portal',
    'teacher-portal',
    'admin-portal',
  ];
  return valid.includes(raw as PublicPage) ? (raw as PublicPage) : 'home';
}

function isPortalOrLoginPage(
  page: PublicPage
): page is 'login' | 'dashboard' | 'student-portal' | 'teacher-portal' | 'admin-portal' {
  return page === 'login' || PORTAL_PAGES.includes(page);
}

function AcademyAppContent() {
  const { firebaseUser, profile, authReady, needsVerification, connectionOffline } = useAuth();
  const [currentPage, setCurrentPage] = useState<PublicPage>(() => parsePageFromHash());
  const [classes, setClasses] = useState<AcademyClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [hasLiveData, setHasLiveData] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  useEffect(() => {
    const onHashChange = () => setCurrentPage(parsePageFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const includeDrafts = profile?.role === 'teacher' || profile?.role === 'admin';
      const data = await fetchPublicCatalog(includeDrafts);
      setClasses(data.classes);
      setSubjects(data.subjects);
      setMaterials(data.materials);
      setAnnouncements(data.announcements);
      setHasLiveData(data.hasLiveData);
    } catch (err) {
      console.error('Catalog fetch error:', err);
    } finally {
      setLoadingCatalog(false);
    }
  }, [profile?.role]);

  useEffect(() => {
    if (authReady) {
      loadCatalog();
    }
  }, [authReady, loadCatalog]);

  const handleNavigate = (page: PublicPage) => {
    setCurrentPage(page);
    if (typeof window !== 'undefined') {
      const targetHash = page === 'home' ? '#/' : `#/${page}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isPortalRoute = PORTAL_PAGES.includes(currentPage);
  const showDashboard = isPortalRoute && firebaseUser && !needsVerification;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        profile={profile}
        isSignedIn={Boolean(firebaseUser)}
      />

      {connectionOffline && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs font-medium text-amber-900">
          Firestore appears offline. Showing cached or preview data until connectivity returns.
        </div>
      )}

      <main className="flex-1">
        {currentPage === 'login' || (isPortalRoute && (!firebaseUser || needsVerification)) ? (
          <AuthView
            classes={classes}
            intendedPortal={isPortalRoute ? currentPage : undefined}
            onNavigate={handleNavigate}
          />
        ) : showDashboard ? (
          <PortalShell
            requestedPage={currentPage}
            classes={classes}
            subjects={subjects}
            materials={materials}
            announcements={announcements}
            hasLiveData={hasLiveData}
            onRefreshPublic={loadCatalog}
            onNavigate={handleNavigate}
          />
        ) : (
          <PublicPages
            page={isPortalOrLoginPage(currentPage) ? 'home' : currentPage}
            onNavigate={handleNavigate}
            classes={classes}
            subjects={subjects}
            materials={materials}
            announcements={announcements}
            loading={loadingCatalog}
            hasLiveData={hasLiveData}
            isSignedIn={Boolean(firebaseUser)}
          />
        )}
      </main>

      <Footer onNavigate={handleNavigate} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AcademyAppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}
