import React, { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Edit3,
  HelpCircle,
  Plus,
  Quote,
  Trash2,
  X,
} from "lucide-react";

export default function RequirementsBuckets({ brief, onUpdateBrief }) {
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newBucket, setNewBucket] = useState("confirmed");
  const [editingKey, setEditingKey] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const confirmed = brief?.confirmed || [];
  const unclear = brief?.unclear || [];
  const missing = brief?.missing || [];

  const handleMoveToConfirmed = async (sourceBucket, idx) => {
    const sourceList = [...(brief[sourceBucket] || [])];
    const [item] = sourceList.splice(idx, 1);
    if (!item) return;

    const promoted = {
      id: `conf-${Date.now()}`,
      title: item.title,
      description: item.description,
      evidence: item.evidence || "Verified and confirmed with client",
      source_type: "client_stated",
      category: "feature",
    };

    await onUpdateBrief({
      [sourceBucket]: sourceList,
      confirmed: [...confirmed, promoted],
    });
  };

  const handleDeleteItem = async (bucket, idx) => {
    const nextList = [...(brief[bucket] || [])];
    nextList.splice(idx, 1);
    await onUpdateBrief({ [bucket]: nextList });
  };

  const startEdit = (bucket, idx, item) => {
    setEditingKey(`${bucket}-${idx}`);
    setEditTitle(item.title || "");
    setEditDesc(item.description || "");
  };

  const saveEdit = async (bucket, idx) => {
    const nextList = [...(brief[bucket] || [])];
    nextList[idx] = {
      ...nextList[idx],
      title: editTitle.trim() || nextList[idx].title,
      description: editDesc.trim() || nextList[idx].description,
    };
    await onUpdateBrief({ [bucket]: nextList });
    setEditingKey(null);
  };

  const handleAddManual = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const item = {
      id: `${newBucket}-${Date.now()}`,
      title: newTitle.trim(),
      description: newDesc.trim() || newTitle.trim(),
      evidence: newBucket === "missing" ? undefined : "Added during scope review",
      source_type: newBucket === "missing" ? "ai_suggestion" : "client_stated",
      why_it_matters: newBucket === "missing" ? "Added during manual review." : undefined,
    };
    await onUpdateBrief({ [newBucket]: [...(brief[newBucket] || []), item] });
    setNewTitle("");
    setNewDesc("");
  };

  const renderBucketCard = (bucket, item, idx, accent) => {
    const isEditing = editingKey === `${bucket}-${idx}`;
    return (
      <div
        key={item.id || idx}
        className="p-3.5 rounded-lg border border-stone-200 bg-white hover:border-stone-300 transition space-y-2.5"
      >
        {isEditing ? (
          <div className="space-y-2">
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm font-semibold border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
            />
            <textarea
              rows={2}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditingKey(null)}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-stone-200 text-stone-600 hover:bg-stone-50 cursor-pointer"
              >
                <X className="w-3 h-3" /> Cancel
              </button>
              <button
                type="button"
                onClick={() => saveEdit(bucket, idx)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-stone-900 text-white hover:bg-stone-800 cursor-pointer"
              >
                <Check className="w-3 h-3" /> Save
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm font-semibold text-stone-900 leading-snug">{item.title}</span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(bucket, idx, item)}
                  title="Edit item"
                  className="p-1 text-stone-400 hover:text-stone-800 rounded hover:bg-stone-100 transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteItem(bucket, idx)}
                  title="Remove"
                  className="p-1 text-stone-400 hover:text-rose-700 rounded hover:bg-rose-50 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">{item.description}</p>

            <div className="flex flex-wrap items-center gap-1.5">
              {bucket === "missing" ? (
                <span className="font-mono-code text-[10px] font-medium uppercase px-2 py-0.5 rounded bg-sky-50 text-sky-900 border border-sky-200">
                  Suggested Gap
                </span>
              ) : (
                <span className={`font-mono-code text-[10px] font-medium uppercase px-2 py-0.5 rounded border ${accent.badge}`}>
                  Client Stated
                </span>
              )}
              {item.category && (
                <span className="font-mono-code text-[10px] px-2 py-0.5 rounded bg-stone-100 text-stone-600 capitalize">
                  {item.category}
                </span>
              )}
            </div>

            {item.evidence && (
              <div className="flex items-start gap-2 text-[11px] text-stone-600 bg-stone-50 border-l-2 border-stone-400 rounded-r px-2.5 py-2">
                <Quote className="w-3 h-3 text-stone-400 shrink-0 mt-0.5" />
                <span className="italic leading-relaxed">"{item.evidence}"</span>
              </div>
            )}

            {item.why_it_matters && (
              <p className="text-[11px] text-rose-900 bg-rose-50/60 border border-rose-200/70 rounded p-2.5 leading-relaxed">
                <strong>Impact:</strong> {item.why_it_matters}
              </p>
            )}

            {bucket !== "confirmed" && (
              <button
                type="button"
                onClick={() => handleMoveToConfirmed(bucket, idx)}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 hover:text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded transition cursor-pointer"
              >
                {bucket === "unclear" ? "Mark Confirmed" : "Client Clarified"}
                <ArrowRight className="w-3 h-3" />
                Move to Confirmed
              </button>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Confirmed Bucket */}
        <div className="bg-stone-50/70 rounded-xl border border-stone-200 flex flex-col overflow-hidden">
          <div className="h-1 bg-emerald-700" />
          <div className="px-4 py-3 bg-white border-b border-stone-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-stone-900">Confirmed Requirements</h3>
            </div>
            <span className="font-mono-code text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
              {confirmed.length}
            </span>
          </div>
          <div className="p-3.5 space-y-3 flex-1">
            {confirmed.length === 0 ? (
              <p className="text-xs text-stone-400 italic text-center py-6">No confirmed items yet.</p>
            ) : (
              confirmed.map((item, idx) =>
                renderBucketCard("confirmed", item, idx, {
                  badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
                })
              )
            )}
          </div>
        </div>

        {/* Unclear Bucket */}
        <div className="bg-stone-50/70 rounded-xl border border-stone-200 flex flex-col overflow-hidden">
          <div className="h-1 bg-amber-600" />
          <div className="px-4 py-3 bg-white border-b border-stone-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-amber-700" />
              <h3 className="text-sm font-bold text-stone-900">Unclear Statements</h3>
            </div>
            <span className="font-mono-code text-xs font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
              {unclear.length}
            </span>
          </div>
          <div className="p-3.5 space-y-3 flex-1">
            {unclear.length === 0 ? (
              <p className="text-xs text-stone-400 italic text-center py-6">No ambiguous items flagged.</p>
            ) : (
              unclear.map((item, idx) =>
                renderBucketCard("unclear", item, idx, {
                  badge: "bg-amber-50 text-amber-900 border-amber-200",
                })
              )
            )}
          </div>
        </div>

        {/* Missing Bucket */}
        <div className="bg-stone-50/70 rounded-xl border border-stone-200 flex flex-col overflow-hidden">
          <div className="h-1 bg-rose-700" />
          <div className="px-4 py-3 bg-white border-b border-stone-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-700" />
              <h3 className="text-sm font-bold text-stone-900">Missing Decisions</h3>
            </div>
            <span className="font-mono-code text-xs font-semibold px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
              {missing.length}
            </span>
          </div>
          <div className="p-3.5 space-y-3 flex-1">
            {missing.length === 0 ? (
              <p className="text-xs text-stone-400 italic text-center py-6">No missing items detected.</p>
            ) : (
              missing.map((item, idx) =>
                renderBucketCard("missing", item, idx, {
                  badge: "bg-rose-50 text-rose-800 border-rose-200",
                })
              )
            )}
          </div>
        </div>
      </div>

      {/* Add Manual Requirement */}
      <form
        onSubmit={handleAddManual}
        className="bg-white rounded-xl border border-stone-200 p-4 flex flex-wrap items-end gap-3"
      >
        <div className="flex-1 min-w-[180px]">
          <label className="block text-xs font-semibold text-stone-600 mb-1">Add Manual Requirement</label>
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Requirement title..."
            className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
        </div>
        <div className="flex-[2] min-w-[220px]">
          <label className="block text-xs font-semibold text-stone-600 mb-1">Details</label>
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Clarification or acceptance criteria..."
            className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-1">Bucket</label>
          <select
            value={newBucket}
            onChange={(e) => setNewBucket(e.target.value)}
            className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white font-medium"
          >
            <option value="confirmed">Confirmed</option>
            <option value="unclear">Unclear</option>
            <option value="missing">Missing</option>
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Item
        </button>
      </form>
    </div>
  );
}
