import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Compass,
  FileCheck2,
  FileText,
  FolderOpen,
  Layers,
  Shield,
} from "lucide-react";
import { api } from "./api/client";
import Sidebar from "./components/Sidebar";
import WorkflowStepper from "./components/WorkflowStepper";
import RequestInputPanel from "./components/RequestInputPanel";
import RequirementsBuckets from "./components/RequirementsBuckets";
import IntelligenceHub from "./components/IntelligenceHub";
import EditableBriefView from "./components/EditableBriefView";
import WelcomeHero from "./components/WelcomeHero";

const TABS = [
  { id: "buckets", label: "Scope", icon: Layers },
  { id: "intelligence", label: "Risk & Discovery", icon: Compass },
  { id: "brief", label: "Client Brief", icon: FileCheck2 },
];

export default function App() {
  const [health, setHealth] = useState(null);
  const [samples, setSamples] = useState([]);
  const [projects, setProjects] = useState([]);
  const [activeBundle, setActiveBundle] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState("buckets");
  const [pendingAnchor, setPendingAnchor] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState("");
  const [securityBanner, setSecurityBanner] = useState(null);

  const loadInitialData = async () => {
    try {
      const [h, s, p] = await Promise.all([
        api.getHealth(),
        api.getSamples(),
        api.listProjects(),
      ]);
      setHealth(h);
      setSamples(s.samples || []);
      const projectList = p.projects || [];
      setProjects(projectList);
      if (projectList.length > 0) {
        const bundle = await api.getProject(projectList[0].id);
        setActiveBundle(bundle);
      }
    } catch (err) {
      setError(err.message || "Failed to connect to BriefReady backend.");
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    if (!pendingAnchor) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(pendingAnchor)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      setPendingAnchor(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [activeTab, pendingAnchor]);

  const refreshProjectsList = async () => {
    const res = await api.listProjects();
    setProjects(res.projects || []);
  };

  const handleSelectProject = async (projectId) => {
    setError("");
    setSecurityBanner(null);
    try {
      const bundle = await api.getProject(projectId);
      setActiveBundle(bundle);
      setActiveTab("buckets");
      setSidebarOpen(false);
    } catch (err) {
      setError(err.message || "Failed to open project.");
    }
  };

  const handleCreateProject = async (title, clientName) => {
    setError("");
    const bundle = await api.createProject(title, clientName);
    setActiveBundle(bundle);
    setActiveTab("buckets");
    await refreshProjectsList();
    return bundle;
  };

  const handleDeleteProject = async (projectId) => {
    setError("");
    try {
      await api.deleteProject(projectId);
      const res = await api.listProjects();
      const nextProjects = res.projects || [];
      setProjects(nextProjects);
      if (activeBundle?.project?.id === projectId) {
        if (nextProjects.length > 0) {
          const bundle = await api.getProject(nextProjects[0].id);
          setActiveBundle(bundle);
          setActiveTab("buckets");
        } else {
          setActiveBundle(null);
        }
      }
    } catch (err) {
      setError(err.message || "Failed to delete project.");
    }
  };

  const handleAnalyze = async (payload, projectIdOverride = null) => {
    setError("");
    setSecurityBanner(null);
    setAnalyzing(true);
    try {
      let targetProjectId = projectIdOverride || activeBundle?.project?.id;
      if (!targetProjectId) {
        const created = await handleCreateProject("New Client Project", "");
        targetProjectId = created.project.id;
      }
      const updated = await api.analyzeRequest(targetProjectId, payload);
      setActiveBundle(updated);
      setSecurityBanner(updated.security_flags || null);
      await refreshProjectsList();
      setActiveTab("buckets");
      return true;
    } catch (err) {
      setError(err.message || "Analysis failed.");
      return false;
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRunSample = async (sample) => {
    setError("");
    try {
      const matchingProject = projects.find(
        (project) =>
          project.title?.toLowerCase() === sample.title?.toLowerCase() &&
          project.client_name?.toLowerCase() === sample.client_name?.toLowerCase()
      );
      let projectId = matchingProject?.id;
      if (projectId) {
        await handleSelectProject(projectId);
      } else {
        const created = await handleCreateProject(sample.title, sample.client_name);
        projectId = created.project.id;
      }
      return await handleAnalyze(
        {
          raw_text: sample.raw_text,
          source_channel: sample.source_channel || "paste",
          strip_pii: true,
        },
        projectId
      );
    } catch (err) {
      setError(err.message || "Could not run the sample.");
      return false;
    }
  };

  const handleUpdateBrief = async (updates) => {
    if (!activeBundle?.project?.id) return;
    setError("");
    try {
      const updated = await api.updateBrief(activeBundle.project.id, updates);
      setActiveBundle(updated);
      await refreshProjectsList();
      return true;
    } catch (err) {
      setError(err.message || "Failed to save brief updates.");
      return false;
    }
  };

  const handleSimulateImpact = async (changeType, requirementText, selectedRequirement = "") => {
    if (!activeBundle?.project?.id) return;
    setError("");
    setSimulating(true);
    try {
      const res = await api.simulateImpact(
        activeBundle.project.id,
        changeType,
        requirementText,
        selectedRequirement
      );
      if (res.bundle) setActiveBundle(res.bundle);
      return true;
    } catch (err) {
      setError(err.message || "Impact simulation failed.");
      return false;
    } finally {
      setSimulating(false);
    }
  };

  const hasAnalysis = Boolean(activeBundle?.latest_analysis);

  const handleJumpToTab = (tabId, anchorId = "analysis-tabs") => {
    setActiveTab(tabId);
    setPendingAnchor(anchorId);
  };

  const handleStartRequest = () => {
    const requestInput = document.getElementById("client-request-input");
    requestInput?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => requestInput?.focus(), 350);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F6F3] text-stone-900">
      {/* Classic Editorial Studio Top Bar */}
      <header className="bg-white border-b border-stone-200 sticky top-0 z-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-stone-900 text-white flex items-center justify-center font-display font-extrabold text-sm tracking-tight">
              BR
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-stone-950">BriefReady</h1>
                <span className="font-mono-code text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-600">
                  Team Nexlink
                </span>
              </div>
              <p className="text-xs text-stone-500">
                Freelance Requirement Intelligence & Client Scope Studio
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {health && (
              <div
                title={health.privacy_notice}
                className={`inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-lg border ${
                  health.llm_configured
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    health.llm_configured ? "bg-emerald-600" : "bg-amber-500"
                  }`}
                />
                {health.llm_configured
                  ? `Analysis Engine: ${health.active_provider}`
                  : "Heuristic Mode"}
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-expanded={sidebarOpen}
              aria-controls="projects-sidebar"
              className="lg:hidden inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50"
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              {sidebarOpen ? "Hide Projects" : "Projects"}
            </button>
            <div className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 bg-stone-50 border border-stone-200 px-3 py-1.5 rounded-lg">
              <Shield className="w-3.5 h-3.5 text-stone-700" />
              Evidence-Backed & Human-Verified
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Layout */}
      <div className="flex-1 flex flex-col lg:flex-row max-w-[1440px] w-full mx-auto">
        <Sidebar
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          projects={projects}
          activeProjectId={activeBundle?.project?.id}
          requestVersions={activeBundle?.request_versions}
          onSelectProject={handleSelectProject}
          onCreateProject={handleCreateProject}
          onDeleteProject={handleDeleteProject}
        />

        <main className="flex-1 p-4 sm:p-6 space-y-4 overflow-x-hidden">
          {error && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {securityBanner?.prompt_injection_pattern_detected && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <strong>Security Notice:</strong> Instruction-override patterns were detected inside the pasted client text and safely neutralized as untrusted data.
            </div>
          )}

          {!hasAnalysis && <WelcomeHero onStart={handleStartRequest} />}

          <WorkflowStepper
            hasAnalysis={hasAnalysis}
            brief={activeBundle?.brief}
            onJump={handleJumpToTab}
          />

          <RequestInputPanel
            activeBundle={activeBundle}
            samples={samples}
            analyzing={analyzing}
            onAnalyze={handleAnalyze}
            onRunSample={handleRunSample}
          />

          {activeBundle && hasAnalysis ? (
            <>
              {/* Clean Editorial Tabs */}
              <div id="analysis-tabs" className="scroll-mt-24 flex flex-wrap items-center justify-between gap-3 pt-1 border-b border-stone-200 pb-3">
                <div className="flex flex-wrap gap-1.5">
                  {TABS.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                          isActive
                            ? "bg-stone-900 text-white"
                            : "bg-white text-stone-600 border border-stone-200 hover:text-stone-900 hover:bg-stone-50"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <span className="font-mono-code text-[11px] text-stone-500 bg-white px-2.5 py-1 rounded border border-stone-200">
                  {activeBundle.latest_analysis.provider}
                </span>
              </div>

              {activeTab === "buckets" && (
                <RequirementsBuckets
                  brief={activeBundle.brief}
                  onUpdateBrief={handleUpdateBrief}
                />
              )}
              {activeTab === "intelligence" && (
                <IntelligenceHub
                  brief={activeBundle.brief}
                  onUpdateBrief={handleUpdateBrief}
                  onSimulateImpact={handleSimulateImpact}
                  simulating={simulating}
                />
              )}
              {activeTab === "brief" && (
                <EditableBriefView
                  bundle={activeBundle}
                  onUpdateBrief={handleUpdateBrief}
                />
              )}
            </>
          ) : (
            <div className="bg-white rounded-xl border border-dashed border-stone-300 p-12 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-lg bg-stone-100 text-stone-700 flex items-center justify-center mx-auto border border-stone-200">
                <FileText className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-stone-900">
                Turn informal client chats into clear project decisions
              </h3>
              <p className="text-xs text-stone-500 max-w-lg mx-auto leading-relaxed">
                Choose a sample brief above (such as the <strong>Student Management Website</strong>) or paste your own client request and click <strong>Analyze Request</strong>.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
