import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { getPracticals, deletePractical, savePractical } from './lib/storage';
import {
  deletePracticalCloud,
  loadUserPracticalsCloud,
  savePracticalRecordCloud
} from './lib/firestoreStore';
import { PracticalRecord } from './types';
import {
  Search,
  Clock,
  Calendar,
  CheckCircle2,
  Activity,
  Trash2,
  Copy,
  Edit2,
  Archive,
  DownloadCloud,
  FileText,
  ChevronDown,
  ChevronUp,
  History
} from 'lucide-react';
import { format, isToday, isYesterday, subDays, isAfter } from 'date-fns';
import { cn } from './lib/utils';
import { analyzeSingleLabHistory, analyzeUserHistory } from './shared/labQualityHarness';
import JSZip from 'jszip';
import { jsPDF } from 'jspdf';

interface PracticalHistoryProps {
  user: User | null;
  onOpen: (record: PracticalRecord) => void;
  onNotify?: (message: string) => void;
}

export function PracticalHistory({ user, onOpen, onNotify }: PracticalHistoryProps) {
  const [practicals, setPracticals] = useState<PracticalRecord[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [deleteTarget, setDeleteTarget] = useState<PracticalRecord | null>(null);
  const [renameTarget, setRenameTarget] = useState<PracticalRecord | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  useEffect(() => {
    loadPracticals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, user?.emailVerified]);

  const loadPracticals = async () => {
    const localData = await getPracticals(user?.uid);
    let merged = [...localData];

    if (user && user.emailVerified) {
      try {
        const cloudData = await loadUserPracticalsCloud(user.uid);
        const byId = new Map<string, PracticalRecord>();
        localData.forEach(item => byId.set(item.id, item));
        cloudData.forEach(item => {
          const prev = byId.get(item.id);
          if (!prev || (item.lastModified || 0) >= (prev.lastModified || 0)) {
            byId.set(item.id, { ...item, ownerId: user.uid, ownerEmail: user.email || item.ownerEmail });
          }
        });
        merged = Array.from(byId.values());
      } catch {
        // fallback cleanly to local
      }
    }

    merged.sort((a, b) => b.lastModified - a.lastModified);
    setPracticals(merged);
  };

  const persistRecord = async (record: PracticalRecord) => {
    await savePractical(record, user?.uid);
    if (user && user.emailVerified) {
      await savePracticalRecordCloud(user, record);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await deletePractical(deleteTarget.id, user?.uid);
    if (user && user.emailVerified) {
      await deletePracticalCloud(deleteTarget.id).catch(() => {});
    }
    setDeleteTarget(null);
    await loadPracticals();
    onNotify?.('Practical removed from archive');
  };

  const handleDuplicate = async (record: PracticalRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    const duplicate: PracticalRecord = {
      ...record,
      id: crypto.randomUUID(),
      title: `${record.title} (Copy)`,
      dateCreated: Date.now(),
      lastModified: Date.now(),
      status: 'In Progress'
    };
    await persistRecord(duplicate);
    await loadPracticals();
    onNotify?.('Practical duplicated');
  };

  const submitRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    const updated: PracticalRecord = {
      ...renameTarget,
      title: renameValue.trim(),
      lastModified: Date.now(),
      spec: { ...renameTarget.spec, labName: renameValue.trim() }
    };
    await persistRecord(updated);
    setRenameTarget(null);
    setRenameValue('');
    await loadPracticals();
    onNotify?.('Practical renamed');
  };

  const downloadJSON = (record: PracticalRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    const blob = new Blob([JSON.stringify(record.spec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${record.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_labspec.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('LabSpec JSON exported');
  };

  const downloadZIP = async (record: PracticalRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    const zip = new JSZip();
    zip.file('labspec.json', JSON.stringify(record.spec, null, 2));
    if (record.auditLog?.length) {
      zip.file('audit_log.json', JSON.stringify(record.auditLog, null, 2));
    }
    const textDoc = `Title: ${record.title}\nDomain: ${record.subject}\nLabSpec Version: v${record.spec.version}\n\nAim:\n${record.spec.aim}\n\nTheory:\n${record.spec.theory}\n\nProcedure:\n${record.spec.procedure}\n\nResult:\n${record.spec.result}`;
    zip.file('lab_manual.txt', textDoc);

    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${record.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_archive.zip`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('ZIP archive exported');
  };

  const downloadPDF = (record: PracticalRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    const doc = new jsPDF();
    doc.setFontSize(20);
    doc.text(record.title, 20, 22);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(
      `Domain: ${String(record.subject).toUpperCase()}  |  LabSpec v${record.spec.version}  |  Status: ${record.status}`,
      20,
      30
    );
    doc.setTextColor(0);

    let yIdx = 44;
    const addSection = (title: string, content?: string | string[]) => {
      if (!content || content.length === 0) return;
      if (yIdx > 265) {
        doc.addPage();
        yIdx = 20;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(title, 20, yIdx);
      yIdx += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      const lines = doc.splitTextToSize(
        Array.isArray(content) ? content.map((c, i) => `${i + 1}. ${c}`).join('\n') : content,
        170
      );
      doc.text(lines, 20, yIdx);
      yIdx += lines.length * 5.5 + 8;
    };

    addSection('Aim', record.spec.aim);
    addSection('Theory', record.spec.theory);
    addSection('Procedure', record.spec.procedure);
    addSection('Result', record.spec.result);
    if (record.spec.vivaQuestions?.length) {
      addSection('Viva Questions', record.spec.vivaQuestions);
    }

    doc.save(`${record.title.replace(/\s+/g, '_')}_Report.pdf`);
    onNotify?.('PDF report exported');
  };

  const toggleStatus = async (record: PracticalRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated: PracticalRecord = {
      ...record,
      status: record.status === 'Completed' ? 'In Progress' : 'Completed',
      lastModified: Date.now()
    };
    await persistRecord(updated);
    loadPracticals();
  };

  const filteredPracticals = practicals.filter(p => {
    const matchesSearch =
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      String(p.subject).toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (filter === 'All') return true;
    if (filter === 'Completed') return p.status === 'Completed';
    if (filter === 'In Progress') return p.status === 'In Progress';
    return String(p.subject).toLowerCase() === filter.toLowerCase();
  });

  const subjects = [
    'All',
    'Completed',
    'In Progress',
    'Physics',
    'Electrical',
    'Chemistry',
    'Optics',
    'Thermodynamics',
    'Mechanics'
  ];

  const getTimelineCategory = (time: number) => {
    if (isToday(time)) return 'Today';
    if (isYesterday(time)) return 'Yesterday';
    if (isAfter(time, subDays(new Date(), 7))) return 'Last Week';
    return 'Earlier';
  };

  const timelineGrouped = filteredPracticals.reduce((acc, curr) => {
    const cat = getTimelineCategory(curr.lastModified);
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(curr);
    return acc;
  }, {} as Record<string, PracticalRecord[]>);

  const total = practicals.length;
  const completed = practicals.filter(p => p.status === 'Completed').length;
  const totalDuration = practicals.reduce((acc, curr) => acc + (curr.duration || 0), 0);
  const hours = Math.floor(totalDuration / 3600);
  const mins = Math.floor((totalDuration % 3600) / 60);
  const userAnalytics = analyzeUserHistory(practicals);

  return (
    <div className="flex-1 w-full flex flex-col bg-slate-50/70 dark:bg-[#0B1120] text-slate-700 dark:text-slate-300 overflow-y-auto custom-scrollbar">
      <div className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8 animate-fade-up">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                <Archive className="w-5 h-5" />
              </span>
              <span>Saved Lab Archive</span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
              {user && user.emailVerified
                ? `Synced to Firebase Cloud for ${user.email}`
                : 'Saved locally — sign in with Google or Email to sync across devices.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-4 w-full lg:w-auto">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-3 rounded-2xl lab-card-elevated">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mb-1 truncate">Saved Labs</div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#2563EB] dark:text-sky-400">
                {total}
              </div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-3 rounded-2xl lab-card-elevated">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mb-1 truncate">Completed</div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#CA8A04] dark:text-yellow-400">
                {completed}
              </div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-3 rounded-2xl lab-card-elevated">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mb-1 truncate">Lab Time</div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#EF4444] dark:text-rose-400">
                {hours}h {mins}m
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
          <div className="w-full lg:w-64 shrink-0 space-y-4">
            {/* Per-User Lab & AI Change Analysis */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 lab-card-elevated space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#2563EB]" />
                  User History Analysis
                </span>
                <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {userAnalytics.acceptanceRatePct}% pass
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-slate-500">Instruments +</div>
                  <div className="font-mono font-bold text-sm text-[#EF4444]">
                    {userAnalytics.totalInstrumentsAdded}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-slate-500">Param Edits</div>
                  <div className="font-mono font-bold text-sm text-[#2563EB]">
                    {userAnalytics.totalParameterUpdates}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-slate-500">Wire Changes</div>
                  <div className="font-mono font-bold text-sm text-[#CA8A04]">
                    {userAnalytics.totalConnectionsModified}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-slate-500">Top Domain</div>
                  <div className="font-mono font-bold text-xs capitalize text-slate-900 dark:text-white truncate">
                    {userAnalytics.topDomain}
                  </div>
                </div>
              </div>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search saved labs..."
                className="w-full bg-white dark:bg-[#111827] text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-3 py-2.5 outline-none focus:border-[#2563EB] text-sm placeholder:text-slate-400"
              />
            </div>

            <div className="flex lg:flex-col gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
              {subjects.map(sub => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setFilter(sub)}
                  className={cn(
                    'text-left px-3.5 py-2.5 rounded-xl text-sm transition-all whitespace-nowrap shrink-0',
                    filter === sub
                      ? 'bg-[#2563EB] text-white font-semibold shadow-[0_2px_0_0_#1E40AF]'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800/60 font-medium'
                  )}
                >
                  {sub}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-8 pb-10">
            {Object.keys(timelineGrouped).length === 0 ? (
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-12 flex flex-col items-center justify-center text-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#FEF9C3] border border-[#FDE047] flex items-center justify-center text-slate-900">
                  <Archive className="w-6 h-6" />
                </div>
                <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                  No saved practicals yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Save any experiment from the Workspace to keep your setup, observations, and history ready.
                </p>
              </div>
            ) : (
              ['Today', 'Yesterday', 'Last Week', 'Earlier']
                .filter(cat => timelineGrouped[cat])
                .map(category => (
                  <div key={category} className="space-y-3">
                    <div className="flex items-center gap-3">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
                        {category}
                      </h3>
                      <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                    </div>

                    <div className="space-y-3">
                      {timelineGrouped[category].map(record => {
                        const labStats = analyzeSingleLabHistory(record);
                        const isExpanded = expandedHistoryId === record.id;
                        return (
                        <div
                          key={record.id}
                          onClick={() => onOpen(record)}
                          className="bg-white dark:bg-[#111827] hover:border-[#2563EB] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 lab-card-elevated hover:-translate-y-0.5 transition-all cursor-pointer group"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
                            <div className="min-w-0">
                              <h4 className="font-display text-base font-bold text-slate-900 dark:text-white group-hover:text-[#2563EB] transition-colors truncate">
                                {record.title}
                              </h4>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                                <span className="capitalize font-sans font-semibold text-[#2563EB] dark:text-sky-400">
                                  {record.subject}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>v{record.spec.version}</span>
                                <span aria-hidden="true">·</span>
                                <span>{record.spec.components.length} parts</span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="w-3.5 h-3.5" />
                                  {format(record.dateCreated, 'dd MMM yyyy')}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  {Math.floor(record.duration / 60)}m
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={e => toggleStatus(record, e)}
                              className={cn(
                                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border self-start sm:self-center shrink-0 transition-all whitespace-nowrap',
                                record.status === 'Completed'
                                  ? 'bg-[#FACC15] border-[#CA8A04] text-slate-900 shadow-[0_2px_0_0_#CA8A04]'
                                  : 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-[#2563EB] dark:text-sky-400'
                              )}
                            >
                              {record.status === 'Completed' ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <Activity className="w-3.5 h-3.5" />
                              )}
                              {record.status}
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 mt-3 border-t border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={e => handleDuplicate(record, e)}
                                title="Duplicate"
                                aria-label="Duplicate practical"
                                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  setRenameTarget(record);
                                  setRenameValue(record.title);
                                }}
                                title="Rename"
                                aria-label="Rename practical"
                                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  setDeleteTarget(record);
                                }}
                                title="Delete"
                                aria-label="Delete practical"
                                className="p-2 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl text-slate-500 hover:text-[#EF4444] transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  setExpandedHistoryId(prev => (prev === record.id ? null : record.id));
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] text-[11px] font-semibold text-slate-700 dark:text-slate-200 ml-1"
                              >
                                <History className="w-3.5 h-3.5 text-[#2563EB]" />
                                <span>
                                  History ({labStats.totalOperations})
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={e => downloadPDF(record, e)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-[0_2px_0_0_#0F172A] hover:bg-slate-50 text-slate-800 dark:text-slate-100 transition-all whitespace-nowrap shrink-0"
                              >
                                <FileText className="w-3.5 h-3.5 text-[#EF4444]" /> PDF
                              </button>
                              <button
                                type="button"
                                onClick={e => downloadJSON(record, e)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-[0_2px_0_0_#E2E8F0] dark:shadow-[0_2px_0_0_#0F172A] hover:bg-slate-50 text-slate-800 dark:text-slate-100 transition-all whitespace-nowrap shrink-0"
                              >
                                LabSpec JSON
                              </button>
                              <button
                                type="button"
                                onClick={e => downloadZIP(record, e)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] border border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF] text-white transition-all whitespace-nowrap shrink-0"
                              >
                                <DownloadCloud className="w-3.5 h-3.5" /> ZIP
                              </button>
                            </div>
                          </div>

                          {/* Per-Lab History Breakdown & Audit Timeline */}
                          <div className="flex flex-wrap items-center gap-2 pt-2.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-sky-950/50 text-[#2563EB] dark:text-sky-400 font-semibold">
                              +{labStats.instrumentsAdded} instruments
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-yellow-50 dark:bg-yellow-950/40 text-[#CA8A04] dark:text-yellow-400 font-semibold">
                              {labStats.parameterUpdates} param edits
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {labStats.connectionsModified} wires
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                              {labStats.acceptedCount} accepted
                            </span>
                          </div>

                          {isExpanded && (
                            <div
                              onClick={e => e.stopPropagation()}
                              className="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 max-h-56 overflow-y-auto custom-scrollbar"
                            >
                              <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                                <span>Per-Lab Change Timeline (v{labStats.latestVersion})</span>
                                <span className="font-mono text-slate-400">
                                  Owner: {record.ownerEmail || record.ownerId || 'guest'}
                                </span>
                              </div>
                              {(record.auditLog || []).length === 0 ? (
                                <p className="text-[11px] text-slate-400">
                                  No change events recorded yet for this lab.
                                </p>
                              ) : (
                                (record.auditLog || []).map((log, i) => (
                                  <div
                                    key={`${log.operationId}_${i}`}
                                    className="p-2 rounded-lg bg-white dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 flex items-start justify-between gap-2 text-[11px]"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                                        {log.summary}
                                      </div>
                                      <div className="font-mono text-[10px] text-slate-500">
                                        {log.operation} · v{log.baseVersion} → v{log.resultingVersion}
                                        {log.oldValue && log.newValue
                                          ? ` · ${log.oldValue} → ${log.newValue}`
                                          : ''}
                                      </div>
                                    </div>
                                    <span
                                      className={cn(
                                        'font-mono text-[10px] font-bold shrink-0',
                                        log.status === 'accepted'
                                          ? 'text-[#2563EB] dark:text-sky-400'
                                          : 'text-[#EF4444]'
                                      )}
                                    >
                                      {log.status.toUpperCase()}
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>

      {renameTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRenameTarget(null)}
        >
          <form
            onClick={e => e.stopPropagation()}
            onSubmit={submitRename}
            className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Rename Experiment
            </h3>
            <input
              autoFocus
              value={renameValue}
              onChange={e => setRenameValue(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
              placeholder="Experiment title"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] border border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF] text-white"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Delete Experiment
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Remove <span className="font-semibold text-slate-900 dark:text-white">{deleteTarget.title}</span> from your archive? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#EF4444] hover:bg-[#DC2626] border border-[#B91C1C] shadow-[0_2px_0_0_#B91C1C] text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
