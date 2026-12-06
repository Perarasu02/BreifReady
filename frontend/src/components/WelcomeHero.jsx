import React from "react";
import { ArrowDown, ArrowUpRight, Check, CircleHelp, FileText, Layers3, Sparkles } from "lucide-react";

export default function WelcomeHero({ onStart }) {
  return (
    <section className="welcome-hero relative isolate overflow-hidden rounded-[2rem] bg-[#17191d] text-white">
      <div className="welcome-hero__glow" aria-hidden="true" />
      <div className="welcome-hero__grid" aria-hidden="true" />

      <div className="relative z-10 grid items-center gap-8 px-6 py-10 sm:px-10 sm:py-12 lg:min-h-[420px] lg:grid-cols-[1.05fr_0.95fr] lg:px-14">
        <div className="max-w-2xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-stone-200 shadow-lg shadow-black/10 backdrop-blur">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-lime-300 text-stone-950">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
            </span>
            Your client conversation, made actionable
          </div>

          <h2 className="max-w-xl text-4xl font-extrabold leading-[1.04] tracking-[-0.045em] text-white sm:text-5xl lg:text-[3.55rem]">
            Start with the chat.
            <span className="block text-lime-300">Leave with clarity.</span>
          </h2>
          <p className="mt-5 max-w-xl text-sm leading-6 text-stone-300 sm:text-base sm:leading-7">
            Turn a client message into a practical scope, uncover risks, and get the questions to ask before you commit to the work.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onStart}
              className="group inline-flex items-center gap-2.5 rounded-xl bg-lime-300 px-5 py-3 text-sm font-bold text-stone-950 shadow-[0_8px_30px_rgba(190,242,100,0.18)] transition hover:-translate-y-0.5 hover:bg-lime-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#17191d]"
            >
              Analyze a request
              <ArrowDown className="h-4 w-4 transition-transform group-hover:translate-y-0.5" aria-hidden="true" />
            </button>
            <span className="text-xs text-stone-400">No account needed · Start with a sample or your own text</span>
          </div>

          <div className="mt-9 flex flex-wrap gap-x-5 gap-y-2 border-t border-white/10 pt-5 text-xs text-stone-300">
            <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-lime-300" /> Clear scope</span>
            <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-lime-300" /> Risks & gaps</span>
            <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-lime-300" /> Client questions</span>
          </div>
        </div>

        <div className="welcome-scene" aria-label="Illustration of a client conversation becoming a project brief">
          <div className="welcome-scene__orbit welcome-scene__orbit--one" aria-hidden="true" />
          <div className="welcome-scene__orbit welcome-scene__orbit--two" aria-hidden="true" />
          <div className="welcome-scene__spark welcome-scene__spark--one" aria-hidden="true">✦</div>
          <div className="welcome-scene__spark welcome-scene__spark--two" aria-hidden="true">✧</div>

          <div className="welcome-float welcome-float--chat">
            <div className="mb-3 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-lime-300" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-400">Client message</span>
              <ArrowUpRight className="ml-auto h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
            </div>
            <p className="text-xs leading-5 text-stone-200">“We need a simple booking site soon, with payments and a doctor dashboard...”</p>
            <div className="mt-3 flex gap-1.5"><span className="h-1 w-12 rounded bg-white/20" /><span className="h-1 w-7 rounded bg-white/10" /></div>
          </div>

          <div className="welcome-document" aria-hidden="true">
            <div className="welcome-document__topline"><span>BRIEFREADY / PROJECT NOTE</span><span className="welcome-document__dot" /></div>
            <div className="welcome-document__title">Project<br />clarity</div>
            <div className="welcome-document__rule" />
            <div className="welcome-document__label">SCOPE SNAPSHOT</div>
            <div className="welcome-document__row"><Layers3 /><span>Confirmed scope</span><b>03</b></div>
            <div className="welcome-document__row"><CircleHelp /><span>Questions to ask</span><b>05</b></div>
            <div className="welcome-document__footer"><span><FileText /> READY TO REVIEW</span><span>01 / 06</span></div>
          </div>

          <div className="welcome-float welcome-float--insight">
            <span className="welcome-insight__icon"><Sparkles className="h-3.5 w-3.5" /></span>
            <span><b>Hidden decision</b><small>Who manages appointments?</small></span>
          </div>
          <div className="welcome-scene__base" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
