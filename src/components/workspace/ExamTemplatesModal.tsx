import { useMemo, useState, type FormEvent } from 'react';
import { Check, ClipboardList, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  createExamTemplate,
  deleteExamTemplate,
  seedStarterExamTemplates,
  updateExamTemplate,
} from '../../lib/clinicService';
import {
  getEffectiveExamTemplates,
  type ExamTemplateDraft,
} from '../../lib/examTemplates';
import type { ExamTemplateRecord } from '../../types/clinic';

interface ExamTemplatesModalProps {
  uid: string;
  clinicId: string;
  customTemplates: ExamTemplateRecord[];
  onClose: () => void;
  onApplyTemplate?: (template: ExamTemplateDraft) => void;
}

const EMPTY_DRAFT: ExamTemplateDraft = {
  title: '',
  shorthandTag: '',
  complaintText: '',
  vitalsSnippet: '',
  diagnosisSnippet: '',
  rxSnippet: '',
};

export function ExamTemplatesModal({
  uid,
  clinicId,
  customTemplates,
  onClose,
  onApplyTemplate,
}: ExamTemplatesModalProps) {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<ExamTemplateDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const templates = useMemo(
    () => getEffectiveExamTemplates(customTemplates),
    [customTemplates],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.shorthandTag.toLowerCase().includes(q) ||
        t.complaintText.toLowerCase().includes(q) ||
        t.diagnosisSnippet.toLowerCase().includes(q),
    );
  }, [search, templates]);

  const startNew = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setErrorMsg(null);
    setStatusMsg(null);
    setFormOpen(true);
  };

  const startEdit = (item: (typeof templates)[number]) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setEditingId(item.isCustom ? item.id : null);
    setDraft({
      title: item.title,
      shorthandTag: item.shorthandTag,
      complaintText: item.complaintText,
      vitalsSnippet: item.vitalsSnippet,
      diagnosisSnippet: item.diagnosisSnippet,
      rxSnippet: item.rxSnippet,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (editingId) {
        await updateExamTemplate(clinicId, editingId, draft);
        setStatusMsg(`Updated template "${draft.title.trim()}".`);
      } else {
        await createExamTemplate(uid, clinicId, draft);
        setStatusMsg(`Saved template "${draft.title.trim()}" to clinic.`);
      }
      setFormOpen(false);
      setEditingId(null);
      setDraft(EMPTY_DRAFT);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save template.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (templateId: string, title: string) => {
    setBusyDeleteId(templateId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await deleteExamTemplate(clinicId, templateId);
      setStatusMsg(`Deleted template "${title}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete template.');
    } finally {
      setBusyDeleteId(null);
    }
  };

  const handleSeedStarters = async () => {
    setSeeding(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await seedStarterExamTemplates(uid, clinicId);
      setStatusMsg('Saved 5 starter OPD templates to your clinic.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save starter templates.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700">
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Customizable OPD Examination Templates</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
              Vitals, Chief Complaint Shorthands &amp; Clinical Notes
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close templates dialog"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900">
              {statusMsg}
            </div>
          )}

          {customTemplates.length === 0 && !formOpen && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                Showing built-in OPD starter templates. Save them to your clinic or create custom
                shortcuts tailored to your specialty.
              </div>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedStarters()}
                className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-white border border-teal-200 hover:bg-teal-50 rounded-lg whitespace-nowrap shrink-0"
              >
                {seeding ? 'Saving...' : 'Import Starter Pack'}
              </button>
            </div>
          )}

          {formOpen ? (
            <form onSubmit={(e) => void handleSave(e)} className="border border-slate-200 rounded-xl p-5 space-y-4 bg-slate-50/60">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  {editingId ? 'Edit OPD Examination Template' : 'Create Custom OPD Template'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    setEditingId(null);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Template Title
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={draft.title}
                    onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                    placeholder="e.g. Viral Fever & Throat Exam"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Shorthand Code
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={draft.shorthandTag}
                    onChange={(e) => setDraft((d) => ({ ...d, shorthandTag: e.target.value }))}
                    placeholder="e.g. FEV / URTI"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Chief Complaint Shorthand (Quick-Insert at Check-in)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={draft.complaintText}
                  onChange={(e) => setDraft((d) => ({ ...d, complaintText: e.target.value }))}
                  placeholder="e.g. Fever, sore throat, and body ache x 2 days"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Vitals Snippet
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={draft.vitalsSnippet}
                  onChange={(e) => setDraft((d) => ({ ...d, vitalsSnippet: e.target.value }))}
                  placeholder="e.g. Vitals: Temp 100.4 F | BP 118/76 mmHg | PR 90 bpm | SpO2 98%"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Exam Findings &amp; Assessment Preset
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={draft.diagnosisSnippet}
                  onChange={(e) => setDraft((d) => ({ ...d, diagnosisSnippet: e.target.value }))}
                  placeholder="e.g. Acute viral URTI; throat mildly congested, chest clear."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Default Rx / Advice (Optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={draft.rxSnippet}
                  onChange={(e) => setDraft((d) => ({ ...d, rxSnippet: e.target.value }))}
                  placeholder="1. Tab Paracetamol 650mg SOS&#10;2. Warm saline gargles TID"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    setEditingId(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Template'}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter templates by title, shorthand, or diagnosis..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <button
                type="button"
                onClick={startNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                New Template
              </button>
            </div>
          )}

          {/* Templates List */}
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No templates match your search. Click &ldquo;New Template&rdquo; to create one.
              </div>
            ) : (
              filtered.map((tpl) => (
                <div key={tpl.id} className="p-4 bg-white space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {tpl.shorthandTag && (
                          <>
                            <span className="font-mono font-semibold text-teal-700">
                              {tpl.shorthandTag}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{tpl.isCustom ? 'Clinic Custom' : 'Starter Preset'}</span>
                      </div>
                      <h4 className="font-display text-sm font-bold text-slate-900 mt-0.5">
                        {tpl.title}
                      </h4>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {onApplyTemplate && (
                        <button
                          type="button"
                          onClick={() => {
                            onApplyTemplate(tpl);
                            onClose();
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0"
                        >
                          Apply to Consult
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEdit(tpl)}
                        aria-label={`Edit ${tpl.title}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
                      >
                        <Pencil className="w-3 h-3" />
                        {tpl.isCustom ? 'Edit' : 'Customize'}
                      </button>
                      {tpl.isCustom && (
                        <button
                          type="button"
                          disabled={busyDeleteId === tpl.id}
                          onClick={() => void handleDelete(tpl.id, tpl.title)}
                          aria-label={`Delete ${tpl.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    {tpl.complaintText && (
                      <div>
                        <span className="font-medium text-slate-700">Complaint: </span>
                        <span>{tpl.complaintText}</span>
                      </div>
                    )}
                    {tpl.vitalsSnippet && (
                      <div className="font-mono text-slate-700">{tpl.vitalsSnippet}</div>
                    )}
                    {tpl.diagnosisSnippet && (
                      <div>
                        <span className="font-medium text-slate-700">Assessment: </span>
                        <span>{tpl.diagnosisSnippet}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
