import React, { useState } from "react";
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  FileSearch,
  GitCompare,
  ListOrdered,
  Loader2,
  RotateCcw,
  Scale,
  SlidersHorizontal,
  Target,
  X,
  XCircle,
} from "lucide-react";
import { formatQuestionsForClient } from "../utils/exportBrief";

const PRIORITY_STYLES = {
  Critical: "bg-rose-50 text-rose-800 border-rose-200",
  High: "bg-amber-50 text-amber-800 border-amber-200",
  Medium: "bg-sky-50 text-sky-900 border-sky-200",
  Low: "bg-stone-100 text-stone-700 border-stone-200",
};

const CLARITY_STATUS_STYLES = {
  Clear: "bg-emerald-50 text-emerald-800 border-emerald-200",
  "Partially Clear": "bg-amber-50 text-amber-900 border-amber-200",
  Incomplete: "bg-orange-50 text-orange-900 border-orange-200",
  "Feasibility Concern": "bg-rose-50 text-rose-800 border-rose-200",
};

const QUICK_SIM_PRESETS = [
  { type: "add", label: "+ Add Automated SMS Alerts", text: "Automated SMS parent alerts" },
  { type: "add", label: "+ Add Admin CSV Export", text: "Role-based admin dashboard with CSV export" },
  { type: "remove", label: "- Remove Payment Flow", text: "Online payment checkout integration" },
];

