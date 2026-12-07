import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { PublicPage, UserProfile } from '../types/academy';
import { SchoolLogo } from './SchoolLogo';

interface NavbarProps {
  currentPage: PublicPage;
  onNavigate: (page: PublicPage) => void;
  profile: UserProfile | null;
  isSignedIn: boolean;
}

const PRIMARY_NAV_ITEMS: { id: PublicPage; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'classes', label: 'Classes' },
  { id: 'materials', label: 'Materials' },
  { id: 'announcements', label: 'Announcements' },
];

const MOBILE_ALL_ITEMS: { id: PublicPage; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About the Academy' },
  { id: 'classes', label: 'Classes' },
  { id: 'subjects', label: 'Subjects' },
  { id: 'materials', label: 'Study Materials' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'contact', label: 'Contact' },
];

export function Navbar({ currentPage, onNavigate, profile, isSignedIn }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (page: PublicPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: School Crest + Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="inline-flex items-center gap-2.5 font-display text-base sm:text-lg font-extrabold tracking-tight text-blue-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
        >
          <SchoolLogo size="sm" variant="blue" />
          <span>KB VIJAIN ACADEMY</span>
        </button>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const isActive =
              currentPage === item.id || (item.id === 'classes' && currentPage === 'subjects');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`text-sm font-semibold whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-blue-700 border-blue-700'
                    : 'text-slate-600 border-transparent hover:text-blue-900 hover:border-blue-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action + mobile menu toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav(isSignedIn ? 'dashboard' : 'login')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {isSignedIn
              ? profile
                ? 'My Dashboard'
                : 'Portal Account'
              : 'Portal Login'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg text-slate-700 hover:bg-blue-50 hover:text-blue-800 transition-colors cursor-pointer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1 shadow-lg">
          {MOBILE_ALL_ITEMS.map((item) => {
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full text-left px-3.5 py-3 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => handleNav(isSignedIn ? 'dashboard' : 'login')}
              className="w-full px-4 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
            >
              {isSignedIn ? 'Open My Dashboard' : 'Portal Login / Register'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
