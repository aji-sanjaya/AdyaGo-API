import React from 'react';
import { useTheme } from '../../../context/ThemeContext';

export default function HomeSkeleton() {
  const { isDark } = useTheme();

  const shimmerClass = `relative overflow-hidden before:absolute before:inset-0 before:-translate-x-full before:animate-shimmer before:bg-gradient-to-r ${
    isDark
      ? 'before:from-transparent before:via-white/[0.07] before:to-transparent bg-slate-800/40'
      : 'before:from-transparent before:via-slate-400/[0.15] before:to-transparent bg-slate-200/70'
  }`;

  const containerBg = isDark
    ? 'bg-slate-900/80 border-slate-800/80'
    : 'bg-white/95 border-slate-200/90 shadow-sm';

  return (
    <div className="w-full max-w-7xl mx-auto space-y-5 animate-fadeIn pb-20 sm:pb-8">
      {/* 1. Top Bar Skeleton */}
      <div className={`p-4 sm:p-5 rounded-3xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${containerBg}`}>
        <div className="flex items-center gap-3.5">
          <div className={`w-12 h-12 rounded-2xl ${shimmerClass}`} />
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className={`w-36 h-5 rounded-lg ${shimmerClass}`} />
              <div className={`w-20 h-4 rounded-full ${shimmerClass}`} />
            </div>
            <div className={`w-48 h-3 rounded ${shimmerClass}`} />
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className={`w-10 h-10 rounded-xl ${shimmerClass}`} />
          <div className={`w-28 h-10 rounded-xl ${shimmerClass}`} />
          <div className={`w-24 h-10 rounded-xl ${shimmerClass}`} />
        </div>
      </div>

      {/* 2. Context Glance Bar Skeleton */}
      <div className={`p-3 sm:p-4 rounded-2xl border flex items-center gap-2 overflow-hidden ${containerBg}`}>
        <div className={`w-36 h-8 rounded-xl ${shimmerClass}`} />
        <div className={`w-36 h-8 rounded-xl ${shimmerClass}`} />
        <div className={`w-36 h-8 rounded-xl ${shimmerClass}`} />
        <div className={`w-36 h-8 rounded-xl ${shimmerClass}`} />
      </div>

      {/* 3. Greeting Banner Skeleton */}
      <div className={`p-6 rounded-3xl border ${containerBg}`}>
        <div className="space-y-3">
          <div className={`w-32 h-4 rounded-full ${shimmerClass}`} />
          <div className={`w-72 sm:w-96 h-8 rounded-xl ${shimmerClass}`} />
          <div className={`w-64 sm:w-80 h-3.5 rounded ${shimmerClass}`} />
        </div>
      </div>

      {/* 4. Search & Filter Bar Skeleton */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className={`w-full sm:w-96 h-11 rounded-2xl ${shimmerClass}`} />
        <div className="flex items-center gap-2 self-end sm:self-auto">
          <div className={`w-24 h-9 rounded-xl ${shimmerClass}`} />
          <div className={`w-20 h-9 rounded-xl ${shimmerClass}`} />
        </div>
      </div>

      {/* 5. Main Modules Grid Skeleton */}
      <div className="grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((idx) => (
          <div
            key={idx}
            className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${containerBg}`}
          >
            <div className="flex items-start justify-between">
              <div className={`w-14 h-14 rounded-2xl ${shimmerClass}`} />
              <div className={`w-20 h-5 rounded-full ${shimmerClass}`} />
            </div>
            <div className="space-y-2 pt-2">
              <div className={`w-40 h-5 rounded-lg ${shimmerClass}`} />
              <div className={`w-full h-3 rounded ${shimmerClass}`} />
              <div className={`w-2/3 h-3 rounded ${shimmerClass}`} />
            </div>
            <div className="pt-4 border-t border-slate-800/40 flex justify-between">
              <div className={`w-20 h-3 rounded ${shimmerClass}`} />
              <div className={`w-6 h-6 rounded-lg ${shimmerClass}`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
