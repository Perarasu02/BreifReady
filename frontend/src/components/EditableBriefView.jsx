import React, { useEffect, useState } from "react";
import { Check, CheckSquare, ClipboardCopy, Download, FileCheck2, Plus, Save, Trash2 } from "lucide-react";
import { downloadBriefAsPdf, formatBriefAsMarkdown } from "../utils/exportBrief";

export default function EditableBriefView({ bundle, onUpdateBrief }) {
  const brief = bundle?.brief || {};
  const project = bundle?.project || {};
  const [objectives, setObjectives] = useState(brief.objectives || "");
  const [userNotes, setUserNotes] = useState(brief.user_notes || "");
  const [newDeliverable, setNewDeliverable] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setObjectives(brief.objectives || "");
    setUserNotes(brief.user_notes || "");
  }, [brief.objectives, brief.user_notes, project?.id]);

  const deliverables = brief.deliverables || [];
  const completedCount = deliverables.filter((d) => d.completed).length;
  const deliverablesPct = deliverables.length
    ? Math.round((completedCount / deliverables.length) * 100)
    : 0;

  const handleSaveTextFields = async () => {
    setSaving(true);
    try {
      const succeeded = await onUpdateBrief({
        objectives,
        user_notes: userNotes,
      });
      if (succeeded) {
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 2000);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDeliverable = async (idx) => {
    const next = [...deliverables];
    next[idx] = { ...next[idx], completed: !next[idx].completed };
    await onUpdateBrief({ deliverables: next });
  };

  const handleToggleDeliverableStatus = async (idx) => {
    const next = [...deliverables];
    const current = next[idx].status === "confirmed" ? "pending_confirmation" : "confirmed";
    next[idx] = { ...next[idx], status: current };
    await onUpdateBrief({ deliverables: next });
  };

  const handleDeleteDeliverable = async (idx) => {
    const next = [...deliverables];
    next.splice(idx, 1);
    await onUpdateBrief({ deliverables: next });
  };

  const handleAddDeliverable = async (e) => {
    e.preventDefault();
    if (!newDeliverable.trim()) return;
    const next = [
      ...deliverables,
      {
        id: `del-user-${Date.now()}`,
        title: newDeliverable.trim(),
        status: "confirmed",
        source_type: "client_stated",
        completed: false,
      },
    ];
    await onUpdateBrief({ deliverables: next });
    setNewDeliverable("");
  };

  const handleCopyBrief = async () => {
    const markdown = formatBriefAsMarkdown({
      ...bundle,
      brief: { ...brief, objectives, user_notes: userNotes },
    });
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPdf = () => {
    downloadBriefAsPdf({
      ...bundle,
      brief: { ...brief, objectives, user_notes: userNotes },
    });
  };

  const openQuestionsCount = (brief.prioritized_questions || []).filter((q) => !q.answered).length;

  return (
    <div className="space-y-5">
      {/* Classic Printed Proposal / Scope Document Header */}
      <div className="bg-white rounded-xl border border-stone-300 shadow-2xs p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="p-2.5 rounded-lg bg-stone-900 text-white">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono-code text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200">
                Client Scope Document
              </span>
              <span className="font-mono-code text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                Editable Draft
              </span>
            </div>
            <h3 className="text-lg font-bold tracking-tight text-stone-950 mt-1">
              {project.title}
              {project.client_name ? ` — ${project.client_name}` : ""}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSaveTextFields}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savedNotice ? "Saved!" : saving ? "Saving..." : "Save Edits"}
          </button>
          <button
            type="button"
            onClick={handleCopyBrief}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-stone-100 hover:bg-stone-200 text-stone-900 text-xs font-semibold transition cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
            {copied ? "Copied Markdown!" : "Copy Brief"}
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 text-white hover:bg-stone-800 text-xs font-semibold transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-stone-200 p-4">
          <p className="text-xs font-medium text-stone-500">Confirmed</p>
          <p className="font-mono-code text-2xl font-bold text-emerald-700 mt-0.5">
            {brief.confirmed?.length || 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-stone-200 p-4">
          <p className="text-xs font-medium text-stone-500">Unclear / Missing</p>
          <p className="font-mono-code text-2xl font-bold text-amber-700 mt-0.5">
            {(brief.unclear?.length || 0) + (brief.missing?.length || 0)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-stone-200 p-4">
          <p className="text-xs font-medium text-stone-500">Contradictions</p>
          <p className="font-mono-code text-2xl font-bold text-rose-700 mt-0.5">
            {brief.contradictions?.length || 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-stone-200 p-4">
          <p className="text-xs font-medium text-stone-500">Open Questions</p>
          <p className="font-mono-code text-2xl font-bold text-sky-800 mt-0.5">
            {openQuestionsCount}
          </p>
        </div>
      </div>

      {/* Objectives & Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-stone-200 p-5 space-y-2">
          <label className="block text-sm font-bold text-stone-900">Project Objectives (Editable)</label>
          <textarea
            rows={4}
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-stone-50/40 px-3.5 py-2.5 text-sm text-stone-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
        </div>

        <div className="bg-white rounded-xl border border-stone-200 p-5 space-y-2">
          <label className="block text-sm font-bold text-stone-900">
            Freelancer / PM Notes & Client Sign-Off
          </label>
          <textarea
            rows={4}
            value={userNotes}
            onChange={(e) => setUserNotes(e.target.value)}
            placeholder="Record agreed scope boundaries, exclusions, pricing milestones, or client approval dates..."
            className="w-full rounded-lg border border-stone-300 bg-stone-50/40 px-3.5 py-2.5 text-sm text-stone-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
        </div>
      </div>

      {/* Deliverables Checklist */}
      <div className="bg-white rounded-xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-stone-800" />
            <h4 className="text-sm font-bold text-stone-900">Deliverables Checklist</h4>
          </div>
          <span className="font-mono-code text-xs font-semibold text-stone-600">
            {completedCount}/{deliverables.length} completed ({deliverablesPct}%)
          </span>
        </div>

        <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-700 rounded-full transition-all duration-300"
            style={{ width: `${deliverablesPct}%` }}
          />
        </div>

        <div className="divide-y divide-stone-100">
          {deliverables.length === 0 ? (
            <p className="text-xs text-stone-400 italic py-2">No deliverables yet.</p>
          ) : (
            deliverables.map((d, idx) => (
              <div key={d.id || idx} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-3 text-sm font-medium text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(d.completed)}
                    onChange={() => handleToggleDeliverable(idx)}
                    className="rounded border-stone-300 text-stone-900 focus:ring-sky-700"
                  />
                  <span className={d.completed ? "line-through text-stone-400" : ""}>{d.title}</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleDeliverableStatus(idx)}
                    className={`font-mono-code text-[11px] font-semibold px-2.5 py-0.5 rounded border cursor-pointer ${
                      d.status === "confirmed"
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    {d.status === "confirmed" ? "Confirmed" : "Pending Confirmation"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDeliverable(idx)}
                    className="p-1 text-stone-400 hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleAddDeliverable} className="flex gap-2 pt-2">
          <input
            type="text"
            value={newDeliverable}
            onChange={(e) => setNewDeliverable(e.target.value)}
            placeholder="Add a deliverable item..."
            className="flex-1 px-3.5 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Deliverable
          </button>
        </form>
      </div>
    </div>
  );
}
