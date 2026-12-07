import type { Metadata } from "next";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import Link from "next/link";
import { Check, X, Smartphone, Share2, FileCheck, ChevronDown } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import CalendlyButton from "@/components/CalendlyButton";
import CircularCarousel from "@/components/CircularCarousel";
import { getPilotSlotsRemaining, getPlatformSettings } from "@/lib/pilot";

export const metadata: Metadata = pageMetadata({
  // Convention du site : la marque est ajoutée en suffixe (" | Misstice")
  // par pageMetadata/brandTitle, comme sur toutes les autres pages — on
  // garde ce format plutôt que "Misstice – …" pour rester cohérent.
  title: "Devenir prestataire événementiel : page pro gratuite",
  description:
    "Traiteur, DJ, photographe, décorateur : créez gratuitement votre page pro Misstice, recevez des demandes de devis et des paiements sécurisés.",
  path: "/devenir-prestataire",
});

const CTA_HREF = "/creer?type=pro";

// Catégories de prestataires ciblées (Bloc "Pour quels prestataires ?").
// Texte seul, volontairement SANS lien : aucune page catégorie générique
// (sans ville) n'existe encore sur le site — seules les combinaisons
// ville × catégorie existent (/prestataires/ville/[ville]/[categorie]).
const targetCategories = [
  "Traiteurs",
  "DJ et animateurs",
  "Photographes et vidéastes",
  "Décorateurs et fleuristes",
  "Pâtissiers et wedding cakes",
  "Maquilleuses et coiffeuses",
  "Location de matériel",
  "Wedding planners",
];

const steps = [
  {
    icon: Smartphone,
    title: "1. Créez votre page",
    text: "Photos, description, prestations, zone d'intervention. Comptez une dizaine de minutes.",
  },
  {
    icon: Share2,
    title: "2. Partagez-la",
    text: "Sur Instagram, dans votre signature email ou par carte de visite digitale. Avec le Pack Pro, vous avez aussi un lien et un QR code dédiés.",
  },
  {
    icon: FileCheck,
    title: "3. Recevez des demandes de devis",
    text: "Les particuliers vous contactent depuis votre page. Vous envoyez votre devis en ligne et le paiement est sécurisé.",
  },
];

// Tableau comparatif (Bloc "Pourquoi créer votre page sur Misstice ?") —
// sobre, sans nom de concurrent.
const comparisonRows = [
  "Page pro avec prestations et tarifs",
  "Devis en ligne",
  "Paiement sécurisé par séquestre",
  "Agenda de disponibilités",
];

// FAQ publiée : 5 questions existantes + 2 nouvelles (Instagram, Gratuit vs
// Pack Pro). Reprises à l'identique dans le JSON-LD FAQPage ci-dessous.
const faqs = [
  {
    q: "Combien ça coûte de s'inscrire ?",
    a: "La création de votre page pro est entièrement gratuite, sans engagement. Le Pack Pro (options avancées) est optionnel.",
  },
  {
    q: "Comment fonctionne la commission ?",
    a: "Une commission de 15 % est prélevée uniquement sur les prestations effectivement réservées via Misstice, au moment du paiement.",
  },
  {
    q: "Quand suis-je payé ?",
    a: "Le client règle l'intégralité du devis dès son acceptation, en sécurité chez Misstice (séquestre Stripe). Votre part est versée automatiquement sur votre compte 72h après la date de l'événement, sauf signalement du client pendant ce délai. Pour les catégories nécessitant une rencontre préalable (Traiteur, Robe & Tenue, Coiffure & Maquillage), la réservation est confirmée après cette rencontre — et automatiquement si le client ne répond pas avant la date limite, pour que vous ne restiez jamais sans réponse.",
  },
  {
    q: "Puis-je demander un acompte à la réservation ?",
    a: "Oui. Depuis votre profil, choisissez un pourcentage d'acompte (jusqu'à 50 % de votre part), avec une valeur pré-remplie selon votre métier (par exemple 50 % pour un traiteur) — ajustable à tout moment, et modifiable aussi au cas par cas sur chaque devis.",
  },
  {
    q: "Puis-je m'inscrire pour plusieurs types d'événements à la fois ?",
    a: "Oui. Vous choisissez librement les types d'événements que vous couvrez (mariage, anniversaire, baptême, gala, baby shower…) et vous pouvez modifier cette liste à tout moment depuis votre profil.",
  },
  {
    q: "Puis-je partager ma page sur Instagram ?",
    a: "Oui. Votre page Misstice a sa propre adresse, que vous pouvez mettre dans votre bio Instagram, votre signature email ou votre carte de visite digitale.",
  },
  {
    q: "Quelle différence entre le compte gratuit et le Pack Pro ?",
    a: "Le compte gratuit inclut la page personnalisable, l'agenda, les devis en ligne et la carte de visite. Le Pack Pro ajoute un lien et un QR code dédiés, des statistiques et une mise en avant.",
  },
];

