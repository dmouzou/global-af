import React, { useState } from 'react';
import { CalendarClock, Flag, MapPin, Search, ShieldAlert, Wifi, Zap } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { callError, CONTRACT_LABEL, CONTRACTS, deadlineLabel, MemberJob, REPORT_REASONS, useMemberJobs } from '../../../lib/jobs';
import { reportJobCallable } from '../../../lib/firebase';
import { Btn, EmptyState, Gate, inputCls, Modal, PageTitle, Panel, Pill } from '../ui';

const SUBTITLE = "Des offres relues par l'équipe, dans votre pays. Postuler ne coûte jamais rien : aucun employeur sérieux ne demande de payer pour candidater.";

/** Lien de candidature : seul le mode choisi par l'équipe est proposé. */
const ApplyAction: React.FC<{ job: MemberJob }> = ({ job }) => {
  const href = job.applyType === 'email' ? `mailto:${job.applyValue}?subject=${encodeURIComponent(`Candidature : ${job.title}`)}`
    : job.applyType === 'phone' ? `tel:${job.applyValue.replace(/\s/g, '')}` : job.applyValue;
  const label = job.applyType === 'email' ? 'Écrire à l\'employeur' : job.applyType === 'phone' ? 'Appeler' : 'Ouvrir le lien de candidature';
  return (
    <div className="rounded-2xl bg-mist p-4">
      <p className="text-[12px] font-bold uppercase tracking-wider text-ink/50">Comment postuler</p>
      <p className="mt-1.5 break-all font-mono text-[14px] font-bold">{job.applyValue}</p>
      <a href={href} {...(job.applyType === 'url' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full bg-wax px-5 py-2.5 text-sm font-bold text-white transition hover:bg-wax-deep">{label}</a>
    </div>
  );
};

const ReportForm: React.FC<{ job: MemberJob; onDone: () => void }> = ({ job, onDone }) => {
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) return;
    setBusy(true); setMsg(null);
    try {
      await reportJobCallable({ jobId: job.id, reason, comment: comment.trim() || undefined });
      setMsg({ ok: true, text: "Merci, votre signalement est transmis à l'équipe. L'offre n'est pas retirée automatiquement : elle est relue." });
    } catch (err) {
      setMsg({ ok: false, text: callError(err, "Le signalement n'a pas pu être envoyé.") });
    } finally { setBusy(false); }
  };

  if (msg?.ok) {
    return (
      <div>
        <p role="status" className="rounded-2xl bg-leaf/10 p-3.5 text-[14px] font-semibold text-leaf-deep">{msg.text}</p>
        <div className="mt-4 flex justify-end"><Btn onClick={onDone}>Fermer</Btn></div>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset>
        <legend className="text-sm font-bold">Pourquoi signalez-vous cette offre ?</legend>
        <div className="mt-2 space-y-2">
          {REPORT_REASONS.map(r => (
            <label key={r.id} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl px-4 py-2.5 text-[15px] ring-1 transition ${reason === r.id ? 'bg-ink text-white ring-ink' : 'bg-white ring-ink/15 hover:ring-ink/40'}`}>
              <input type="radio" name="reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="h-4 w-4 accent-wax" />{r.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm font-bold">Précisions (facultatif)
        <textarea rows={3} maxLength={300} value={comment} onChange={e => setComment(e.target.value)} className={inputCls} /></label>
      {msg && <p role="alert" className="rounded-2xl bg-rose-50 p-3 text-[14px] font-semibold text-rose-700">{msg.text}</p>}
      <div className="flex justify-end gap-2.5"><Btn type="button" kind="ghost" onClick={onDone}>Annuler</Btn><Btn type="submit" disabled={!reason || busy}>{busy ? 'Envoi…' : 'Envoyer le signalement'}</Btn></div>
    </form>
  );
};

export const JobsTab: React.FC<{ onActivate: (plan: 'standard' | 'premium') => void }> = ({ onActivate }) => {
  const { currentUser } = useApp();
  const activated = !!currentUser?.isActivated;
  const { jobs, loading, error, reload } = useMemberJobs(activated);
  const [query, setQuery] = useState('');
  const [contract, setContract] = useState('all');
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [detail, setDetail] = useState<MemberJob | null>(null);
  const [reporting, setReporting] = useState(false);

  if (!currentUser) return null;

  if (!activated) {
    return (
      <div>
        <PageTitle title="Offres d'emploi" subtitle={SUBTITLE} />
        <Gate pill="Pass requis" title="Les offres d'emploi sont réservées aux membres avec un Pass actif."
          text="Avec un Pass, vous voyez l'employeur, le détail du poste et la façon de postuler. Le Pass d'entrée coûte 3 000 FCFA, avec 7 jours pour vous rétracter. Candidater ne vous coûte rien de plus.">
          <Btn onClick={() => onActivate('standard')}><Zap className="h-4 w-4" />Activer le Pass (3 000 FCFA)</Btn>
          <Btn kind="ghost" onClick={() => onActivate('premium')}>Voir le VIP Premium</Btn>
        </Gate>
      </div>
    );
  }

  const q = query.trim().toLowerCase();
  const list = jobs.filter(j =>
    (contract === 'all' || j.contract === contract) && (!remoteOnly || j.remote) &&
    (!q || [j.title, j.company, j.sector, j.city].some(x => x.toLowerCase().includes(q))));
  const closeDetail = () => { setDetail(null); setReporting(false); };

  return (
    <div>
      <PageTitle title="Offres d'emploi" subtitle={SUBTITLE} />

      <p className="mb-5 flex items-start gap-2.5 rounded-2xl bg-sun/30 p-3.5 text-[14px] leading-relaxed text-ink">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <span>Méfiez-vous de toute demande d'argent (frais de dossier, caution, formation obligatoire) et ne partagez jamais votre code de retrait. Si une offre vous demande de payer, signalez-la depuis sa fiche.</span>
      </p>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Type de contrat">
          {[{ id: 'all', label: 'Tous' }, ...CONTRACTS.map(c => ({ id: c, label: CONTRACT_LABEL[c] }))].map(c => (
            <button key={c.id} role="tab" aria-selected={contract === c.id} onClick={() => setContract(c.id)}
              className={`min-h-10 shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${contract === c.id ? 'bg-ink text-white' : 'bg-white text-ink/70 ring-1 ring-ink/10 hover:text-ink'}`}>{c.label}</button>
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-bold"><input type="checkbox" checked={remoteOnly} onChange={e => setRemoteOnly(e.target.checked)} className="h-4 w-4 accent-wax" />Télétravail possible</label>
          <label className="relative block w-full sm:w-72">
            <span className="sr-only">Rechercher une offre</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Poste, employeur, ville"
              className="w-full rounded-full border border-ink/10 bg-white py-2.5 pl-11 pr-4 text-[15px] outline-none focus:border-wax" />
          </label>
        </div>
      </div>

      {loading ? <p className="py-10 text-center text-[15px] text-ink/55">Chargement des offres…</p>
        : error ? (
          <Panel><p role="alert" className="text-[15px] font-semibold text-rose-700">{error}</p><Btn className="mt-4" kind="ghost" onClick={reload}>Réessayer</Btn></Panel>
        ) : list.length === 0 ? (
          <EmptyState title={jobs.length === 0 ? "Aucune offre pour votre pays pour le moment" : 'Aucune offre ne correspond'}
            text={jobs.length === 0 ? "Les offres apparaissent ici dès qu'elles sont vérifiées et publiées. Les offres dont la date limite est passée sont retirées de la liste." : 'Essayez un autre type de contrat ou effacez la recherche.'} />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {list.map(j => (
              <li key={j.id}>
                <article className="flex h-full flex-col justify-between rounded-3xl bg-white p-5 ring-1 ring-ink/10">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone="ink">{CONTRACT_LABEL[j.contract] ?? j.contract}</Pill>
                      <Pill>{j.sector}</Pill>
                      {j.remote && <Pill tone="leaf"><Wifi className="h-3 w-3" />Télétravail</Pill>}
                    </div>
                    <h3 className="mt-3 font-display text-xl font-bold leading-snug">{j.title}</h3>
                    <p className="mt-0.5 text-[15px] font-semibold text-ink/70">{j.company}</p>
                    <p className="mt-2 line-clamp-3 text-[15px] leading-relaxed text-ink/65">{j.description}</p>
                    <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink/55">
                      <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{j.city}</span>
                      {j.deadline && <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" />jusqu'au {deadlineLabel(j.deadline)}</span>}
                    </p>
                  </div>
                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-ink/8 pt-4">
                    <span className="text-[13px] font-semibold text-ink/55">{j.salaryNote ?? 'Rémunération non précisée'}</span>
                    <Btn onClick={() => setDetail(j)}>Voir l'offre</Btn>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}

      <Modal open={!!detail} onClose={closeDetail} wide title={reporting ? 'Signaler cette offre' : detail?.title ?? ''} subtitle={reporting ? detail?.title : detail ? `${detail.company} · ${detail.city}` : undefined}>
        {detail && (reporting ? <ReportForm job={detail} onDone={closeDetail} /> : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="ink">{CONTRACT_LABEL[detail.contract] ?? detail.contract}</Pill><Pill>{detail.sector}</Pill>
              {detail.remote && <Pill tone="leaf"><Wifi className="h-3 w-3" />Télétravail possible</Pill>}
              {detail.deadline && <Pill tone="sun"><CalendarClock className="h-3 w-3" />jusqu'au {deadlineLabel(detail.deadline)}</Pill>}
            </div>
            <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink/80">{detail.description}</p>
            {detail.requirements.length > 0 && (
              <div><h3 className="font-display text-lg font-bold">Profil recherché</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] text-ink/75">{detail.requirements.map((r, i) => <li key={i}>{r}</li>)}</ul></div>
            )}
            {detail.salaryNote && <p className="text-[15px]"><span className="font-bold">Rémunération : </span>{detail.salaryNote}</p>}
            <p className="rounded-2xl bg-leaf/10 p-3.5 text-[14px] leading-relaxed text-leaf-deep"><span className="font-bold">Vérification par l'équipe : </span>{detail.verificationNote}</p>
            <ApplyAction job={detail} />
            <div className="flex items-center justify-between gap-3 border-t border-ink/8 pt-4">
              <button type="button" onClick={() => setReporting(true)} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-ink/60 hover:text-rose-700"><Flag className="h-4 w-4" />Signaler cette offre</button>
              <Btn kind="ghost" onClick={closeDetail}>Fermer</Btn>
            </div>
          </div>
        ))}
      </Modal>
    </div>
  );
};
