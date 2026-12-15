import React from 'react';
import { User } from 'firebase/auth';
import { BookOpen, Check, Mail, Sparkles } from 'lucide-react';
import { SiteControlConfig } from '../types';

interface PricingViewProps {
  user: User | null;
  siteConfig: SiteControlConfig;
  dailyAiLimit: number;
  onRequireAuth: () => void;
}

export function PricingView({
  user,
  siteConfig,
  dailyAiLimit,
  onRequireAuth
}: PricingViewProps) {
  return (
    <div className="flex-1 w-full bg-slate-50/70 dark:bg-[#0B1120] overflow-y-auto custom-scrollbar">
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8 animate-fade-up">
        <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-6">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Free access for everyone
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            No subscriptions, payment cards, or paid upgrades. AI generation uses a daily quota to protect the free AI service limits.
          </p>
        </div>

        <section className="max-w-2xl bg-white dark:bg-[#111827] border-2 border-[#2563EB] rounded-2xl p-5 sm:p-7 shadow-[0_4px_0_0_#2563EB] space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#2563EB]" />
                AI Lab Builder
              </h2>
              <span className="text-[11px] font-mono font-bold text-emerald-600">FREE FOREVER</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">₹0</span>
              <span className="text-xs text-slate-500">/ no subscription</span>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {[
                `${dailyAiLimit} AI lab builds and assistant requests per day`,
                'Interactive physics, circuits, chemistry, optics, and other STEM labs',
                'Save experiments to your Firebase account',
                'CSV, Excel, PDF, JSON, and ZIP exports'
              ].map(item => (
                <li key={item} className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#2563EB] shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {!user ? (
            <button
              type="button"
              onClick={onRequireAuth}
              className="w-full py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold transition-colors"
            >
              Sign in or create a free account
            </button>
          ) : (
            <div className="w-full py-3 rounded-xl bg-blue-50 dark:bg-sky-950/40 border border-blue-200 dark:border-sky-800 text-center text-xs font-bold text-[#2563EB] dark:text-sky-300">
              Your free account is ready
            </div>
          )}
        </section>

        <section className="grid md:grid-cols-12 gap-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
          <div className="md:col-span-7 space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#2563EB]" />
              {siteConfig.aboutTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {siteConfig.aboutDescription}
            </p>
            <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 pt-1">
              {siteConfig.howToUseSteps.map((step, index) => (
                <li key={step} className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-sky-950/60 text-[#2563EB] dark:text-sky-400 font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="md:col-span-5 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-sky-400">
                Free support
              </div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Need help?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Contact us for help with simulations, accounts, or email verification.
              </p>
            </div>
            <a
              href={`mailto:${siteConfig.supportEmail}`}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] text-xs font-mono font-bold text-[#2563EB] dark:text-sky-400 transition-colors break-all"
            >
              <Mail className="w-4 h-4 shrink-0" />
              {siteConfig.supportEmail}
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
