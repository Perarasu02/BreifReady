import React, { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquarePlus,
  NotebookPen,
  Play,
  Send,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { api } from "../api/client";

const CHANNELS = [
  { id: "whatsapp", label: "WhatsApp / Chat", icon: MessageCircle },
  { id: "email", label: "Email", icon: Mail },
  { id: "meeting", label: "Meeting Notes", icon: NotebookPen },
];

export default function RequestInputPanel({
  activeBundle,
  samples,
  analyzing,
  onAnalyze,
  onRunSample,
}) {
  const [rawText, setRawText] = useState("");
  const [sourceChannel, setSourceChannel] = useState("whatsapp");
  const [stripPii, setStripPii] = useState(true);
  const [piiResult, setPiiResult] = useState({ has_pii: false, warnings: [] });
  const [expanded, setExpanded] = useState(true);

  const versions = activeBundle?.request_versions || [];
  const hasPreviousVersions = versions.length > 0;
  const latestVersion = hasPreviousVersions ? versions[versions.length - 1] : null;

  useEffect(() => {
    setExpanded(!hasPreviousVersions);
  }, [activeBundle?.project?.id, hasPreviousVersions]);

  useEffect(() => {
    if (!rawText.trim()) {
      setPiiResult({ has_pii: false, warnings: [] });
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.checkPii(rawText);
        setPiiResult(res);
      } catch {
        // Ignore transient check errors while typing
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [rawText]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!rawText.trim() || analyzing) return;
    const succeeded = await onAnalyze({
      raw_text: rawText,
      source_channel: sourceChannel,
      strip_pii: stripPii,
    });
    if (succeeded) {
      setRawText("");
      setExpanded(false);
    }
  };

  const matchingSample = samples.find(
    (s) =>
      activeBundle?.project?.title?.toLowerCase().includes(s.title.toLowerCase().split(" ")[0]) ||
      activeBundle?.project?.client_name === s.client_name
  );

  return (
    <section className="bg-white rounded-xl border border-stone-200 overflow-hidden">
      <div className="px-5 py-3.5 bg-stone-50/70 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-lg bg-white border border-stone-200 text-stone-800">
              <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
            </span>
            <h2 className="text-sm sm:text-base font-bold text-stone-900">
              {hasPreviousVersions
                ? `Client Request (Message #${versions.length} Analyzed)`
                : "Paste Your Client's Message"}
            </h2>
          </div>
          {!expanded && latestVersion ? (
            <p className="mt-1 pl-9 text-xs text-stone-600 truncate italic">
              "{latestVersion.raw_text}"
            </p>
          ) : (
            <p className="text-xs text-stone-600 mt-0.5 pl-9">
              {hasPreviousVersions
                ? "Got a follow-up reply from your client? Paste it here to check for new requirements or conflicts."
                : "Paste any message from WhatsApp, email, or a call — or try one of our instant examples."}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasPreviousVersions && matchingSample?.follow_up_text && (
            <button
              type="button"
              onClick={() => {
                setRawText(matchingSample.follow_up_text);
                setExpanded(true);
              }}
              className="text-xs px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 font-semibold transition cursor-pointer"
            >
              Try Client Follow-Up Example
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 font-semibold transition cursor-pointer"
          >
            {expanded ? (
              <>
                Hide Box <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              </>
            ) : (
              <>
                {hasPreviousVersions ? "Add Follow-Up Message" : "Write Message"}{" "}
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-5 space-y-4">
          {/* 1-Click Instant Examples */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-stone-600 mr-1">
              Quick examples:
            </span>
            {samples.map((sample) => (
              <div key={sample.id} className="inline-flex items-center rounded-lg border border-stone-300 bg-stone-50 overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    setRawText(sample.raw_text);
                    setSourceChannel(sample.source_channel);
                  }}
                  className="text-xs px-3 py-1.5 text-stone-800 hover:bg-stone-100 font-medium transition cursor-pointer"
                >
                  {sample.title.split("(")[0].trim()}
                </button>
                <button
                  type="button"
                  disabled={analyzing}
                  title="Fill and analyze immediately"
                  onClick={async () => {
                    const succeeded = await onRunSample(sample);
                    if (succeeded) {
                      setRawText("");
                      setExpanded(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 bg-stone-200/80 hover:bg-stone-300 text-stone-900 font-semibold border-l border-stone-300 transition cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                  Run
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <label htmlFor="client-request-input" className="sr-only">
              Client project request text
            </label>
            <textarea
              id="client-request-input"
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder='Example: "Build a modern student management website within 7 days, with student login, attendance management and parent updates."'
              className="w-full rounded-lg border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-sky-700 focus:border-sky-700 transition"
              required
            />

            {piiResult.has_pii && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-2.5 text-xs text-amber-950">
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-bold">Privacy Check: Personal contact info found</p>
                    <ul className="list-disc list-inside mt-0.5 space-y-0.5">
                      {piiResult.warnings.map((w, idx) => (
                        <li key={idx}>{w.message}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-950 shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stripPii}
                    onChange={(e) => setStripPii(e.target.checked)}
                    className="rounded border-amber-500 text-stone-900 focus:ring-sky-700"
                  />
                  Hide personal details automatically
                </label>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-stone-600 mr-1">From:</span>
                {CHANNELS.map((ch) => {
                  const Icon = ch.icon;
                  const active = sourceChannel === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSourceChannel(ch.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                        active
                          ? "bg-stone-900 text-white border-stone-900"
                          : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      {ch.label}
                    </button>
                  );
                })}
                <span className="hidden md:inline-flex items-center gap-1 text-xs text-stone-500 ml-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  Protected input
                </span>
              </div>

              <button
                type="submit"
                disabled={analyzing || !rawText.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 disabled:opacity-50 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Analyzing Request...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" aria-hidden="true" />
                    {hasPreviousVersions ? "Check Update for Conflicts" : "Analyze Request"}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
