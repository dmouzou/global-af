import React, { useState } from 'react';
import { CalendarClock, Flag, MapPin, Plus, ShieldAlert } from 'lucide-react';
import { useCountries } from '../../../lib/useCountries';
import { COUNTRY_META, isCountryCode } from '../../../data/countryMeta';
import {
  AdminJob, APPLY_LABEL, callError, CONTRACT_LABEL, CONTRACTS, deadlineLabel, JobStatus, REPORT_REASON_LABEL, useAdminJobs, useJobReports,
} from '../../../lib/jobs';
import { adminSaveJobCallable, adminSetJobStatusCallable } from '../../../lib/firebase';
import { Btn, EmptyState, inputCls, Modal, PageTitle, Panel, Pill } from '../../dashboard/ui';

const STATUS_LABEL: Record<JobStatus, string> = { published: 'Publiée', draft: 'Brouillon', closed: 'Clôturée' };
const FILTERS: { id: string; label: string }[] = [
  { id: 'all', label: 'Toutes' }, { id: 'review', label: 'À revoir' }, { id: 'published', label: 'Publiées' },
  { id: 'draft', label: 'Brouillons' }, { id: 'closed', label: 'Clôturées' },
];

interface Form {
  title: string; company: string; sector: string; contract: string; city: string; remote: boolean; countries: string[];
  description: string; requirements: string; salaryNote: string; applyType: 'email' | 'url' | 'phone'; applyValue: string;
  deadline: string; verificationNote: string; publish: boolean;
}
const EMPTY: Form = {
  title: '', company: '', sector: '', contract: 'cdi', city: '', remote: false, countries: ['CI'], description: '', requirements: '',
  salaryNote: '', applyType: 'email', applyValue: '', deadline: '', verificationNote: '', publish: false,
};

const APPLY_PLACEHOLDER = { email: 'recrutement@entreprise.com', url: 'https://…', phone: '+225 07 00 00 00 00' };

/** Signalements d'une offre, chargés seulement quand on les ouvre. */
const Reports: React.FC<{ jobId: string }> = ({ jobId }) => {
  const { rows, loading, error } = useJobReports(jobId);
  if (loading) return <p className="mt-3 text-[13px] text-ink/55">Chargement des signalements…</p>;
  if (error) return <p role="alert" className="mt-3 text-[13px] font-semibold text-rose-700">Lecture des signalements impossible.</p>;
  if (rows.length === 0) return <p className="mt-3 text-[13px] text-ink/55">Aucun signalement.</p>;
  return (
    <ul className="mt-3 space-y-2">
      {rows.map(r => (
        <li key={r.id} className="rounded-2xl bg-mist p-3 text-[13px]">
          <p className="font-bold">{REPORT_REASON_LABEL[r.reason] ?? r.reason}
            {r.createdAtMs > 0 && <span className="ml-2 font-normal text-ink/50">{new Date(r.createdAtMs).toLocaleDateString('fr-FR')}</span>}</p>
          {r.comment && <p className="mt-1 text-ink/70">{r.comment}</p>}
        </li>
      ))}
    </ul>
  );
};