// FAQ EN ATTENTE — ne pas publier avant validation de Grâce (infos à
// vérifier). Une fois confirmées : les ajouter au tableau `faqs` ci-dessus
// (elles seront alors reprises automatiquement dans le JSON-LD FAQPage).
//
// { q: "Faut-il un numéro SIRET pour s'inscrire ?",
//   a: "[À VÉRIFIER PAR GRÂCE] Vous pouvez créer votre page sans SIRET. Le badge « Vérifié » est attribué après contrôle de vos informations professionnelles." },
// { q: "Dans quelles villes Misstice est-il disponible ?",
//   a: "[À VÉRIFIER PAR GRÂCE] Partout en France : vous indiquez vous-même votre zone d'intervention." },

const webPageSchema = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Devenir prestataire événementiel : page pro gratuite",
  description:
    "Traiteur, DJ, photographe, décorateur : créez gratuitement votre page pro Misstice, recevez des demandes de devis et des paiements sécurisés.",
  url: `${SITE_URL}/devenir-prestataire`,
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

export default async function DevenirPrestatairePage() {
  const [slotsRemaining, { pilotDurationMonths }] = await Promise.all([
    getPilotSlotsRemaining(),
    getPlatformSettings(),
  ]);

  return (
    <>
      <Header />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
      <main className="bg-cream">
        {/* ── Bloc 1 : premier écran — titre + bouton, visuels en fond ── */}
        <section className="grain relative overflow-hidden bg-cream pb-10 pt-6 sm:pb-14 sm:pt-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-violet/20 blur-[90px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-40 -right-24 h-96 w-96 rounded-full bg-gold/25 blur-[100px]"
          />
          <CircularCarousel variant="background" />

          <div className="relative mx-auto max-w-2xl px-5 text-center sm:px-8">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet/20 bg-white/80 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-violet backdrop-blur-sm">
              Espace prestataires · Phase pilote
            </span>
            <h1 className="mt-4 font-hero text-hero font-bold leading-[1.05] tracking-tight text-plum">
              Créez votre <span className="text-violet">page pro</span>
              <span className="mt-2 block font-display text-xl font-semibold normal-case tracking-normal text-slate sm:text-2xl">
                de prestataire événementiel
              </span>
            </h1>
            <p className="mx-auto mt-5 max-w-md text-base leading-relaxed text-slate sm:text-[17px]">
              Une seule page, personnalisable et à partager partout. Misstice
              aide les prestataires événementiels — traiteurs, DJ,
              photographes, décorateurs, pâtissiers, maquilleuses — à trouver
              des clients qui organisent mariages, anniversaires, baptêmes,
              galas et baby showers.
            </p>
            <div className="mt-7 flex flex-col items-center gap-3">
              <Link
                href={CTA_HREF}
                className="inline-flex items-center justify-center rounded-full bg-ink px-8 py-4 text-base font-semibold text-cream shadow-lg shadow-ink/20 transition-transform hover:-translate-y-0.5"
              >
                Créer ma page gratuite
              </Link>
              <p className="text-xs text-slate">
                10 minutes · gratuit · sans engagement
              </p>
            </div>

            {/* Sous-navigation de la page (descend vers les sections). */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <a
                href="#fonctionnalites"
                className="rounded-full border border-plum/15 bg-white/70 px-4 py-2 text-xs font-semibold text-plum backdrop-blur-sm transition-colors hover:bg-white"
              >
                Fonctionnalités
              </a>
              <CalendlyButton
                label="Réserver un appel plutôt"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate underline decoration-slate/30 underline-offset-4 hover:text-plum"
              />
            </div>
          </div>
        </section>

        {/* ── Bloc : Pour quels prestataires ? ── */}
        <section id="fonctionnalites" className="scroll-mt-24 bg-white py-14">
          <div className="mx-auto max-w-content px-page">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-plum sm:text-3xl">
                Pour quels prestataires ?
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate">
                Misstice s&apos;adresse à tous les professionnels de
                l&apos;événementiel qui travaillent pour des particuliers :
              </p>
              <ul className="mt-6 flex flex-wrap justify-center gap-2">
                {targetCategories.map((c) => (
                  <li
                    key={c}
                    className="rounded-full border border-black/5 bg-cream px-4 py-2 text-sm font-medium text-plum"
                  >
                    {c}
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-base leading-relaxed text-slate">
                Vous travaillez aussi pour des séminaires ou des soirées
                d&apos;entreprise ? Indiquez-le sur votre page : vous pouvez
                cibler plusieurs types d&apos;événements à la fois.
              </p>
            </div>
          </div>
        </section>

        {/* ── Bloc : Comment ça marche ? ── */}
        <section className="bg-cream py-14">
          <div className="mx-auto max-w-content px-page">
            <h2 className="text-center font-display text-2xl font-semibold tracking-tight text-plum sm:text-3xl">
              Comment ça marche ?
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {steps.map((s) => (
                <div
                  key={s.title}
                  className="rounded-2xl border border-black/5 bg-white p-6"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-soft text-violet">
                    <s.icon size={18} strokeWidth={1.75} />
                  </span>
                  <h3 className="mt-4 font-display text-base font-semibold text-plum">
                    {s.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate">
                    {s.text}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-8 text-center">
              <Link
                href={CTA_HREF}
                className="inline-flex items-center justify-center rounded-full bg-ink px-7 py-3.5 text-sm font-semibold text-cream shadow-lg shadow-ink/20 transition-transform hover:-translate-y-0.5"
              >
                Créer ma page en 10 minutes →
              </Link>
            </div>
          </div>
        </section>

        {/* ── Bloc : Pourquoi créer votre page sur Misstice ? ── */}
        <section className="bg-white py-14">
          <div className="mx-auto max-w-content px-page">
            <h2 className="text-center font-display text-2xl font-semibold tracking-tight text-plum sm:text-3xl">
              Pourquoi créer votre page sur Misstice ?
            </h2>
            <div className="mx-auto mt-8 max-w-2xl overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse overflow-hidden rounded-2xl text-sm">
                <caption className="sr-only">
                  Comparaison entre une présence uniquement sur les réseaux
                  sociaux et une page pro Misstice
                </caption>
                <thead>
                  <tr className="bg-cream text-plum">
                    <th scope="col" className="p-4 text-left font-semibold" />
                    <th scope="col" className="p-4 text-center font-semibold">
                      Réseaux sociaux seuls
                    </th>
                    <th scope="col" className="bg-violet-soft p-4 text-center font-semibold text-violet">
                      Misstice
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map((label, i) => (
                    <tr key={label} className={i % 2 === 0 ? "bg-white" : "bg-cream/50"}>
                      <th scope="row" className="p-4 text-left font-medium text-plum">
                        {label}
                      </th>
                      <td className="p-4 text-center text-slate">
                        <X size={18} className="mx-auto" aria-label="Non" />
                      </td>
                      <td className="bg-violet-soft/40 p-4 text-center text-violet">
                        <Check size={18} className="mx-auto" aria-label="Oui" />
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-cream/50">
                    <th scope="row" className="p-4 text-left font-medium text-plum">
                      Coût
                    </th>
                    <td className="p-4 text-center text-slate">Gratuit</td>
                    <td className="bg-violet-soft/40 p-4 text-center text-violet">
                      Gratuit (Pack Pro en option)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mx-auto mt-6 max-w-2xl text-center text-sm leading-relaxed text-slate">
              Pas d&apos;abonnement obligatoire. Misstice ne prend une
              commission que lorsqu&apos;un client réserve et paie via la
              plateforme.
            </p>
          </div>
        </section>

        {/* ── Bloc : Tarifs, Gratuit ou Pack Pro — les cartes portent
             directement la liste complète de ce qui est inclus. ── */}
        <section className="bg-cream py-14">
          <div className="mx-auto max-w-content px-page">
            <h2 className="text-center font-display text-2xl font-semibold tracking-tight text-plum sm:text-3xl">
              Tarifs : Gratuit ou Pack Pro
            </h2>
            <div className="mx-auto mt-8 grid max-w-3xl gap-5 sm:grid-cols-2">
              <div className="rounded-3xl border border-black/5 bg-white p-7">
                <p className="font-display text-lg font-semibold text-plum">Gratuit</p>
                <p className="mt-1 text-sm text-slate">Pour toujours</p>
                <p className="mt-4 font-display text-3xl font-semibold text-plum">0 €</p>
                <ul className="mt-5 space-y-2 text-sm text-slate">
                  <li>Page personnalisable</li>
                  <li>Agenda partagé</li>
                  <li>Devis en ligne</li>
                  <li>Carte de visite digitale</li>
                  <li>Signature professionnelle</li>
                </ul>
              </div>
              <div className="relative rounded-3xl border-2 border-violet bg-white p-7">
                <span className="absolute -top-3 left-7 rounded-full bg-violet px-3 py-1 text-xs font-semibold text-white">
                  Recommandé
                </span>
                <p className="font-display text-lg font-semibold text-plum">Pack Pro</p>
                <p className="mt-1 text-sm text-slate">9 €/mois ou 79 €/an</p>
                <p className="mt-4 font-display text-3xl font-semibold text-plum">
                  9 €<span className="text-base font-medium text-slate">/mois</span>
                </p>
                <ul className="mt-5 space-y-2 text-sm text-slate">
                  <li>Page personnalisable</li>
                  <li>Agenda partagé</li>
                  <li>Lien et QR code dédié à partager</li>
                  <li>Devis en ligne</li>
                  <li>Carte de visite digitale</li>
                  <li>Signature professionnelle</li>
                  <li>Statistiques</li>
                  <li>Mise en avant</li>
                </ul>
                {slotsRemaining > 0 ? (
                  <p className="mt-5 rounded-xl bg-gold-soft px-3 py-2 text-center text-xs font-semibold text-gold-dark">
                    ✦ Offert {pilotDurationMonths} mois aux membres pilotes —
                    plus que {slotsRemaining} place
                    {slotsRemaining > 1 ? "s" : ""}
                  </p>
                ) : (
                  <p className="mt-5 rounded-xl bg-violet-soft px-3 py-2 text-center text-xs font-semibold text-violet">
                    Programme pilote complet
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ── Bloc : Paiement, commission et acompte ── */}
        <section className="bg-white py-14">
          <div className="mx-auto max-w-content px-page">
            <h2 className="text-center font-display text-2xl font-semibold tracking-tight text-plum sm:text-3xl">
              Paiement, commission et acompte
            </h2>
            <p className="mx-auto mt-6 max-w-2xl text-center text-sm leading-relaxed text-slate">
              Misstice prélève une commission de 15 % uniquement sur les
              réservations payées via la plateforme. Le paiement du client est
              conservé sur un compte séquestre, puis versé automatiquement
              72h après l&apos;événement. Vous pouvez aussi demander un
              acompte à la réservation (jusqu&apos;à 50 % de votre part) —
              plus de détails dans la FAQ ci-dessous. Les conditions
              complètes sont dans nos{" "}
              <Link
                href="/cgu#annulation"
                className="font-semibold text-violet hover:text-violet-dark"
              >
                CGU (paiement, séquestre et litiges)
              </Link>
              .
            </p>
          </div>
        </section>

        {/* ── Bloc : FAQ + CTA final, côte à côte sur ordinateur pour
             éviter un scroll en plus (ils s'empilent sur mobile). ── */}
        <section className="mx-auto max-w-content px-page py-14">
          <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
            <div>
              <h2 className="text-center font-display text-2xl font-semibold tracking-tight text-plum sm:text-3xl lg:text-left">
                Questions fréquentes des prestataires
              </h2>
              <div className="mt-8 space-y-3">
                {faqs.map((f) => (
                  <details
                    key={f.q}
                    className="group rounded-2xl border border-black/5 bg-white p-5 shadow-sm [&_svg]:open:rotate-180"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-plum marker:hidden">
                      {f.q}
                      <ChevronDown
                        size={20}
                        className="shrink-0 text-violet transition-transform"
                      />
                    </summary>
                    <p className="mt-3 leading-relaxed text-slate">{f.a}</p>
                  </details>
                ))}
              </div>
              <p className="mt-6 text-center text-sm text-slate lg:text-left">
                D&apos;autres questions ? Consultez notre{" "}
                <Link
                  href="/faq"
                  className="font-semibold text-violet hover:text-violet-dark"
                >
                  foire aux questions complète
                </Link>
                .
              </p>
            </div>

            <div className="rounded-[32px] bg-gradient-premium p-8 text-center sm:p-12">
              <h2 className="font-display text-2xl font-semibold text-cream sm:text-3xl">
                Prêt à développer votre activité ?
              </h2>
              <div className="mt-6">
                <Link
                  href={CTA_HREF}
                  className="inline-flex items-center justify-center rounded-full bg-cream px-8 py-4 text-base font-semibold text-violet shadow-lg transition-all hover:brightness-95"
                >
                  Créer mon profil prestataire
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
