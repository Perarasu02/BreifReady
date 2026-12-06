import React, { useState } from "react";
import { FolderPlus, History, Trash2, FileText, ChevronRight, Briefcase, X } from "lucide-react";

export default function Sidebar({
  isOpen,
  onClose,
  projects,
  activeProjectId,
  requestVersions,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
}) {
  const [showNewForm, setShowNewForm] = useState(false);
  const [title, setTitle] = useState("");
  const [clientName, setClientName] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    setFormError("");
    try {
      await onCreateProject(title.trim(), clientName.trim());
      setTitle("");
      setClientName("");
      setShowNewForm(false);
    } catch (err) {
      setFormError(err.message || "Could not create project.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <aside
      id="projects-sidebar"
      aria-label="Client projects sidebar"
      className={`${isOpen ? "flex" : "hidden lg:flex"} w-full lg:w-72 shrink-0 bg-white border-r border-stone-200 flex-col`}
    >
      <div className="p-4 border-b border-stone-200 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Your Projects ({projects.length})
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-stone-900 text-white hover:bg-stone-800 transition cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
            New
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide projects sidebar"
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 lg:hidden cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showNewForm && (
        <form onSubmit={handleSubmit} className="p-4 border-b border-stone-200 bg-stone-50 space-y-2.5">
          {formError && <p role="alert" className="text-xs text-rose-800">{formError}</p>}
          <input
            type="text"
            placeholder="Project name (e.g. Student Portal)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
            required
          />
          <input
            type="text"
            placeholder="Client name (optional)"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={creating}
              className="flex-1 py-2 text-xs font-semibold rounded-lg bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
            >
              {creating ? "Creating..." : "Create Project"}
            </button>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-stone-300 bg-white hover:bg-stone-100 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
        {projects.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <Briefcase className="w-6 h-6 text-stone-400 mx-auto" aria-hidden="true" />
            <p className="text-xs text-stone-600">
              No projects yet. Click <strong>Run</strong> on an example to start!
            </p>
          </div>
        ) : (
          projects.map((p) => {
            const isActive = p.id === activeProjectId;
            return (
              <div
                key={p.id}
                onClick={() => onSelectProject(p.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") onSelectProject(p.id);
                }}
                className={`group p-3 rounded-lg flex items-start justify-between gap-2 cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                  isActive
                    ? "bg-stone-100 border border-stone-300"
                    : "border border-transparent hover:bg-stone-50 hover:border-stone-200"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <div
                      className={`p-1.5 rounded-md shrink-0 ${
                        isActive ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-600"
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                    <p
                      className={`text-sm font-semibold truncate ${
                        isActive ? "text-stone-950" : "text-stone-800"
                      }`}
                    >
                      {p.title}
                    </p>
                  </div>
                  <div className="mt-1.5 pl-8 flex items-center gap-2 text-xs text-stone-500">
                    {p.client_name && <span className="truncate">{p.client_name}</span>}
                    <span className="text-[11px] px-1.5 py-0.5 rounded bg-white border border-stone-200 text-stone-700">
                      {p.version_count || 0} msg{p.version_count === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 pt-0.5">
                  <button
                    type="button"
                    aria-label={`Delete ${p.title}`}
                    title="Delete project"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteProject(p.id);
                    }}
                    className="p-1.5 text-stone-400 hover:text-rose-700 rounded hover:bg-rose-50 opacity-80 group-hover:opacity-100 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  {isActive && <ChevronRight className="w-4 h-4 text-stone-600" aria-hidden="true" />}
                </div>
              </div>
            );
          })
        )}
      </div>

      {requestVersions?.length > 0 && (
        <div className="border-t border-stone-200 p-4 bg-stone-50/90 max-h-56 overflow-y-auto">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 mb-3">
            <History className="w-3.5 h-3.5 text-stone-700" aria-hidden="true" />
            Message History
          </div>
          <div className="relative pl-4 border-l border-stone-300 space-y-2.5">
            {requestVersions.map((ver) => (
              <div
                key={ver.id}
                className="relative p-2.5 rounded-lg bg-white border border-stone-200 text-xs"
              >
                <span className="absolute -left-[21px] top-3 w-2 h-2 rounded-full bg-stone-800 ring-2 ring-white" />
                <div className="flex items-center justify-between text-stone-500 mb-1">
                  <span className="font-semibold text-stone-900">
                    Message #{ver.version_number}
                  </span>
                  <span className="capitalize text-[11px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-700">
                    {ver.source_channel}
                  </span>
                </div>
                <p className="text-stone-700 line-clamp-2 leading-relaxed">{ver.raw_text}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
