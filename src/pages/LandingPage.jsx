import React from 'react';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F6F5F2] text-[#111827] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <a href="#top" className="flex items-center shrink-0" aria-label="SoCalStrays Home">
            <picture>
              <source srcSet="/socalstrays-header-horizontal.webp" type="image/webp" />
              <img
                src="/socalstrays-header-horizontal.png"
                alt="SoCalStrays"
                className="h-10 w-auto object-contain"
              />
            </picture>
          </a>
          <a
            href="https://app.socalstrays.com"
            className="bg-[#111827] text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-full hover:bg-slate-800 transition-colors"
          >
            Open App
          </a>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="grid md:grid-cols-12 gap-10 items-center">
          <div className="md:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-full bg-[#F4A261]/20 text-[#111827] border border-[#F4A261]/40">
              <span className="w-2 h-2 rounded-full bg-[#D95D39]" />
              Launching Soon in Southern California
            </span>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.1]">
              One shared map for SoCal’s strays, fosters, and rescues.
            </h1>

            <p className="text-lg text-slate-600 leading-relaxed max-w-xl">
              SoCalStrays connects neighbors who spot lost or stray animals with verified rescues,
              fosters, and urgent shelter alerts—so fewer animals fall through the cracks.
            </p>

            <div className="pt-2">
              <a
                href="https://app.socalstrays.com"
                className="inline-block bg-[#D95D39] text-white font-bold px-6 py-3.5 rounded-xl shadow-sm hover:bg-[#c5502e] transition-colors"
              >
                Go to App
              </a>
            </div>
          </div>

          <div className="md:col-span-5 flex justify-center">
            <div className="bg-white rounded-3xl p-8 shadow-sm border border-slate-200/80 w-full max-w-sm flex flex-col items-center text-center">
              <picture>
                <source srcSet="/socalstrays-logo-full-transparent.webp" type="image/webp" />
                <img
                  src="/socalstrays-logo-full-transparent.png"
                  alt="SoCalStrays Logo"
                  className="w-48 h-auto object-contain mb-4"
                />
              </picture>
              <p className="text-sm font-semibold text-slate-500">
                Built for Los Angeles &amp; Southern California animal welfare networks.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 flex items-center justify-between text-sm text-slate-500">
          <div className="flex items-center gap-2">
            <img src="/socalstrays-icon.svg" alt="SoCalStrays icon" className="w-5 h-5 object-contain" />
            <span className="font-semibold text-[#111827]">SoCalStrays</span>
          </div>
          <span>&copy; 2026</span>
        </div>
      </footer>
    </div>
  );
}