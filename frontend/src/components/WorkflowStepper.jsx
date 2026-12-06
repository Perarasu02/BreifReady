import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Compass,
  FileCheck2,
  HelpCircle,
  MessageSquareText,
} from "lucide-react";

export default function WorkflowStepper({ hasAnalysis, brief, onJump }) {
  const steps = [
    { id: 1, label: "1. Paste Request", icon: MessageSquareText, active: true },
    { id: 2, label: "2. Review Scope", icon: Compass, active: hasAnalysis },
    { id: 3, label: "3. Check Risks & Ask", icon: ClipboardList, active: hasAnalysis },
    { id: 4, label: "4. Share Brief", icon: FileCheck2, active: hasAnalysis },
  ];

  const reality = brief?.reality_checks || {};
  const confirmedCount = brief?.confirmed?.length || 0;
  const unclearCount = brief?.unclear?.length || 0;
  const missingCount = brief?.missing?.length || 0;
  const totalItems = confirmedCount + unclearCount + missingCount;

  const confirmedPct = totalItems ? Math.round((confirmedCount / totalItems) * 100) : 0;
  const unclearPct = totalItems ? Math.round((unclearCount / totalItems) * 100) : 0;
  const missingPct = totalItems ? Math.max(0, 100 - confirmedPct - unclearPct) : 0;

  const contradictionsCount = (brief?.contradictions || []).filter(
    (c) => c.resolution_status !== "resolved"
  ).length;
  const openQuestionsCount = (brief?.prioritized_questions || []).filter((q) => !q.answered).length;
  const clarityScore = Math.max(0, Math.min(100, Number(reality.clarity_score) || 0));
  const feasibility = reality.overall_feasibility || "Moderate";

  return (
    <div className="space-y-3">
      {/* Friendly Step Progress Bar */}
      <nav
        aria-label="BriefReady workflow steps"
        className="bg-white rounded-xl border border-stone-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
      >
        <span className="text-xs font-semibold text-stone-600">How it works:</span>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            return (
              <React.Fragment key={step.id}>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium ${
                    step.active
                      ? "bg-stone-100 text-stone-900 border border-stone-300"
                      : "bg-stone-50 text-stone-500 border border-stone-200/70"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{step.label}</span>
                </span>
                {idx < steps.length - 1 && (
                  <span className="text-stone-400 text-xs hidden sm:inline" aria-hidden="true">
                    →
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </nav>

      {/* Easy-to-Read Quick Summary Cards */}
      {hasAnalysis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* Card 1: What's Clear vs Unclear */}
          <button
            type="button"
            onClick={() => onJump("buckets")}
            className="text-left bg-white rounded-xl border border-stone-200 hover:border-stone-400 p-4 transition flex flex-col justify-between gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold text-stone-600">Requirements Found</span>
              <span className="text-xs font-bold text-stone-900">{totalItems} total</span>
            </div>
            <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden flex">
              {confirmedPct > 0 && (
                <div className="h-full bg-emerald-700" style={{ width: `${confirmedPct}%` }} />
              )}
              {unclearPct > 0 && (
                <div className="h-full bg-amber-500" style={{ width: `${unclearPct}%` }} />
              )}
              {missingPct > 0 && (
                <div className="h-full bg-rose-600" style={{ width: `${missingPct}%` }} />
              )}
            </div>
            <div className="flex items-center justify-between text-xs text-stone-700">
              <span>{confirmedCount} Clear</span>
              <span>{unclearCount} Unclear</span>
              <span>{missingCount} Missing</span>
            </div>
          </button>

          {/* Card 2: Request Clarity */}
          <button
            type="button"
            onClick={() => onJump("intelligence", "mod-reality")}
            className="text-left bg-white rounded-xl border border-stone-200 hover:border-stone-400 p-4 transition flex flex-col justify-between gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold text-stone-600">Clarity & Feasibility</span>
              <span
                className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                  feasibility === "At Risk"
                    ? "bg-rose-50 text-rose-800 border-rose-200"
                    : feasibility === "High"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-amber-50 text-amber-900 border-amber-200"
                }`}
              >
                {feasibility}
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-stone-900">{clarityScore}%</span>
              <span className="text-xs text-stone-600">
                {clarityScore >= 75 ? "Clear enough to plan" : "Needs client answers"}
              </span>
            </div>
            <span className="text-xs font-medium text-sky-800">View Reality Check →</span>
          </button>

          {/* Card 3: Conflicts */}
          <button
            type="button"
            onClick={() => onJump("intelligence", "mod-conflicts")}
            className="text-left bg-white rounded-xl border border-stone-200 hover:border-stone-400 p-4 transition flex flex-col justify-between gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold text-stone-600">Conflicting Instructions</span>
              {contradictionsCount > 0 ? (
                <AlertTriangle className="w-4 h-4 text-rose-600" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              )}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-stone-900">{contradictionsCount}</span>
              <span className="text-xs text-stone-600">
                {contradictionsCount === 0
                  ? "No conflicts found"
                  : "Unresolved conflict(s)"}
              </span>
            </div>
            <span className="text-xs font-medium text-sky-800">Check Conflicts →</span>
          </button>

          {/* Card 4: Questions to Ask Client */}
          <button
            type="button"
            onClick={() => onJump("intelligence", "mod-priority")}
            className="text-left bg-stone-900 hover:bg-stone-800 text-white rounded-xl p-4 transition flex flex-col justify-between gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold text-stone-300">Questions for Client</span>
              <HelpCircle className="w-4 h-4 text-stone-300" aria-hidden="true" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold">{openQuestionsCount}</span>
              <span className="text-xs text-stone-300">open questions ranked</span>
            </div>
            <span className="text-xs font-medium text-sky-300">Open Question List →</span>
          </button>
        </div>
      )}
    </div>
  );
}
