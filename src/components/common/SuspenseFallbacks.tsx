import React from 'react';

interface SkeletonProps {
  isDark?: boolean;
  label?: string;
}

export const PanelSkeleton: React.FC<SkeletonProps> = ({ isDark = false }) => (
  <div className="space-y-6 py-4 animate-pulse" aria-busy="true" aria-label="Carregando painel">
    <div
      className={`h-24 rounded-3xl border ${
        isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200'
      }`}
    />
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className={`h-24 rounded-2xl border ${
            isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200'
          }`}
        />
      ))}
    </div>
    <div
      className={`h-64 rounded-3xl border ${
        isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200'
      }`}
    />
  </div>
);

export const PageViewSkeleton: React.FC<SkeletonProps> = ({ isDark = false, label = 'Carregando...' }) => (
  <div className="space-y-6 py-8 animate-pulse" aria-busy="true" aria-label={label}>
    <div
      className={`h-44 rounded-3xl border ${
        isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200'
      }`}
    />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className={`h-64 rounded-3xl border ${
            isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200'
          }`}
        />
      ))}
    </div>
  </div>
);

export const ModalSkeleton: React.FC<SkeletonProps> = ({ isDark = false, label = 'Carregando...' }) => (
  <div
    className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    role="status"
    aria-live="polite"
  >
    <div
      className={`px-5 py-3.5 rounded-2xl border shadow-xl flex items-center gap-3 text-xs font-semibold ${
        isDark
          ? 'bg-slate-900 border-slate-800 text-slate-200'
          : 'bg-white border-slate-200 text-slate-700'
      }`}
    >
      <div className="h-4 w-4 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
      <span>{label}</span>
    </div>
  </div>
);
