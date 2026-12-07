import React from 'react';
import type { PublicPage } from '../types/academy';
import { SchoolLogo } from './SchoolLogo';

interface FooterProps {
  onNavigate: (page: PublicPage) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="bg-blue-950 text-blue-100 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-4">
            <div className="inline-flex items-center gap-3">
              <SchoolLogo size="md" variant="white" />
              <div>
                <h2 className="font-display text-lg font-extrabold text-white tracking-tight">
                  KB VIJAIN ACADEMY
                </h2>
                <p className="text-xs text-blue-200">
                  Knowledge · Integrity · Excellence
                </p>
              </div>
            </div>
            <p className="text-sm text-blue-100/85 max-w-md leading-relaxed">
              Dedicated to clear foundational learning, structured classroom mentorship, and
              accessible digital resources for students, teachers, and families.
            </p>
            <p className="text-xs text-blue-200/80">
              Academic Office: Mon–Sat, 8:00 AM – 4:00 PM · admissions@kbvijainacademy.edu
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-3">Academy Pages</h3>
            <ul className="space-y-2.5 text-sm text-blue-100/80">
              <li>
                <button type="button" onClick={() => onNavigate('home')} className="hover:text-white cursor-pointer">
                  Home
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('about')} className="hover:text-white cursor-pointer">
                  About the Academy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('classes')} className="hover:text-white cursor-pointer">
                  Classes
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('subjects')} className="hover:text-white cursor-pointer">
                  Subjects
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-3">Portal & Support</h3>
            <ul className="space-y-2.5 text-sm text-blue-100/80">
              <li>
                <button type="button" onClick={() => onNavigate('materials')} className="hover:text-white cursor-pointer">
                  Study Materials
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('announcements')} className="hover:text-white cursor-pointer">
                  Announcements
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('login')} className="hover:text-white cursor-pointer">
                  Student & Faculty Login
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('contact')} className="hover:text-white cursor-pointer">
                  Contact Office
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-blue-900 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-blue-200/80">
          <span>© {new Date().getFullYear()} KB VIJAIN ACADEMY. All rights reserved.</span>
          <span>Academic Year 2026–2027 · Student, Teacher & Administration Portal</span>
        </div>
      </div>
    </footer>
  );
}
