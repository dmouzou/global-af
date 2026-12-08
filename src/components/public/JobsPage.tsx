import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ArrowRight, CalendarClock, EyeOff, Lock, MapPin, Search, ShieldCheck, Wifi } from 'lucide-react';
import { BabiVector } from '../brand/BabiVector';
import { ScarfRibbon } from '../brand/Illustrations';
import { COUNTRY_META, isCountryCode } from '../../data/countryMeta';
import { CONTRACT_LABEL, CONTRACTS, deadlineLabel, usePublicJobs } from '../../lib/jobs';
import { CtaBand, Eyebrow, GhostButton, PageHero, PrimaryButton } from '../ui/kit';

interface JobsPageProps {
  onGoToDashboard: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export const JobsPage: React.FC<JobsPageProps> = ({ onGoToDashboard, onOpenAuth }) => {
  const { currentUser } = useApp();
  const { jobs, loading, error } = usePublicJobs();
  const [contract, setContract] = useState('all');
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const filtered = jobs.filter(j =>
    (contract === 'all' || j.contract === contract) &&
    (!q || [j.title, j.sector, j.city].some(x => x.toLowerCase().includes(q))));
  const act = () => (currentUser ? onGoToDashboard() : onOpenAuth('signup'));

  return (
    <div className="bg-white text-ink">
      <PageHero
        eyebrow="Offres d'emploi"
        title="Des offres relues par l'équipe, sans frais pour le candidat."
        subtitle="Chaque offre est vérifiée avant publication, avec une note qui dit comment. Ici, vous voyez un aperçu : l'employeur, le détail du poste et le contact de candidature sont réservés aux membres avec un Pass actif."
        actions={
          <>
            {!currentUser && <PrimaryButton onClick={() => onOpenAuth('signup')}>Créer mon compte gratuit <ArrowRight className="h-5 w-5" /></PrimaryButton>}
            <GhostButton onClick={() => document.getElementById('offres')?.scrollIntoView({ behavior: 'smooth' })}>Voir les offres</GhostButton>
          </>
        }
        illustration={<BabiVector mood="cheer" prop="phone" size={260} className="mx-auto" />}
      />

      {/* Fonctionnement */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <Eyebrow>Comment ça marche</Eyebrow>
        <h2 className="mt-4 max-w-2xl text-balance font-display text-3xl font-extrabold leading-tight sm:text-4xl">Trois étapes, et aucun paiement pour postuler.</h2>
        <ol className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            { t: 'Parcourir', d: "L'aperçu public montre l'intitulé, le secteur, le contrat et la ville. Il suffit pour savoir si l'offre vous concerne." },
            { t: 'Débloquer', d: "Avec un Pass actif, vous voyez l'employeur, la description, les critères et la façon de postuler, pour les offres de votre pays." },
            { t: 'Postuler et signaler', d: "Vous candidatez directement auprès de l'employeur. Une offre suspecte se signale en un clic : à trois signalements, l'équipe la relit." },
          ].map((s, i) => (
            <li key={s.t} className="rounded-3xl border border-ink/10 bg-white p-6">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink font-display text-lg font-extrabold text-white">{i + 1}</span>
              <h3 className="mt-4 font-display text-xl font-bold">{s.t}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink/65">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Aperçu des offres */}
      <section id="offres" className="scroll-mt-24 bg-mist py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <Eyebrow>Aperçu</Eyebrow>
              <h2 className="mt-4 font-display text-3xl font-extrabold sm:text-4xl">
                {jobs.length > 0 ? `${jobs.length} offre${jobs.length > 1 ? 's' : ''} en ligne` : 'Offres en ligne'}
              </h2>
            </div>
            <label className="relative block w-full lg:w-80">
              <span className="sr-only">Rechercher une offre</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Poste, secteur, ville"
                className="w-full rounded-full border border-ink/10 bg-white py-3 pl-11 pr-4 text-[15px] outline-none focus:border-wax" />
            </label>
          </div>

          <div className="mt-6 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Type de contrat">
            {[{ id: 'all', label: 'Tous' }, ...CONTRACTS.map(c => ({ id: c, label: CONTRACT_LABEL[c] }))].map(c => (
              <button key={c.id} role="tab" aria-selected={contract === c.id} onClick={() => setContract(c.id)}
                className={`min-h-10 shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${contract === c.id ? 'bg-ink text-white' : 'bg-white text-ink/70 ring-1 ring-ink/10 hover:text-ink'}`}>{c.label}</button>
            ))}
          </div>

          {loading ? <p className="mt-8 text-center text-[15px] text-ink/55">Chargement des offres…</p>
            : error ? <p role="alert" className="mt-8 rounded-2xl bg-white p-5 text-[15px] font-semibold text-rose-700 ring-1 ring-ink/10">Les offres ne peuvent pas être affichées pour le moment. Réessayez dans quelques instants.</p>
              : filtered.length === 0 ? (
                <div className="mt-8 grid items-center gap-6 rounded-[2rem] border-2 border-dashed border-ink/15 bg-white p-8 sm:grid-cols-[auto_1fr] sm:p-10">
                  <BabiVector mood="think" prop="book" size={120} className="mx-auto" />
                  <div className="text-center sm:text-left">
                    <h3 className="font-display text-2xl font-bold">{jobs.length === 0 ? 'Les premières offres arrivent.' : 'Aucune offre ne correspond.'}</h3>
                    <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink/65">
                      {jobs.length === 0
                        ? "Aucune offre n'est en ligne pour le moment. Nous ne publions une offre qu'après l'avoir vérifiée : mieux vaut peu d'offres que des offres douteuses."
                        : 'Essayez un autre type de contrat ou effacez la recherche.'}
                    </p>
                    {jobs.length === 0 && !currentUser && <PrimaryButton className="mt-5" onClick={() => onOpenAuth('signup')}>Créer mon compte gratuit</PrimaryButton>}
                  </div>
                </div>
              ) : (
                <ul className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {filtered.map(j => (
                    <li key={j.id}>
                      <article className="flex h-full flex-col justify-between rounded-3xl bg-white p-6 ring-1 ring-ink/10">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-ink px-3 py-1 text-xs font-bold text-white">{CONTRACT_LABEL[j.contract] ?? j.contract}</span>
                            <span className="rounded-full bg-mist px-3 py-1 text-xs font-bold text-ink/70">{j.sector}</span>
                            {j.remote && <span className="inline-flex items-center gap-1 rounded-full bg-leaf/10 px-2.5 py-1 text-xs font-bold text-leaf-deep"><Wifi className="h-3 w-3" />Télétravail</span>}
                          </div>
                          <h3 className="mt-4 font-display text-xl font-bold leading-snug">{j.title}</h3>
                          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink/55">
                            <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{j.city}</span>
                            {j.deadline && <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" />jusqu'au {deadlineLabel(j.deadline)}</span>}
                          </p>
                          {j.countries.length > 0 && (
                            <p className="mt-2 text-[13px] text-ink/55" aria-label="Pays concernés">
                              {j.countries.map(c => isCountryCode(c) ? `${COUNTRY_META[c].flag} ${COUNTRY_META[c].name.fr}` : c).join(' · ')}
                            </p>
                          )}
                        </div>
                        <div className="mt-6 space-y-3">
                          <p className="flex items-center gap-2 rounded-2xl bg-mist px-3.5 py-2.5 text-[13px] font-semibold text-ink/65"><EyeOff className="h-4 w-4 shrink-0" />Employeur et contact visibles avec un Pass actif</p>
                          <button onClick={act} className="flex w-full items-center justify-center gap-2 rounded-full bg-ink py-3 font-bold text-white transition hover:bg-wax">
                            {currentUser ? 'Voir dans mon espace' : 'Créer mon compte'} <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </article>
                    </li>
                  ))}
                </ul>
              )}
        </div>
      </section>

      {/* Règles */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid gap-8 rounded-[2rem] bg-ink p-8 text-white sm:p-12 lg:grid-cols-[auto_1fr]">
          <ShieldCheck className="h-12 w-12 text-sun" />
          <div>
            <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Nos règles de publication</h2>
            <ul className="mt-5 grid gap-x-10 gap-y-3 text-[15px] leading-relaxed text-white/80 md:grid-cols-2">
              <li>Une offre n'est publiée qu'avec une note de vérification, lisible par les membres.</li>
              <li>Nous refusons toute offre qui demande de payer : frais de dossier, caution, versement préalable.</li>
              <li>Nous ne faisons pas payer les candidatures. Le Pass donne accès aux coordonnées, pas à un poste.</li>
              <li>Aucune offre n'est garantie, et nous ne sommes pas l'employeur : le recrutement reste entre vous et lui.</li>
              <li>Les offres sont montrées aux membres du ou des pays concernés, jusqu'à leur date limite.</li>
              <li>Un signalement se fait en un clic. À trois signalements, l'offre est relue par l'équipe.</li>
            </ul>
          </div>
        </div>
        <p className="mt-6 flex items-center gap-2 text-[13px] text-ink/55"><Lock className="h-3.5 w-3.5" />Seul l'aperçu est public : l'employeur et le contact ne sont jamais lisibles sans Pass actif.</p>
      </section>

      <CtaBand
        title="Prêt à voir les offres de votre pays ?"
        text="Le compte est gratuit. Vous choisissez ensuite si vous activez le Pass."
        cta={currentUser ? 'Aller à mon espace' : 'Créer mon compte gratuit'}
        onClick={act}
      />
      <ScarfRibbon />
    </div>
  );
};