export const AdminJobs: React.FC = () => {
  const { jobs, loading, error } = useAdminJobs();
  const { all: allCountries } = useCountries();
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [f, setF] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [reportsFor, setReportsFor] = useState<string | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF(p => ({ ...p, [k]: v }));

  const startNew = () => { setEditing(null); setF(EMPTY); setMsg(null); setOpen(true); };
  const startEdit = (j: AdminJob) => {
    setEditing(j.id);
    setF({
      title: j.title, company: j.company, sector: j.sector, contract: j.contract, city: j.city, remote: j.remote, countries: j.countries,
      description: j.description, requirements: j.requirements.join('\n'), salaryNote: j.salaryNote, applyType: j.applyType,
      applyValue: j.applyValue, deadline: j.deadline, verificationNote: j.verificationNote, publish: j.status === 'published',
    });
    setMsg(null); setOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.countries.length === 0) { setMsg({ ok: false, text: 'Choisissez au moins un pays.' }); return; }
    setBusy(true); setMsg(null);
    try {
      const current = editing ? jobs.find(j => j.id === editing) : undefined;
      // Une offre clôturée le reste tant qu'on ne la republie pas explicitement.
      const status: JobStatus = f.publish ? 'published' : current?.status === 'closed' ? 'closed' : 'draft';
      await adminSaveJobCallable({
        jobId: editing || undefined,
        job: {
          title: f.title, company: f.company, sector: f.sector, contract: f.contract, city: f.city, remote: f.remote,
          countries: f.countries, description: f.description,
          requirements: f.requirements.split('\n').map(x => x.trim()).filter(Boolean),
          salaryNote: f.salaryNote.trim() || undefined, applyType: f.applyType, applyValue: f.applyValue.trim(),
          deadline: f.deadline || undefined, verificationNote: f.verificationNote, status,
        },
      });
      setOpen(false);
    } catch (err) {
      setMsg({ ok: false, text: callError(err, "L'enregistrement de l'offre a échoué.") });
    } finally { setBusy(false); }
  };

  const setStatus = async (j: AdminJob, status: JobStatus, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setMsg(null);
    try { await adminSetJobStatusCallable({ jobId: j.id, status }); }
    catch (err) { setMsg({ ok: false, text: callError(err, 'Le changement de statut a échoué.') }); }
  };

  const toReview = jobs.filter(j => j.needsReview).length;
  const list = jobs.filter(j => filter === 'all' ? true : filter === 'review' ? j.needsReview : j.status === filter);

  return (
    <div className="space-y-5">
      <PageTitle title="Offres d'emploi"
        subtitle="Une offre n'est publiée qu'après vérification, avec une note qui dit comment. Aucune offre ne doit demander de payer au candidat : le serveur refuse les formulations courantes, mais la relecture reste humaine."
        action={<Btn onClick={startNew}><Plus className="h-4 w-4" />Nouvelle offre</Btn>} />

      {toReview > 0 && (
        <p role="status" className="flex items-start gap-2 rounded-2xl bg-sun/30 p-3.5 text-[14px] font-semibold text-ink">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          {toReview} offre{toReview > 1 ? 's' : ''} signalée{toReview > 1 ? 's' : ''} au moins trois fois. Elle{toReview > 1 ? 's restent' : ' reste'} visible{toReview > 1 ? 's' : ''} tant que vous ne l'avez pas clôturée ou republiée.
        </p>
      )}
      {msg && !open && <p role="alert" className="rounded-2xl bg-rose-50 p-3.5 text-[14px] font-semibold text-rose-700">{msg.text}</p>}

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filtrer les offres">
        {FILTERS.map(x => (
          <button key={x.id} role="tab" aria-selected={filter === x.id} onClick={() => setFilter(x.id)}
            className={`min-h-10 shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${filter === x.id ? 'bg-ink text-white' : 'bg-white text-ink/70 ring-1 ring-ink/10 hover:text-ink'}`}>
            {x.label}{x.id === 'review' && toReview > 0 ? ` (${toReview})` : ''}
          </button>
        ))}
      </div>

      {loading ? <p className="text-[15px] text-ink/55">Chargement…</p>
        : error ? <p role="alert" className="rounded-2xl bg-rose-50 p-3.5 text-[14px] font-semibold text-rose-700">Lecture des offres refusée pour ce compte.</p>
          : list.length === 0 ? (
            <EmptyState title={jobs.length === 0 ? 'Aucune offre' : 'Aucune offre dans ce filtre'}
              text={jobs.length === 0 ? "Saisissez la première : employeur, contrat, pays, mode de candidature et note de vérification. Enregistrée en brouillon, elle n'est visible de personne." : 'Essayez un autre filtre.'}
              mood="wave" prop="shield" action={jobs.length === 0 ? <Btn onClick={startNew}>Créer une offre</Btn> : undefined} />
          ) : (
            <ul className="space-y-3">
              {list.map(j => (
                <li key={j.id}><Panel>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-display text-lg font-bold leading-snug">{j.title}</p>
                      <p className="mt-0.5 text-[14px] text-ink/65">{j.company} · {j.sector}</p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink/55">
                        <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{j.city}{j.remote ? ' · télétravail possible' : ''}</span>
                        {j.deadline && <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" />jusqu'au {deadlineLabel(j.deadline)}</span>}
                        <span>{j.countries.join(', ')}</span>
                        <span>{APPLY_LABEL[j.applyType]}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <Pill tone="ink">{CONTRACT_LABEL[j.contract] ?? j.contract}</Pill>
                      <Pill tone={j.status === 'published' ? 'leaf' : j.status === 'closed' ? 'mist' : 'sun'}>{STATUS_LABEL[j.status]}</Pill>
                      {j.reportCount > 0 && <Pill tone={j.needsReview ? 'rose' : 'mist'}><Flag className="h-3 w-3" />{j.needsReview ? 'À revoir · ' : ''}{j.reportCount} signalement{j.reportCount > 1 ? 's' : ''}</Pill>}
                    </div>
                  </div>
                  <p className="mt-3 rounded-2xl bg-mist p-3 text-[13px] leading-relaxed text-ink/70"><span className="font-bold text-ink">Vérification : </span>{j.verificationNote}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Btn kind="ghost" onClick={() => startEdit(j)}>Modifier</Btn>
                    {j.status !== 'published' && <Btn onClick={() => setStatus(j, 'published')}>{j.status === 'closed' ? 'Republier' : 'Publier'}</Btn>}
                    {j.status === 'published' && <Btn kind="ghost" onClick={() => setStatus(j, 'draft')}>Repasser en brouillon</Btn>}
                    {j.status === 'published' && <Btn kind="ghost" className="!text-rose-700" onClick={() => setStatus(j, 'closed', 'Clôturer cette offre ? Elle disparaîtra de la liste des membres et de la page publique.')}>Clôturer</Btn>}
                    {j.reportCount > 0 && <Btn kind="ghost" onClick={() => setReportsFor(reportsFor === j.id ? null : j.id)}>{reportsFor === j.id ? 'Masquer les signalements' : 'Voir les signalements'}</Btn>}
                  </div>
                  {reportsFor === j.id && <Reports jobId={j.id} />}
                </Panel></li>
              ))}
            </ul>
          )}

      <Modal open={open} onClose={() => setOpen(false)} wide title={editing ? "Modifier l'offre" : 'Nouvelle offre'}>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-bold sm:col-span-2">Intitulé du poste<input required minLength={5} maxLength={120} value={f.title} onChange={e => set('title', e.target.value)} className={inputCls} /></label>
          <label className="text-sm font-bold">Employeur<input required minLength={2} maxLength={100} value={f.company} onChange={e => set('company', e.target.value)} className={inputCls} /></label>
          <label className="text-sm font-bold">Secteur<input required minLength={2} maxLength={60} value={f.sector} onChange={e => set('sector', e.target.value)} placeholder="Commerce, santé, numérique…" className={inputCls} /></label>
          <label className="text-sm font-bold">Contrat<select value={f.contract} onChange={e => set('contract', e.target.value)} className={inputCls}>{CONTRACTS.map(c => <option key={c} value={c}>{CONTRACT_LABEL[c]}</option>)}</select></label>
          <label className="text-sm font-bold">Ville<input required minLength={2} maxLength={80} value={f.city} onChange={e => set('city', e.target.value)} className={inputCls} /></label>
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-bold">Pays concernés</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {allCountries.map(c => {
                const on = f.countries.includes(c.code);
                const meta = isCountryCode(c.code) ? COUNTRY_META[c.code] : null;
                return (
                  <button key={c.code} type="button" aria-pressed={on}
                    onClick={() => set('countries', on ? f.countries.filter(x => x !== c.code) : [...f.countries, c.code])}
                    className={`min-h-10 rounded-full px-4 text-sm font-bold ring-1 transition ${on ? 'bg-ink text-white ring-ink' : 'bg-white text-ink/70 ring-ink/15 hover:ring-ink/40'}`}>
                    {meta?.flag} {meta?.name.fr ?? c.code}{!c.enabled && <span className="ml-1 text-[11px] font-semibold opacity-70">(fermé)</span>}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs text-ink/50">Seuls les membres de ces pays voient l'offre.</p>
          </fieldset>
          <label className="text-sm font-bold sm:col-span-2">Description<textarea required minLength={30} maxLength={3000} rows={5} value={f.description} onChange={e => set('description', e.target.value)} className={inputCls} />
            <span className="mt-1 block text-xs font-normal text-ink/50">{f.description.trim().length}/3000 · 30 caractères minimum</span></label>
          <label className="text-sm font-bold sm:col-span-2">Critères (un par ligne, 10 au maximum)<textarea rows={3} value={f.requirements} onChange={e => set('requirements', e.target.value)} placeholder={'BTS ou licence\n2 ans d\'expérience'} className={inputCls} /></label>
          <label className="text-sm font-bold">Rémunération (facultatif)<input maxLength={80} value={f.salaryNote} onChange={e => set('salaryNote', e.target.value)} placeholder="Selon profil, à négocier…" className={inputCls} /></label>
          <label className="text-sm font-bold">Date limite (facultatif)<input type="date" value={f.deadline} onChange={e => set('deadline', e.target.value)} className={inputCls} /></label>
          <label className="text-sm font-bold">Mode de candidature<select value={f.applyType} onChange={e => set('applyType', e.target.value as Form['applyType'])} className={inputCls}>{(['email', 'url', 'phone'] as const).map(t => <option key={t} value={t}>{APPLY_LABEL[t]}</option>)}</select></label>
          <label className="text-sm font-bold">Contact de candidature<input required value={f.applyValue} onChange={e => set('applyValue', e.target.value)} placeholder={APPLY_PLACEHOLDER[f.applyType]} className={inputCls} />
            <span className="mt-1 block text-xs font-normal text-ink/50">Visible seulement des membres avec un Pass actif.</span></label>
          <label className="text-sm font-bold sm:col-span-2">Note de vérification
            <textarea required minLength={10} maxLength={300} rows={2} value={f.verificationNote} onChange={e => set('verificationNote', e.target.value)} placeholder="Ex. : employeur joint par téléphone le 12/12, existence confirmée au registre du commerce." className={inputCls} />
            <span className="mt-1 block text-xs font-normal text-ink/50">Obligatoire, visible des membres. Dites ce que vous avez réellement contrôlé.</span></label>
          <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={f.remote} onChange={e => set('remote', e.target.checked)} className="h-4 w-4 accent-wax" />Télétravail possible</label>
          <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={f.publish} onChange={e => set('publish', e.target.checked)} className="h-4 w-4 accent-wax" />Publier (sinon brouillon)</label>
          {msg && <p role="alert" className="rounded-2xl bg-rose-50 p-3 text-[14px] font-semibold text-rose-700 sm:col-span-2">{msg.text}</p>}
          <div className="flex justify-end gap-2.5 sm:col-span-2"><Btn type="button" kind="ghost" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" disabled={busy}>{busy ? 'Enregistrement…' : editing ? 'Enregistrer' : "Créer l'offre"}</Btn></div>
        </form>
      </Modal>
    </div>
  );
};
