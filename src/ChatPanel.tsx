import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Bot,
  User,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck
} from 'lucide-react';
import { WebsiteLogoMark } from './components/BrandLogo';
import { cn } from './lib/utils';
import { AuditRecord, LabComponent, LabSpec, PatchOperation } from './types';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  loading?: boolean;
  candidates?: LabComponent[];
  originalMessage?: string;
  pendingPatch?: PatchOperation;
  resolved?: boolean;
  statusTag?: 'applied' | 'rejected' | 'answer' | 'created';
}

interface ChatPanelProps {
  labSpec: LabSpec;
  selectedComponentId: string | null;
  preferredModel?: string;
  preferredLanguage?: string;
  getAuthToken?: () => Promise<string | null>;
  canUseAi?: () => { allowed: boolean; reason?: string };
  onAiConsumed?: () => void;
  onApplyLabSpec: (newSpec: LabSpec, audit: AuditRecord, isNewLab?: boolean) => void;
  onRecordAudit: (audit: AuditRecord) => void;
  onClose: () => void;
  initialQuestion?: string | null;
  onClearInitialQuestion?: () => void;
  quotaBadge?: string;
}

export function ChatPanel({
  labSpec,
  selectedComponentId,
  preferredModel,
  preferredLanguage,
  getAuthToken,
  canUseAi,
  onAiConsumed,
  onApplyLabSpec,
  onRecordAudit,
  onClose,
  initialQuestion,
  onClearInitialQuestion,
  quotaBadge
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hi explorer! Ask any science question (like "why does current drop?") or tell me what to adjust (like "change R1 to 220 ohms", "add a voltmeter", or "flip switch S1"). Everything else stays safely in place!'
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const selectedComp = labSpec.components.find(c => c.id === selectedComponentId) || null;

  const dispatchCommand = async (
    text: string,
    opts?: { forcedTargetId?: string; confirmedPatch?: PatchOperation; sourceMsgId?: string }
  ) => {
    if (isLoading) return;
    if (!opts?.confirmedPatch && !text.trim()) return;

    if (!opts?.confirmedPatch && canUseAi) {
      const gate = canUseAi();
      if (!gate.allowed) {
        setMessages(prev => [
          ...prev,
          { id: Date.now().toString(), role: 'user', content: text.trim() },
          {
            id: `${Date.now()}_blocked`,
            role: 'assistant',
            content: gate.reason || 'AI usage limit reached. Please try again tomorrow.',
            statusTag: 'rejected'
          }
        ]);
        setInput('');
        return;
      }
    }

    const loadingId = `${Date.now()}_loading`;

    if (!opts?.forcedTargetId && !opts?.confirmedPatch) {
      setMessages(prev => [
        ...prev,
        { id: Date.now().toString(), role: 'user', content: text.trim() },
        { id: loadingId, role: 'assistant', content: 'Checking lab setup...', loading: true }
      ]);
      setInput('');
    } else {
      if (opts?.sourceMsgId) {
        setMessages(prev =>
          prev.map(m => (m.id === opts.sourceMsgId ? { ...m, resolved: true } : m))
        );
      }
      setMessages(prev => [
        ...prev,
        { id: loadingId, role: 'assistant', content: 'Applying safe update...', loading: true }
      ]);
    }

    setIsLoading(true);
    try {
      const token = getAuthToken ? await getAuthToken().catch(() => null) : null;
      const res = await fetch('/api/lab-command', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          labSpec,
          message: text.trim(),
          selectedComponentId,
          forcedTargetId: opts?.forcedTargetId,
          confirmedPatch: opts?.confirmedPatch,
          preferredModel,
          preferredLanguage
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && !opts?.confirmedPatch) {
        onAiConsumed?.();
      }

      if (!res.ok && !data.status) {
        setMessages(prev =>
          prev
            .filter(m => m.id !== loadingId)
            .concat({
              id: Date.now().toString(),
              role: 'assistant',
              content: data.error || 'Could not process that request right now.',
              statusTag: 'rejected'
            })
        );
        return;
      }

      if (data.status === 'applied' && data.labSpec) {
        onApplyLabSpec(data.labSpec, data.auditRecord, false);
        setMessages(prev =>
          prev
            .filter(m => m.id !== loadingId)
            .concat({
              id: Date.now().toString(),
              role: 'assistant',
              content: data.assistantMessage,
              statusTag: 'applied'
            })
        );
      } else if (data.status === 'created' && data.labSpec) {
        onApplyLabSpec(data.labSpec, data.auditRecord, true);
        setMessages(prev =>
          prev
            .filter(m => m.id !== loadingId)
            .concat({
              id: Date.now().toString(),
              role: 'assistant',
              content: data.assistantMessage,
              statusTag: 'created'
            })
        );
      } else if (data.status === 'ambiguous') {
        setMessages(prev =>
          prev
            .filter(m => m.id !== loadingId)
            .concat({
              id: Date.now().toString(),
              role: 'assistant',
              content: data.assistantMessage,
              candidates: data.candidates,
              originalMessage: data.originalMessage || text.trim()
            })
        );
      } else if (data.status === 'confirmation_required') {
        setMessages(prev =>
          prev
            .filter(m => m.id !== loadingId)
            .concat({
              id: Date.now().toString(),
              role: 'assistant',
              content: data.assistantMessage,
              pendingPatch: data.pendingPatch
            })
        );
      } else if (data.status === 'rejected' || data.status === 'not_found') {
        if (data.auditRecord) onRecordAudit(data.auditRecord);
        setMessages(prev =>
          prev
            .filter(m => m.id !== loadingId)
            .concat({
              id: Date.now().toString(),
              role: 'assistant',
              content: data.assistantMessage || 'Request could not be applied.',
              statusTag: 'rejected'
            })
        );
      } else {
        setMessages(prev =>
          prev
            .filter(m => m.id !== loadingId)
            .concat({
              id: Date.now().toString(),
              role: 'assistant',
              content: data.assistantMessage || 'Done.',
              statusTag: 'answer'
            })
        );
      }
    } catch {
      setMessages(prev =>
        prev
          .filter(m => m.id !== loadingId)
          .concat({
            id: Date.now().toString(),
            role: 'assistant',
            content: 'Connection issue talking to the lab engine. Please try again.',
            statusTag: 'rejected'
          })
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuestion) {
      dispatchCommand(initialQuestion);
      onClearInitialQuestion?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  const quickCommands =
    labSpec.simulation.modelId === 'ohms_law'
      ? ['Change R1 to 220 ohms', 'Why does current drop?', 'Add resistor R2']
      : labSpec.simulation.modelId === 'rc_circuit'
        ? ['Set C1 to 1000 uF', 'Explain time constant', 'Turn off switch S1']
        : labSpec.simulation.modelId === 'acid_base_titration'
          ? ['Set NaOH added to 25 mL', 'Why does pH jump at equivalence?', 'Create an electrochemistry lab']
          : labSpec.simulation.modelId === 'ideal_gas'
            ? ['Set temperature to 450 K', 'Explain Boyle vs Charles law', 'Create a buoyancy lab']
            : labSpec.simulation.modelId === 'optics_refraction'
              ? ['Set incident angle to 55 deg', 'When does total internal reflection happen?', 'Create a convex lens lab']
              : labSpec.simulation.modelId === 'wave_motion'
                ? ['Set frequency to 5 Hz', 'Explain wavelength equation', 'Create a Doppler effect lab']
                : ['Explain the formula', 'What happens next?', 'Create a chemistry titration lab'];

  return (
    <aside
      aria-label="Lab Assistant"
      className="fixed inset-0 sm:inset-y-0 sm:left-auto sm:right-0 z-50 w-full sm:w-[380px] xl:static xl:w-[350px] xl:z-20 flex flex-col h-[100dvh] xl:h-full bg-white dark:bg-[#111827] border-l border-slate-200 dark:border-slate-800 shrink-0 shadow-2xl xl:shadow-none animate-fade-up"
    >
      {/* Clean Header */}
      <div className="h-14 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 shrink-0 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <WebsiteLogoMark className="w-8 h-8 rounded-xl shadow-xs" />
          <div className="min-w-0 flex items-center gap-2">
            <h2 className="font-display font-bold text-slate-900 dark:text-white text-sm truncate">
              Lab Guide
            </h2>
            {quotaBadge && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-sky-950/60 text-[#2563EB] dark:text-sky-300 border border-blue-200/80 dark:border-sky-800/70 whitespace-nowrap">
                {quotaBadge}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close assistant"
          className="p-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white min-h-[40px] min-w-[40px] flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Unboxed Context Strip */}
      <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
        <span className="truncate">
          {labSpec.labId} · v{labSpec.version}
        </span>
        <span className="truncate text-[#2563EB] dark:text-sky-400 font-semibold">
          {selectedComp ? `Selected: ${selectedComp.label}` : 'Click a part to select'}
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 custom-scrollbar bg-white dark:bg-[#111827]">
        {messages.map(msg => (
          <div
            key={msg.id}
            className={cn(
              'flex flex-col max-w-[90%]',
              msg.role === 'user' ? 'self-end items-end' : 'self-start items-start'
            )}
          >
            <div
              className={cn(
                'flex items-center gap-1.5 text-[11px] mb-1 font-semibold',
                msg.role === 'user'
                  ? 'text-[#2563EB] dark:text-sky-400 flex-row-reverse'
                  : 'text-slate-500 dark:text-slate-400'
              )}
            >
              {msg.role === 'user' ? <User className="w-3 h-3" /> : <Bot className="w-3 h-3 text-[#EF4444]" />}
              <span>{msg.role === 'user' ? 'You' : 'Lab Guide'}</span>
            </div>

            <div
              className={cn(
                'px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap space-y-2.5',
                msg.role === 'user'
                  ? 'bg-[#2563EB] text-white rounded-tr-sm shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-tl-sm'
              )}
            >
              {msg.loading ? (
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 text-xs font-mono">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
                  {msg.content}
                </span>
              ) : (
                <>
                  {msg.statusTag === 'applied' && (
                    <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#2563EB] dark:text-sky-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Safe Update Applied
                    </div>
                  )}
                  {msg.statusTag === 'rejected' && (
                    <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#EF4444] dark:text-rose-400">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Check Failed · State Kept Safe
                    </div>
                  )}

                  <div>{msg.content}</div>

                  {/* Ambiguity Candidate Picker */}
                  {msg.candidates && !msg.resolved && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {msg.candidates.map(cand => (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() =>
                            dispatchCommand(msg.originalMessage || '', {
                              forcedTargetId: cand.id,
                              sourceMsgId: msg.id
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-900 border border-[#CA8A04] shadow-[0_2px_0_0_#CA8A04] active:translate-y-[1px] active:shadow-none text-xs font-mono font-bold transition-all whitespace-nowrap shrink-0"
                        >
                          {cand.label} ({cand.id})
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Destructive Action Confirmation */}
                  {msg.pendingPatch && !msg.resolved && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          dispatchCommand('Confirm', {
                            confirmedPatch: msg.pendingPatch,
                            sourceMsgId: msg.id
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white border border-[#B91C1C] shadow-[0_2px_0_0_#B91C1C] active:translate-y-[1px] active:shadow-none text-xs font-semibold whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMessages(prev =>
                            prev
                              .map(m => (m.id === msg.id ? { ...m, resolved: true } : m))
                              .concat({
                                id: Date.now().toString(),
                                role: 'assistant',
                                content: 'Cancelled. Everything in your lab stays the same.'
                              })
                          );
                        }}
                        className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Prompts & Tactile Input */}
      <div className="p-3 sm:p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 shrink-0 space-y-2.5">
        <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap no-scrollbar gap-1.5 pb-0.5 sm:pb-0">
          {quickCommands.map(q => (
            <button
              key={q}
              type="button"
              disabled={isLoading}
              onClick={() => dispatchCommand(q)}
              className="text-[11px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#2563EB] hover:text-[#2563EB] font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {q}
            </button>
          ))}
        </div>

        <div className="flex bg-white dark:bg-slate-800 rounded-xl border-2 border-slate-200 dark:border-slate-700 focus-within:border-[#2563EB] px-2 py-1 items-center transition-colors">
          <input
            type="text"
            className="flex-1 bg-transparent border-none outline-none text-sm text-slate-900 dark:text-white px-2 py-2 placeholder:text-slate-400"
            placeholder="Ask a question or edit a part..."
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !isLoading) dispatchCommand(input);
            }}
            disabled={isLoading}
          />
          <button
            type="button"
            aria-label="Send message"
            className="p-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] border border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF] active:translate-y-[1px] active:shadow-none rounded-xl text-white transition-all disabled:opacity-40 min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
            onClick={() => dispatchCommand(input)}
            disabled={isLoading || !input.trim()}
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