export default function IntelligenceHub({
  brief,
  onUpdateBrief,
  onSimulateImpact,
  simulating,
}) {
  const [changeType, setChangeType] = useState("modify");
  const [selectedReq, setSelectedReq] = useState("");
  const [simText, setSimText] = useState("");
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  // Hidden requirement inline edit state
  const [editingHiddenIdx, setEditingHiddenIdx] = useState(null);
  const [hiddenDraftTitle, setHiddenDraftTitle] = useState("");
  const [hiddenDraftDesc, setHiddenDraftDesc] = useState("");
  const [hiddenDraftQuestion, setHiddenDraftQuestion] = useState("");
  const [conflictNoteDrafts, setConflictNoteDrafts] = useState({});
  const [conflictNoteErrors, setConflictNoteErrors] = useState({});
  const [questionFeedback, setQuestionFeedback] = useState("");
  const [clipboardError, setClipboardError] = useState("");

  const reality = brief?.reality_checks || {};
  const coverageAudit = reality.coverage_audit || {};
  const reqEvaluations = reality.requirements_evaluation || [];
  const actionableRecs = reality.actionable_recommendations || [];

  const hiddenReqs = brief?.hidden_requirements || [];
  const gaps = brief?.intention_gaps || [];
  const contradictions = brief?.contradictions || [];
  const simulations = brief?.impact_simulations || [];
  const questions = brief?.prioritized_questions || [];

  // Existing requirements options for Impact Simulator selector
  const existingRequirementOptions = Array.from(
    new Set([
      ...(brief?.confirmed || []).map((c) => c.title).filter(Boolean),
      ...(brief?.unclear || []).map((u) => u.title).filter(Boolean),
      ...(brief?.deliverables || []).map((d) => d.title).filter(Boolean),
    ])
  );

  const handleSimulateSubmit = async (e) => {
    e.preventDefault();
    if (!simText.trim() || simulating) return;
    const succeeded = await onSimulateImpact(changeType, simText.trim(), selectedReq);
    if (succeeded) setSimText("");
  };

  const addClarificationQuestion = async (evaluation, relatedFeature = "") => {
    const text = (typeof evaluation === "string" ? evaluation : evaluation.recommended_clarification)?.trim();
    if (!text) return;
    const existing = questions.find((question) => question.question?.trim() === text);
    if (existing) {
      setQuestionFeedback("That clarification is already in the question list.");
      document.getElementById("mod-priority")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const nextQuestions = [
      ...questions,
      {
        id: `q-user-${Date.now()}`,
        rank: questions.length + 1,
        priority: typeof evaluation !== "string" && evaluation.clarity_status === "Feasibility Concern" ? "High" : "Medium",
        question: text,
        reason: typeof evaluation === "string"
          ? "Clarify this ambiguous phrase before confirming project scope."
          : evaluation.explanation || evaluation.completeness_assessment || "Clarify this requirement before confirming scope.",
        related_feature: relatedFeature || (typeof evaluation !== "string" ? evaluation.original_requirement : "") || "Requirement clarification",
        answered: false,
        client_answer: "",
      },
    ];
    const succeeded = await onUpdateBrief({ prioritized_questions: nextQuestions });
    setQuestionFeedback(succeeded ? "Added to Client Decision Prioritizer." : "Could not add the clarification. Please retry.");
    if (succeeded) {
      document.getElementById("mod-priority")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Hidden Requirement Actions: Accept, Edit, Reject
  const handleHiddenStatus = async (idx, nextStatus) => {
    const nextHidden = [...hiddenReqs];
    const target = nextHidden[idx];
    if (!target) return;
    nextHidden[idx] = { ...target, status: nextStatus };

    const updates = { hidden_requirements: nextHidden };

    if (nextStatus === "accepted") {
      // Add to deliverables clearly marked pending_confirmation (never auto-confirmed client req)
      const existingDel = brief?.deliverables || [];
      const alreadyExists = existingDel.some(
        (d) => d.title.toLowerCase() === target.title.toLowerCase()
      );
      if (!alreadyExists) {
        updates.deliverables = [
          ...existingDel,
          {
            id: `del-user-${Date.now()}`,
            title: target.title,
            status: "pending_confirmation",
            source_type: "ai_suggestion",
            completed: false,
          },
        ];
      }
    }

    await onUpdateBrief(updates);
  };

  const startEditHidden = (idx, item) => {
    setEditingHiddenIdx(idx);
    setHiddenDraftTitle(item.title || "");
    setHiddenDraftDesc(item.description || "");
    setHiddenDraftQuestion(item.suggested_question || "");
  };

  const saveEditHidden = async (idx) => {
    const nextHidden = [...hiddenReqs];
    nextHidden[idx] = {
      ...nextHidden[idx],
      title: hiddenDraftTitle.trim(),
      description: hiddenDraftDesc.trim(),
      suggested_question: hiddenDraftQuestion.trim(),
    };
    const succeeded = await onUpdateBrief({ hidden_requirements: nextHidden });
    if (succeeded) setEditingHiddenIdx(null);
  };

  // Contradiction Resolution Actions
  const handleToggleConflictResolved = async (idx) => {
    const next = [...contradictions];
    const isResolved = next[idx].resolution_status === "resolved";
    const note = conflictNoteDrafts[idx] ?? next[idx].resolution_note ?? "";
    if (!isResolved && !note.trim()) {
      setConflictNoteErrors((prev) => ({ ...prev, [idx]: "Record the client's decision before marking this conflict resolved." }));
      document.getElementById(`conflict-note-${idx}`)?.focus();
      return;
    }
    next[idx] = {
      ...next[idx],
      resolution_note: isResolved ? (note.trim() ? note : "") : note.trim(),
      resolution_status: isResolved ? "unresolved" : "resolved",
    };
    setConflictNoteErrors((prev) => ({ ...prev, [idx]: "" }));
    await onUpdateBrief({ contradictions: next });
  };

  const handleConflictNote = async (idx, note) => {
    const next = [...contradictions];
    next[idx] = {
      ...next[idx],
      resolution_note: note,
      resolution_status: note.trim() ? "resolved" : "unresolved",
    };
    await onUpdateBrief({ contradictions: next });
  };

  // Prioritized Questions Actions
  const handleToggleQuestionAnswered = async (idx) => {
    const next = [...questions];
    if (!next[idx].answered && !next[idx].client_answer?.trim()) {
      setQuestionFeedback("Record the client's response before marking that question answered.");
      return;
    }
    next[idx] = { ...next[idx], answered: !next[idx].answered };
    setQuestionFeedback("");
    await onUpdateBrief({ prioritized_questions: next });
  };

  const handleQuestionAnswerText = async (idx, value) => {
    const next = [...questions];
    next[idx] = { ...next[idx], client_answer: value, answered: value.trim().length > 0 };
    setQuestionFeedback("");
    await onUpdateBrief({ prioritized_questions: next });
  };

  const handleCopyQuestions = async () => {
    setClipboardError("");
    try {
      await navigator.clipboard.writeText(formatQuestionsForClient(questions));
      setCopiedQuestions(true);
      setTimeout(() => setCopiedQuestions(false), 2000);
    } catch {
      setClipboardError("Clipboard access failed. Select and copy the questions manually.");
    }
  };

  const priorityCounts = ["Critical", "High", "Medium", "Low"].map((lvl) => ({
    level: lvl,
    count: questions.filter((q) => q.priority === lvl).length,
  }));

  const moduleAnchors = [
    { id: "mod-reality", label: "1. Reality Checker", count: reqEvaluations.length || (reality.concerns || []).length },
    { id: "mod-hidden", label: "2. Hidden Discovery", count: hiddenReqs.length },
    { id: "mod-gaps", label: "3. Intention Gaps", count: gaps.length },
    { id: "mod-conflicts", label: "4. Contradictions", count: contradictions.length },
    { id: "mod-impact", label: "5. Impact Simulator", count: simulations.length },
    { id: "mod-priority", label: "6. Decision Prioritizer", count: questions.length },
  ];

  const coverageChecks = [
    { key: "deliverables_specified", label: "Deliverables" },
    { key: "deadlines_specified", label: "Deadlines" },
    { key: "user_roles_specified", label: "User Roles" },
    { key: "technical_expectations_specified", label: "Tech Stack / Hosting" },
  ];

  return (
    <div className="space-y-5">
      {/* 6-Module Navigation Bar */}
      <nav aria-label="Jump to analysis module" className="sticky top-[72px] z-10 bg-white rounded-xl border border-stone-200 p-3 flex flex-wrap items-center gap-2 shadow-sm">
        <span className="font-mono-code text-[11px] font-semibold uppercase tracking-wider text-stone-500 px-2">
          Jump to module:
        </span>
        {moduleAnchors.map((m) => (
          <a
            key={m.id}
            href={`#${m.id}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-stone-50 hover:bg-stone-100 text-stone-700 hover:text-stone-950 border border-stone-200 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
          >
            <span>{m.label}</span>
            <span className="font-mono-code px-1.5 rounded bg-white text-[10px] font-semibold text-stone-600 border border-stone-200">
              {m.count}
            </span>
          </a>
        ))}
      </nav>

      {/* 1. REQUIREMENT REALITY CHECKER (Full-Width Detailed Audit) */}
      <section id="mod-reality" className="scroll-mt-36 bg-white rounded-xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-stone-100 text-stone-800 border border-stone-200">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900">1. Requirement Reality Checker</h3>
              <p className="text-xs text-stone-500">
                Per-requirement clarity status, completeness audit, and evidence-based feasibility assessment
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-semibold px-3 py-1 rounded border ${
              reality.overall_feasibility === "At Risk"
                ? "bg-rose-50 text-rose-800 border-rose-200"
                : reality.overall_feasibility === "High"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-amber-50 text-amber-800 border-amber-200"
            }`}
          >
            Feasibility: {reality.overall_feasibility || "Moderate"}
          </span>
        </div>

        {/* Scores + 4-Dimension Coverage Audit */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200">
            <div className="flex justify-between text-xs font-semibold text-stone-600 mb-1.5">
              <span>Clarity Index</span>
              <span className="font-mono-code text-stone-900">{reality.clarity_score ?? 0}%</span>
            </div>
            <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-700 rounded-full transition-all duration-500"
                style={{ width: `${reality.clarity_score ?? 0}%` }}
              />
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200">
            <div className="flex justify-between text-xs font-semibold text-stone-600 mb-1.5">
              <span>Spec Completeness</span>
              <span className="font-mono-code text-stone-900">{reality.completeness_score ?? 0}%</span>
            </div>
            <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-700 rounded-full transition-all duration-500"
                style={{ width: `${reality.completeness_score ?? 0}%` }}
              />
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200 flex flex-wrap items-center gap-2">
            {coverageChecks.map((chk) => {
              const ok = Boolean(coverageAudit[chk.key]);
              return (
                <span
                  key={chk.key}
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${
                    ok
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-amber-50 text-amber-900 border-amber-200"
                  }`}
                >
                  {ok ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                  {chk.label}
                </span>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-stone-700 leading-relaxed bg-stone-50 border border-stone-200 rounded-lg p-3">
          {reality.summary}
          {coverageAudit.notes ? ` — ${coverageAudit.notes}` : ""}
        </p>

        {/* Per-Requirement Evaluation Cards */}
        {reqEvaluations.length > 0 && (
          <div className="space-y-2.5">
            <h4 className="font-mono-code text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Requirement-by-Requirement Evaluation ({reqEvaluations.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {reqEvaluations.map((ev, idx) => (
                <div
                  key={ev.id || idx}
                  className="p-3.5 rounded-lg border border-stone-200 bg-stone-50/50 text-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-stone-900 text-sm leading-snug">
                      "{ev.original_requirement}"
                    </span>
                    <span
                      className={`font-mono-code text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                        CLARITY_STATUS_STYLES[ev.clarity_status] || CLARITY_STATUS_STYLES["Partially Clear"]
                      }`}
                    >
                      {ev.clarity_status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-[10px] uppercase px-1.5 py-0.5 rounded bg-stone-200/70 text-stone-700">
                      {ev.requirement_type}
                    </span>
                    {ev.identified_issue && ev.identified_issue !== "None" && (
                      <span className="text-[11px] font-semibold text-rose-800">
                        Issue: {ev.identified_issue}
                      </span>
                    )}
                  </div>
                  <p className="text-stone-600">
                    <strong>Completeness:</strong> {ev.completeness_assessment}
                  </p>
                  {ev.explanation && (
                    <p className="text-stone-700">
                      <strong>Explanation:</strong> {ev.explanation}
                    </p>
                  )}
                  {ev.recommended_clarification && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-stone-900 bg-white p-2 rounded border border-stone-200">
                      <p><strong>Recommended Clarification:</strong> {ev.recommended_clarification}</p>
                      <button type="button" onClick={() => addClarificationQuestion(ev)} className="shrink-0 rounded-md bg-stone-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700">
                        Add to client questions
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Concerns & Actionable Recommendations */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="space-y-2">
            <h4 className="font-mono-code text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Feasibility & Scope Concerns
            </h4>
            {(reality.concerns || []).length === 0 ? (
              <p className="text-xs text-stone-400 italic">No major feasibility concerns flagged.</p>
            ) : (
              (reality.concerns || []).map((c, idx) => (
                <div key={c.id || idx} className="p-3 rounded-lg border border-stone-200 bg-white text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-stone-900">{c.title}</span>
                    <span
                      className={`font-mono-code text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${
                        c.severity === "high"
                          ? "bg-rose-50 text-rose-800 border-rose-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {c.severity}
                    </span>
                  </div>
                  <p className="text-stone-600">{c.detail}</p>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2">
            <h4 className="font-mono-code text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Actionable Recommendations
            </h4>
            {actionableRecs.length === 0 ? (
              <p className="text-xs text-stone-400 italic">No recommendations generated.</p>
            ) : (
              <ul className="space-y-1.5">
                {actionableRecs.map((rec, idx) => (
                  <li
                    key={idx}
                    className="p-2.5 rounded-lg border border-stone-200 bg-stone-50/70 text-xs text-stone-800 flex items-start gap-2"
                  >
                    <span className="font-mono-code text-stone-400 font-semibold">{idx + 1}.</span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Row 2: 2. HIDDEN REQUIREMENT DISCOVERY + 3. CLIENT INTENTION GAP DETECTOR */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 2. Hidden Requirement Discovery Engine */}
        <section id="mod-hidden" className="scroll-mt-36 bg-white rounded-xl border border-stone-200 p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-stone-100 text-stone-800 border border-stone-200">
              <FileSearch className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900">2. Hidden Requirement Discovery Engine</h3>
              <p className="text-xs text-stone-500">
                Overlooked decisions, roles & dependencies — always labeled unconfirmed until client confirms
              </p>
            </div>
          </div>

          {hiddenReqs.length === 0 ? (
            <p className="text-xs text-stone-400 italic">No hidden requirements surfaced.</p>
          ) : (
            <div className="space-y-3">
              {hiddenReqs.map((h, idx) => {
                const isEditing = editingHiddenIdx === idx;
                const status = h.status || "suggested";
                return (
                  <div
                    key={h.id || idx}
                    className={`p-3.5 rounded-lg border text-xs space-y-2 transition ${
                      status === "rejected"
                        ? "border-stone-200 bg-stone-100/60 opacity-60"
                        : status === "accepted"
                        ? "border-emerald-200 bg-emerald-50/30"
                        : "border-stone-200 bg-stone-50/60"
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          aria-label="Hidden requirement title"
                          value={hiddenDraftTitle}
                          onChange={(e) => setHiddenDraftTitle(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-sm font-semibold bg-white border border-stone-300 rounded"
                        />
                        <textarea
                          aria-label="Hidden requirement description"
                          rows={2}
                          value={hiddenDraftDesc}
                          onChange={(e) => setHiddenDraftDesc(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                        />
                        <input
                          type="text"
                          aria-label="Suggested clarification question"
                          value={hiddenDraftQuestion}
                          onChange={(e) => setHiddenDraftQuestion(e.target.value)}
                          placeholder="Clarification question..."
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingHiddenIdx(null)}
                            className="px-2.5 py-1 rounded border border-stone-300 bg-white text-stone-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditHidden(idx)}
                            className="px-2.5 py-1 rounded bg-stone-900 text-white font-semibold cursor-pointer"
                          >
                            Save Edit
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-stone-900 text-sm">{h.title}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`font-mono-code text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${
                                PRIORITY_STYLES[h.potential_importance] || PRIORITY_STYLES.High
                              }`}
                            >
                              {h.potential_importance || "High"}
                            </span>
                            <span className="font-mono-code text-[10px] font-medium uppercase px-2 py-0.5 rounded bg-sky-50 text-sky-900 border border-sky-200">
                              AI Suggestion • Unconfirmed
                            </span>
                          </div>
                        </div>

                        <p className="text-stone-700 leading-relaxed">{h.description}</p>

                        {h.related_original_requirement && (
                          <p className="text-[11px] text-stone-500">
                            <strong>Related to:</strong> "{h.related_original_requirement}"
                          </p>
                        )}
                        {h.reason_for_suggesting && (
                          <p className="text-[11px] text-stone-600">
                            <strong>Why it matters:</strong> {h.reason_for_suggesting}
                          </p>
                        )}
                        {h.suggested_question && (
                          <p className="text-stone-900 bg-white p-2.5 rounded border border-stone-200">
                            <strong>Confirmation Question:</strong> {h.suggested_question}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {status !== "accepted" && (
                            <button
                              type="button"
                              onClick={() => handleHiddenStatus(idx, "accepted")}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
                            >
                              <Check className="w-3 h-3" /> Accept to Checklist (Pending Client)
                            </button>
                          )}
                          {status === "accepted" && (
                            <span className="font-mono-code text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-1 rounded">
                              Accepted to Checklist
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditHidden(idx, h)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" /> Edit
                          </button>
                          {status !== "rejected" ? (
                            <button
                              type="button"
                              onClick={() => handleHiddenStatus(idx, "rejected")}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded border border-stone-300 bg-white text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              <X className="w-3 h-3" /> Reject
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleHiddenStatus(idx, "suggested")}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" /> Restore
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Client Intention Gap Detector */}
        <section id="mod-gaps" className="scroll-mt-36 bg-white rounded-xl border border-stone-200 p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900">3. Client Intention Gap Detector</h3>
              <p className="text-xs text-stone-500">
                Contextual ambiguity detection — interpretations are shown as unconfirmed possibilities
              </p>
            </div>
          </div>

          {gaps.length === 0 ? (
            <p className="text-xs text-stone-400 italic">No contextual ambiguities flagged.</p>
          ) : (
            <div className="space-y-3">
              {gaps.map((g, idx) => (
                <div
                  key={g.id || idx}
                  className="p-3.5 rounded-lg border border-amber-200 bg-amber-50/30 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-stone-900 text-sm">
                      Original phrase:{" "}
                      <span className="font-mono-code px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-200">
                        "{g.vague_phrase}"
                      </span>
                    </span>
                    <span className="font-mono-code text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-white border border-amber-200 text-amber-900">
                      {g.ambiguity_category || "Unclear Scope"}
                    </span>
                  </div>
                  {g.evidence && (
                    <p className="text-[11px] italic text-stone-600">
                      Context: "{g.evidence}"
                    </p>
                  )}
                  {g.explanation && (
                    <p className="text-stone-700">
                      <strong>Why ambiguous:</strong> {g.explanation}
                    </p>
                  )}
                  <div>
                    <p className="text-[11px] font-semibold text-stone-600 mb-1">
                      Possible Interpretations (Unconfirmed):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(g.possible_interpretations || []).map((interp, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-1 rounded bg-white border border-stone-200 text-stone-700 text-[11px]"
                        >
                          {interp}
                        </span>
                      ))}
                    </div>
                  </div>
                  {g.clarification_needed && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-stone-900 bg-white p-2.5 rounded border border-amber-200">
                      <p><strong>Recommended Clarification:</strong> {g.clarification_needed}</p>
                      <button type="button" onClick={() => addClarificationQuestion(g.clarification_needed, g.vague_phrase)} className="shrink-0 rounded-md border border-stone-300 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700">
                        Add to client questions
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 4. CONTRADICTION DETECTOR */}
      <section id="mod-conflicts" className="scroll-mt-36 bg-white rounded-xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">
              <GitCompare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900">4. Contradiction Detector</h3>
              <p className="text-xs text-stone-500">
                Detects internal & cross-revision conflicts, distinguishes real conflicts from unclear items, and tracks resolution
              </p>
            </div>
          </div>
          <span
            className={`font-mono-code text-xs font-semibold px-2.5 py-1 rounded border ${
              contradictions.some((c) => c.resolution_status !== "resolved")
                ? "bg-rose-700 text-white border-rose-700"
                : "bg-emerald-50 text-emerald-800 border-emerald-200"
            }`}
          >
            {contradictions.length > 0
              ? `${contradictions.filter((c) => c.resolution_status !== "resolved").length} Unresolved / ${contradictions.length} Total`
              : "No Conflicts"}
          </span>
        </div>

        {contradictions.length === 0 ? (
          <div className="p-5 rounded-lg border border-dashed border-stone-300 bg-stone-50/70 text-xs text-stone-500 text-center space-y-1">
            <p className="font-semibold text-stone-700">No conflicting instructions detected.</p>
            <p>
              Add a follow-up message in the request panel above to compare new instructions against previous project versions.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {contradictions.map((c, idx) => {
              const isResolved = c.resolution_status === "resolved";
              return (
                <div
                  key={c.id || idx}
                  className={`p-4 rounded-lg border text-xs space-y-3 transition ${
                    isResolved
                      ? "border-emerald-200 bg-emerald-50/30"
                      : "border-rose-200 bg-rose-50/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-stone-900">
                        {c.title || `Conflict #${idx + 1}`}
                      </span>
                      <span className="font-mono-code font-semibold uppercase text-[10px] px-2 py-0.5 rounded bg-white border border-stone-200 text-stone-700">
                        {c.scope === "cross_update" ? "Cross-Update" : "Internal"}
                      </span>
                      <span className="font-mono-code font-semibold uppercase text-[10px] px-2 py-0.5 rounded bg-rose-100 text-rose-900">
                        {c.severity}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleConflictResolved(idx)}
                      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1 rounded border cursor-pointer transition ${
                        isResolved
                          ? "bg-emerald-700 text-white border-emerald-700"
                          : "bg-white text-stone-800 border-stone-300 hover:bg-stone-100"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isResolved ? "Resolved (Click to Reopen)" : "Mark as Resolved"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded-md bg-white border border-stone-200">
                      <p className="font-mono-code text-[10px] font-semibold uppercase text-stone-400 mb-0.5">
                        Original Statement
                      </p>
                      <p className="text-stone-800 font-medium">"{c.statement_a}"</p>
                    </div>
                    <div className="p-2.5 rounded-md bg-white border border-stone-200">
                      <p className="font-mono-code text-[10px] font-semibold uppercase text-stone-400 mb-0.5">
                        Conflicting Statement
                      </p>
                      <p className="text-stone-800 font-medium">"{c.statement_b}"</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <p className="text-stone-800 bg-white rounded-md p-2.5 border border-stone-200">
                      <strong>Inconsistency:</strong> {c.explanation}
                    </p>
                    <p className="text-stone-800 bg-white rounded-md p-2.5 border border-stone-200">
                      <strong>Potential Project Impact:</strong> {c.potential_impact}
                    </p>
                  </div>

                  {c.clarification_question && (
                    <p className="text-stone-900 bg-white rounded-md p-2.5 border border-stone-200">
                      <strong>Recommended Clarification Question:</strong> {c.clarification_question}
                    </p>
                  )}

                    <input
                    id={`conflict-note-${idx}`}
                    type="text"
                    value={conflictNoteDrafts[idx] ?? c.resolution_note ?? ""}
                    onChange={(e) => {
                      setConflictNoteDrafts((prev) => ({ ...prev, [idx]: e.target.value }));
                      if (e.target.value.trim()) setConflictNoteErrors((prev) => ({ ...prev, [idx]: "" }));
                    }}
                    onBlur={(e) => {
                      const note = e.target.value;
                      if (note !== (c.resolution_note || "")) {
                        handleConflictNote(idx, note);
                      }
                    }}
                    placeholder="Record client's final decision to resolve this conflict..."
                    className="w-full px-3 py-2 text-xs bg-white border border-stone-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                  />
                  {conflictNoteErrors[idx] && <p role="alert" className="text-rose-800">{conflictNoteErrors[idx]}</p>}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. REQUIREMENT IMPACT SIMULATOR */}
      <section id="mod-impact" className="scroll-mt-36 bg-white rounded-xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-sky-50 text-sky-800 border border-sky-200">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900">5. Requirement Impact Simulator</h3>
              <p className="text-xs text-stone-500">
                Select an existing requirement and describe a proposed change to inspect component, dependency, frontend, backend & DB impacts
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase text-stone-400 mr-1">Presets:</span>
            {QUICK_SIM_PRESETS.map((preset, i) => (
              <button
                key={i}
                type="button"
                disabled={simulating}
                onClick={() => {
                  setChangeType(preset.type);
                  setSimText(preset.text);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-md bg-stone-50 hover:bg-stone-100 text-stone-700 border border-stone-300 transition cursor-pointer disabled:opacity-50"
              >
                <Activity className="w-3 h-3 text-sky-700" />
                {preset.label.replace(/^[-+]\s*/, "Use: ")}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSimulateSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <select
            aria-label="Change type"
            value={changeType}
            onChange={(e) => setChangeType(e.target.value)}
            className="md:col-span-2 px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white font-semibold text-stone-800"
          >
            <option value="add">Add</option>
            <option value="modify">Modify</option>
            <option value="remove">Remove</option>
          </select>

          <select
            aria-label="Requirement affected by this change"
            value={selectedReq}
            onChange={(e) => setSelectedReq(e.target.value)}
            className="md:col-span-4 px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white text-stone-800"
          >
            <option value="">Target: New / Entire Project Scope</option>
            {existingRequirementOptions.map((opt, idx) => (
              <option key={idx} value={opt}>
                Target: {opt}
              </option>
            ))}
          </select>

          <input
            aria-label="Describe proposed requirement change"
            type="text"
            value={simText}
            onChange={(e) => setSimText(e.target.value)}
            placeholder="Describe proposed change (e.g. Add separate parent login with OTP)..."
            className="md:col-span-4 px-3.5 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          />

          <button
            type="submit"
            disabled={simulating || !simText.trim()}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-800 text-white text-sm font-semibold hover:bg-sky-900 disabled:opacity-50 transition cursor-pointer"
          >
            {simulating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Activity className="w-4 h-4" />}
            {simulating ? "Simulating..." : "Simulate"}
          </button>
        </form>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {simulations.length === 0 && (
            <p className="lg:col-span-2 rounded-lg border border-dashed border-stone-300 bg-stone-50 p-4 text-xs text-stone-600">
              No simulations yet. Choose a change type, optionally select a requirement, describe the proposed change, then click <strong>Simulate</strong>. Preset buttons fill the form for review.
            </p>
          )}
          {simulations.map((sim, idx) => (
            <div
              key={sim.id || idx}
              className="p-4 rounded-lg border border-stone-200 bg-stone-50/60 text-xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-bold text-stone-900 text-sm">{sim.scenario}</span>
                  {sim.selected_requirement && (
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Target requirement: <strong>{sim.selected_requirement}</strong>
                    </p>
                  )}
                </div>
                <span className="font-mono-code text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-sky-50 text-sky-900 border border-sky-200 shrink-0">
                  {sim.change_type}
                </span>
              </div>

              {(sim.affected_components?.length > 0 || sim.affected_features?.length > 0) && (
                <p className="text-stone-700">
                  <strong>Affected Components:</strong>{" "}
                  {(sim.affected_components || sim.affected_features).join(", ")}
                </p>
              )}

              {sim.dependencies?.length > 0 && (
                <p className="text-stone-700">
                  <strong>Dependencies:</strong> {sim.dependencies.join(", ")}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {sim.frontend_modifications?.length > 0 && (
                  <div className="p-2.5 rounded bg-white border border-stone-200">
                    <p className="font-mono-code text-[10px] font-semibold uppercase text-stone-500 mb-1">
                      Frontend Changes
                    </p>
                    <ul className="list-disc list-inside space-y-0.5 text-stone-700">
                      {sim.frontend_modifications.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {sim.backend_modifications?.length > 0 && (
                  <div className="p-2.5 rounded bg-white border border-stone-200">
                    <p className="font-mono-code text-[10px] font-semibold uppercase text-stone-500 mb-1">
                      Backend Changes
                    </p>
                    <ul className="list-disc list-inside space-y-0.5 text-stone-700">
                      {sim.backend_modifications.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {sim.database_modifications?.length > 0 && (
                  <div className="p-2.5 rounded bg-white border border-stone-200">
                    <p className="font-mono-code text-[10px] font-semibold uppercase text-stone-500 mb-1">
                      Database Impact
                    </p>
                    <ul className="list-disc list-inside space-y-0.5 text-stone-700">
                      {sim.database_modifications.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {sim.estimated_timeline_effect && (
                <p className="text-stone-700">
                  <strong>Timeline Estimate:</strong> {sim.estimated_timeline_effect}
                </p>
              )}
              <p className="text-stone-800 bg-white p-2.5 rounded border border-stone-200">
                <strong>Scope Impact (Estimate):</strong> {sim.estimated_scope_impact}
              </p>
              {sim.recommendation && (
                <p className="text-sky-900 font-medium">Recommendation: {sim.recommendation}</p>
              )}
              {sim.risks_and_tradeoffs?.length > 0 && (
                <p className="text-amber-900"><strong>Risks & trade-offs:</strong> {sim.risks_and_tradeoffs.join("; ")}</p>
              )}
              {sim.new_questions_to_ask?.length > 0 && (
                <div className="text-stone-700">
                  <strong>Questions raised by this change:</strong>
                  <ul className="list-disc list-inside mt-1">{sim.new_questions_to_ask.map((question, i) => <li key={i}>{question}</li>)}</ul>
                </div>
              )}
              {sim.disclaimer && (
                <p className="text-[11px] text-stone-400 italic">{sim.disclaimer}</p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 6. CLIENT DECISION PRIORITIZER */}
      <section id="mod-priority" className="scroll-mt-36 bg-white rounded-xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ListOrdered className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900">6. Client Decision Prioritizer</h3>
              <p className="text-xs text-stone-500">
                Ranked clarification queue — confirm critical blockers before sending a quote
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
                <div className="hidden sm:flex items-center gap-1.5 mr-2">
              {priorityCounts.map((p) => (
                <span
                  key={p.level}
                  className={`font-mono-code text-[10px] font-semibold px-2 py-0.5 rounded border ${PRIORITY_STYLES[p.level]}`}
                >
                  {p.level}: {p.count}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={handleCopyQuestions}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 transition cursor-pointer"
            >
              {copiedQuestions ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedQuestions ? "Copied Open Questions!" : "Copy Questions for Client"}
            </button>
          </div>
        </div>
        {questionFeedback && <p role="status" className="text-xs text-stone-700">{questionFeedback}</p>}
        {clipboardError && <p role="alert" className="text-xs text-rose-800">{clipboardError}</p>}

        <div className="space-y-2.5">
          {questions.map((q, idx) => (
            <div
              key={q.id || idx}
              className={`p-4 rounded-lg border text-xs space-y-2.5 transition ${
                q.answered
                  ? "border-emerald-200 bg-emerald-50/30"
                  : "border-stone-200 bg-stone-50/60"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <input
                    id={`question-answered-${q.id || idx}`}
                    type="checkbox"
                    checked={Boolean(q.answered)}
                    aria-label={`Mark question ${q.rank} as answered`}
                    onChange={() => handleToggleQuestionAnswered(idx)}
                    className="mt-1 rounded border-stone-300 text-stone-900 focus:ring-sky-700 cursor-pointer"
                  />
                  <div>
                    <label htmlFor={`question-answered-${q.id || idx}`}
                      className={`font-semibold text-sm ${q.answered ? "line-through text-stone-400" : "text-stone-900"}`}
                    >
                      <span className="font-mono-code text-stone-400 mr-1.5">#{q.rank}</span>
                      {q.question}
                    </label>
                    <p className="text-stone-600 mt-0.5 leading-relaxed">{q.reason}</p>
                  </div>
                </div>
                <span
                  className={`font-mono-code text-[11px] font-semibold px-2.5 py-0.5 rounded border shrink-0 ${
                    PRIORITY_STYLES[q.priority] || PRIORITY_STYLES.Medium
                  }`}
                >
                  {q.priority}
                </span>
              </div>

              <div className="pl-6">
                <input
                  aria-label={`Client answer for question ${q.rank}`}
                  type="text"
                  defaultValue={q.client_answer || ""}
                  onBlur={(e) => {
                    if (e.target.value !== (q.client_answer || "")) {
                      handleQuestionAnswerText(idx, e.target.value);
                    }
                  }}
                  placeholder="Record client's confirmed answer here..."
                  className="w-full px-3 py-2 text-xs bg-white border border-stone-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
