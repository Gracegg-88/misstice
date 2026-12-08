"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowLeft,
  BadgeCheck,
  Star,
  MapPin,
  Heart,
  MessageSquare,
  Lock,
  X,
  Check,
  Send,
  Euro,
  CalendarCheck,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { isVideoUrl } from "@/lib/media";
import type { Vendor } from "./vendors";
import type { Pkg, Review } from "./profileData";
import { GALLERY_GRADS } from "./profileData";
import { quoteFields, demandeItems, wantedPlaceholder } from "@/lib/quote-fields";
import { useFavorites } from "@/lib/useFavorites";
import { vibesVisible } from "@/lib/vibes";
import { formatPriceFrom } from "@/lib/price";
import { useContactInfoAlert } from "@/lib/contact-alert";
import { removalHref } from "@/lib/vendor-removal";
import GooglePlaceCard, { googlePlacesEnabled } from "@/components/google/GooglePlaceCard";
import { getTheme } from "@/lib/themes";
import TrustZone from "./TrustZone";
import ShareVendorLink from "./ShareVendorLink";
import { setAttributionCookie, attributionSourceFor } from "@/lib/attribution";
import AvailabilityCalendar from "./AvailabilityCalendar";
import PackageComposer from "./PackageComposer";
import CoverBanner from "./CoverBanner";
import type { CoverShape, CoverGradient } from "@/lib/cover-options";
import { isButtonEnabled } from "@/lib/button-config";

function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={size}
          className={
            i <= Math.round(value)
              ? "fill-garnet text-garnet"
              : "text-black/15"
          }
        />
      ))}
    </span>
  );
}


export type QuotePrefill = {
  type: string | null;
  date: string | null;
  guests: number | null;
  // Pré-remplissage additionnel depuis "Composer mon devis" (facultatif).
  wanted?: string;
  estimateNote?: string;
};

export default function VendorProfile({
  vendor,
  packages,
  reviews,
  breakdown,
  photos = [],
  prefill = null,
  autoDevis = false,
  currentEventId = null,
  nextAvailability = null,
}: {
  vendor: Vendor;
  packages: Pkg[];
  reviews: Review[];
  breakdown: { stars: number; pct: number }[];
  photos?: string[];
  prefill?: QuotePrefill | null;
  autoDevis?: boolean;
  currentEventId?: string | null;
  nextAvailability?: string | null;
}) {
  const [loggedIn, setLoggedIn] = useState(false);
  const { has: favHas, toggle: favToggle } = useFavorites();
  const saved = favHas(vendor.id);
  // Thème choisi par le prestataire (lib/themes.ts) : couleurs de page, pas
  // la zone de confiance (toujours identique, voir TrustZone.tsx).
  const theme = getTheme(vendor.themeId);
  const themeVars = {
    "--v-ground": theme.colors.ground,
    "--v-text": theme.colors.text,
    "--v-heading": theme.colors.heading,
    "--v-muted": theme.colors.muted,
    "--v-surface": theme.colors.surface,
    "--v-surface-text": theme.colors.surfaceText,
    "--v-button-bg": theme.colors.buttonBg,
    "--v-button-text": theme.colors.buttonText,
    "--v-accent": theme.colors.accent,
  } as CSSProperties;
  // Fiche VITRINE de démonstration (sans compte, ancien contenu d'exemple
  // fictif) → contenu d'exemple autorisé. Vrai compte non rempli, OU fiche
  // vitrine importée depuis SIRENE (claimStatus="non_reclamee", vraie
  // entreprise réelle) → on n'invente rien, on affiche des états vides.
  const isDemo = !vendor.userId && vendor.claimStatus !== "non_reclamee";
  // Avis Google affichés à côté des avis Misstice (fiche Google validée + clé configurée).
  const showGoogleReviews = Boolean(vendor.googlePlaceId) && googlePlacesEnabled;
  // Disponibilité formatée, en se prémunissant d'une date invalide.
  const availabilityLabel = (() => {
    if (!nextAvailability) return null;
    const d = new Date(nextAvailability + "T00:00:00");
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  })();
  const [quoteOpen, setQuoteOpen] = useState(autoDevis);
  const [msgOpen, setMsgOpen] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const searchParams = useSearchParams();
  const src = searchParams.get("src");

  // Attribution (lien de bio, WhatsApp, QR, carte, signature…) : posée dès
  // l'arrivée sur la fiche, relue à la demande de devis (lib/attribution.ts).
  useEffect(() => {
    if (src) setAttributionCookie(vendor.id, src);
  }, [vendor.id, src]);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  // Pré-remplissage additionnel posé par "Voir mes disponibilités" ou
  // "Composer mon devis", fusionné avec le `prefill` reçu du serveur.
  const [extraPrefill, setExtraPrefill] = useState<Partial<QuotePrefill>>({});
  const mergedPrefill: QuotePrefill = {
    type: prefill?.type ?? null,
    date: prefill?.date ?? null,
    guests: prefill?.guests ?? null,
    ...extraPrefill,
  };

  // Vraie session (pour conditionner l'accès à la demande de devis).
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      setLoggedIn(!!user);
    });
  }, []);

  // Comptabilise une vue de fiche (une fois par session), pour les stats pro.
  // Uniquement pour les fiches liées à un compte (les démos ne comptent pas).
  useEffect(() => {
    if (typeof window === "undefined" || !vendor.userId) return;
    const key = `pv-${vendor.id}`;
    if (sessionStorage.getItem(key)) return;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      // Le prestataire ne compte pas ses propres visites sur sa fiche.
      if (user?.id === vendor.userId) return;
      sessionStorage.setItem(key, "1");
      supabase
        .from("profile_views")
        .insert({ vendor_id: vendor.id, source: src ?? null })
        .then(({ error }) => {
          if (error) {
            // Échec → nouvelle tentative possible au prochain chargement.
            sessionStorage.removeItem(key);
            console.error("profile_views insert:", error.message);
          }
        });
    });
  }, [vendor.id, vendor.userId, src]);

  // Compteur réel de vues pour les fiches vitrines importées (non réclamées),
  // séparé de profile_views (réservé aux vrais comptes) — une fois par
  // session, même mécanique de déduplication.
  useEffect(() => {
    if (typeof window === "undefined" || vendor.claimStatus !== "non_reclamee") return;
    const key = `vv-${vendor.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    const supabase = createClient();
    supabase.rpc("increment_vendor_view", { p_vendor_id: vendor.id }).then(({ error }) => {
      if (error) {
        sessionStorage.removeItem(key);
        console.error("increment_vendor_view:", error.message);
      }
    });
  }, [vendor.id, vendor.claimStatus]);

  // Couverture : une photo d'illustration choisie (coverImg, voir
  // CoverPicker.tsx) prime sur la propre photo du prestataire, sinon fond
  // plein à la couleur du thème. Forme/dégradé (Complément 3) déjà réduits à
  // "droite"/"aucun" par getVendor() si le prestataire n'a pas les droits
  // Pack Pro.
  const coverUrl = vendor.coverImg || vendor.img || null;

  return (
    <div className="bg-[var(--v-ground)]" style={themeVars}>
      {/* Couverture — photo si elle existe, sinon fond plein du thème. Forme
          et dégradé (Pack Pro) superposés par CoverBanner. */}
      <CoverBanner
        imageUrl={coverUrl}
        isIllustration={Boolean(vendor.coverIsIllustration)}
        shape={(vendor.coverShape as CoverShape) || "droite"}
        gradient={(vendor.coverGradient as CoverGradient) || "aucun"}
        groundColor={theme.colors.ground}
      >
        <div className="relative mx-auto flex max-w-content items-center justify-between gap-3 px-page py-5">
          <a
            href="/prestataires"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-1.5 text-sm font-medium text-plum shadow-sm hover:bg-white"
          >
            <ArrowLeft size={16} />
            Retour
          </a>
          <ShareVendorLink vendorId={vendor.id} vendorName={vendor.name} />
        </div>
      </CoverBanner>

      <div className="relative mx-auto max-w-content px-page pb-8 pt-4">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
          <div className="min-w-0 max-w-2xl flex-1">
            <div className="-mt-12 sm:-mt-14">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                {vendor.img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={vendor.img}
                    alt={`${vendor.name}, ${vendor.category.toLowerCase()}${vendor.city ? ` à ${vendor.city}` : ""}`}
                    className="h-20 w-20 shrink-0 rounded-3xl object-cover shadow-md sm:h-24 sm:w-24"
                  />
                ) : (
                  <div
                    className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-[var(--v-surface)] font-display text-2xl font-semibold text-[var(--v-heading)] shadow-md sm:h-24 sm:w-24 sm:text-3xl"
                  >
                    {vendor.name.charAt(0)}
                  </div>
                )}
                <div className="min-w-0">
                  <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--v-heading)] sm:text-4xl">
                    {vendor.name}
                  </h1>
                  <p className="mt-0.5 text-[var(--v-muted)]">
                    {vendor.category} événementiel
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-[var(--v-muted)]">
                    {vendor.reviews > 0 ? (
                      <>
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--v-text)]">
                          <Star size={15} className="fill-garnet text-garnet" />
                          {vendor.rating.toFixed(1).replace(".", ",")}
                        </span>
                        <span>({vendor.reviews} avis)</span>
                      </>
                    ) : (
                      <span className="font-medium text-[var(--v-text)]">Nouveau prestataire</span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={14} />
                      {vendor.city}
                    </span>
                    {/* Ancienneté (Sirene) : fiche réclamée + accord du prestataire. */}
                    {vendor.foundedYear && (
                      <span className="text-[var(--v-text)]">Entreprise créée en {vendor.foundedYear}</span>
                    )}
                    {/* Badges statut : fond opaque clair, pour rester lisibles
                        quel que soit le thème de la page. */}
                    {vendor.verified && vendor.userId && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-soft px-2.5 py-1 font-medium text-violet">
                        <BadgeCheck size={15} />
                        Vérifié par Misstice
                      </span>
                    )}
                    {/* Badge positif uniquement : rien n'est affiché au client
                        tant que les paiements ne sont pas actifs. */}
                    {vendor.payoutsEnabled && vendor.userId && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-soft px-2.5 py-1 font-medium text-emerald">
                        <ShieldCheck size={15} />
                        Paiement sécurisé activé
                      </span>
                    )}
                    {vendor.isNew && vendor.userId && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-garnet-soft px-2.5 py-1 font-medium text-garnet">
                        <Sparkles size={15} />
                        Nouveau
                      </span>
                    )}
                    {vendor.claimStatus === "non_reclamee" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-garnet-soft px-2.5 py-1 font-medium text-garnet">
                        <Lock size={13} />
                        Fiche non réclamée
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

              <div className="mt-5 max-w-md">
                <TrustZone vendor={vendor} />
              </div>

              {/* Actions principales */}
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setQuoteOpen(true)}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--v-button-bg)] px-6 py-3.5 text-base font-semibold text-[var(--v-button-text)] shadow-sm transition-opacity hover:opacity-90"
                >
                  <MessageSquare size={18} />
                  Demander un devis
                </button>
                <button
                  type="button"
                  onClick={() => setMsgOpen(true)}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--v-text)]/15 bg-[var(--v-surface)] px-6 py-3.5 text-base font-semibold text-[var(--v-text)] transition-colors hover:border-[var(--v-text)]/30"
                >
                  <Send size={18} />
                  Envoyer un message
                </button>
              </div>
              {vendor.userId &&
                (isButtonEnabled(vendor.buttonConfig, "disponibilites") ||
                  (isButtonEnabled(vendor.buttonConfig, "composer") &&
                    packages.length > 0)) && (
                  <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                    {isButtonEnabled(vendor.buttonConfig, "disponibilites") && (
                      <button
                        type="button"
                        onClick={() => setCalendarOpen(true)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--v-text)]/15 px-5 py-2.5 text-sm font-semibold text-[var(--v-text)] transition-colors hover:border-[var(--v-text)]/30"
                      >
                        <CalendarCheck size={16} />
                        Voir mes disponibilités
                      </button>
                    )}
                    {isButtonEnabled(vendor.buttonConfig, "composer") &&
                      packages.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setComposerOpen(true)}
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--v-text)]/15 px-5 py-2.5 text-sm font-semibold text-[var(--v-text)] transition-colors hover:border-[var(--v-text)]/30"
                        >
                          <Euro size={16} />
                          Composer mon devis
                        </button>
                      )}
                  </div>
                )}
              {vendor.claimStatus === "non_reclamee" && (
                <p className="mt-3 text-sm text-[var(--v-muted)]">
                  Cette entreprise est la vôtre ?{" "}
                  <a href={`/creer?type=pro&reclamer=${vendor.id}`} className="font-semibold text-[var(--v-heading)] underline decoration-[var(--v-heading)]/40 underline-offset-2 hover:opacity-80">
                    Réclamez-la
                  </a>
                </p>
              )}
            </div>

            <button
              aria-label={saved ? "Retirer des favoris" : "Sauvegarder"}
              onClick={() => favToggle(vendor.id)}
              className={`flex h-11 w-11 shrink-0 self-start items-center justify-center rounded-2xl border backdrop-blur-sm transition-colors lg:self-auto ${
                saved
                  ? "border-violet bg-violet text-white"
                  : "border-black/10 bg-white/80 text-plum hover:border-violet/40"
              }`}
            >
              <Heart size={18} className={saved ? "fill-white" : ""} />
            </button>
          </div>
        </div>

      <div className="mx-auto max-w-content px-page pt-8">
        {/* Stat cards */}
        <div
          className={`mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 ${
            availabilityLabel ? "lg:grid-cols-3" : ""
          }`}
        >
          {[
            { icon: Euro, label: "À partir de", value: formatPriceFrom(vendor.priceFrom), tint: "bg-garnet-soft text-garnet" },
            { icon: Star, label: "Note", value: vendor.rating > 0 ? `${vendor.rating.toFixed(1).replace(".", ",")} / 5` : "—", tint: "bg-garnet-soft text-garnet" },
            ...(availabilityLabel
              ? [
                  {
                    icon: CalendarCheck,
                    label: "Prochaine disponibilité",
                    value: availabilityLabel,
                    tint: "bg-emerald-soft text-emerald",
                  },
                ]
              : []),
          ].map((s) => (
            <div
              key={s.label}
              className="flex items-center gap-3 rounded-2xl border border-black/5 bg-[var(--v-surface)] p-4 shadow-sm"
            >
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${s.tint}`}>
                <s.icon size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-[var(--v-muted)]">{s.label}</p>
                <p className="truncate font-display text-base font-semibold text-[var(--v-surface-text)]">
                  {s.value}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-3">
          {/* Colonne principale */}
          <div className="space-y-10 lg:col-span-2">
            {/* À propos */}
            <section>
              <h2 className="font-display text-2xl font-semibold text-[var(--v-heading)]">
                À propos
              </h2>
              {vendor.about ? (
                <p className="mt-3 whitespace-pre-wrap leading-relaxed text-[var(--v-muted)]">
                  {vendor.about}
                </p>
              ) : isDemo ? (
                <p className="mt-3 leading-relaxed text-[var(--v-muted)]">
                  {vendor.tagline} Basé à {vendor.city}, {vendor.name} accompagne
                  familles et particuliers pour des événements à la hauteur de
                  vos attentes.
                </p>
              ) : (
                <p className="mt-3 leading-relaxed text-[var(--v-muted)]/70 italic">
                  Ce prestataire n&apos;a pas encore rédigé sa présentation.
                </p>
              )}
              {/* Tags d'exemple : uniquement sur les fiches vitrines. */}
              {isDemo && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {["Mariage", "Anniversaire", "Baptême", "Gala"].map((t) => (
                    <span
                      key={t}
                      className="rounded-lg bg-violet-soft px-2.5 py-1 text-xs font-medium text-violet"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Ambiance & Vibe */}
            {(() => {
              if (!vibesVisible(vendor.rating, vendor.reviews)) return null;
              const groups: { label: string; tags: string[] }[] = [
                { label: "Mood", tags: vendor.moods },
                { label: "Énergie", tags: vendor.energies },
                { label: "Lumière", tags: vendor.lights },
                { label: "Palette", tags: vendor.palettes },
                { label: "Atmosphère", tags: vendor.atmospheres },
                { label: "Style musical", tags: vendor.music },
              ].filter((g) => g.tags.length > 0);
              if (groups.length === 0) return null;
              return (
                <section>
                  <h2 className="font-display text-2xl font-semibold text-[var(--v-heading)]">
                    Ambiance &amp; Vibe
                  </h2>
                  <div className="mt-4 space-y-4">
                    {groups.map((g) => (
                      <div key={g.label}>
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--v-muted)]">
                          {g.label}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {g.tags.map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-violet-soft px-3 py-1 text-sm font-medium text-violet"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })()}

            {/* Forfaits */}
            <section>
              <h2 className="font-display text-2xl font-semibold text-[var(--v-heading)]">
                Services &amp; tarifs
              </h2>
              {packages.length === 0 ? (
                <p className="mt-3 rounded-2xl border border-dashed border-black/10 bg-[var(--v-surface)]/60 p-5 text-sm italic text-[var(--v-muted)]">
                  Aucun forfait renseigné pour le moment.
                </p>
              ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-3">
                {packages.map((p) => (
                  <div
                    key={p.name}
                    className={`relative rounded-2xl border bg-[var(--v-surface)] p-5 ${
                      p.popular ? "border-[var(--v-accent)]" : "border-black/5"
                    }`}
                  >
                    {p.popular && (
                      <span className="absolute -top-2.5 left-5 rounded-full bg-[var(--v-button-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--v-button-text)]">
                        Le plus demandé
                      </span>
                    )}
                    <p className="font-display text-lg font-semibold text-[var(--v-surface-text)]">
                      {p.name}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--v-heading)]">
                      {p.price}
                    </p>
                    <ul className="mt-3 space-y-2">
                      {p.features.map((f) => (
                        <li
                          key={f}
                          className="flex items-start gap-2 text-sm text-[var(--v-muted)]"
                        >
                          <Check
                            size={15}
                            className="mt-0.5 shrink-0 text-emerald"
                          />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              )}
            </section>

            {/* Le Book — réservé aux membres connectés */}
            <section>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold text-[var(--v-heading)]">
                  Le book de {vendor.name}
                </h2>
                {(photos.length > 0 || isDemo) && (
                  <span className="text-sm text-[var(--v-muted)]">
                    {photos.length || GALLERY_GRADS.length} réalisations
                  </span>
                )}
              </div>

              {photos.length === 0 && !isDemo ? (
                <p className="mt-4 rounded-2xl border border-dashed border-black/10 bg-[var(--v-surface)]/60 p-5 text-sm italic text-[var(--v-muted)]">
                  Aucune réalisation ajoutée pour le moment.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {photos.length > 0
                    ? photos.map((url, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setLightbox(i)}
                          className="overflow-hidden rounded-2xl transition-transform hover:scale-[1.02]"
                          aria-label={`Agrandir la réalisation ${i + 1}`}
                        >
                          {isVideoUrl(url) ? (
                            <video
                              src={url}
                              muted
                              playsInline
                              preload="metadata"
                              className="aspect-[4/3] w-full bg-plum/5 object-cover"
                            />
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={url}
                              alt={`Réalisation ${i + 1} de ${vendor.name} (${vendor.category.toLowerCase()})`}
                              className="aspect-[4/3] w-full object-cover"
                            />
                          )}
                        </button>
                      ))
                    : GALLERY_GRADS.map((g, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setLightbox(i)}
                          className={`aspect-[4/3] rounded-2xl bg-gradient-to-br ${g} transition-transform hover:scale-[1.02]`}
                          aria-label={`Agrandir la réalisation ${i + 1}`}
                        />
                      ))}
                </div>
              )}
            </section>

            {/* Avis : Misstice à gauche, Google à droite (même rangée sur
                écran large, empilés sur mobile dans le même ordre). */}
            <div className={showGoogleReviews ? "grid gap-8 md:grid-cols-2 md:items-start" : ""}>
              {/* Avis Misstice */}
              <section>
                <h2 className="font-display text-2xl font-semibold text-[var(--v-heading)]">
                  Avis Misstice{vendor.reviews > 0 ? ` (${vendor.reviews})` : ""}
                </h2>

                {vendor.reviews > 0 ? (
                  <>
                    {/* Résumé + répartition */}
                    <div className={`mt-4 flex flex-col gap-6 rounded-2xl border border-black/5 bg-[var(--v-surface)] p-5 ${showGoogleReviews ? "" : "sm:flex-row sm:items-center sm:p-6"}`}>
                      <div className={`text-center ${showGoogleReviews ? "" : "sm:w-40 sm:shrink-0"}`}>
                        <p className="font-display text-5xl font-semibold text-[var(--v-surface-text)]">
                          {vendor.rating.toFixed(1)}
                        </p>
                        <Stars value={vendor.rating} />
                        <p className="mt-1 text-sm text-[var(--v-muted)]">
                          {vendor.reviews} avis
                        </p>
                      </div>
                      <div className="flex-1 space-y-1.5">
                        {breakdown.map((b) => (
                          <div key={b.stars} className="flex items-center gap-2">
                            <span className="w-3 text-sm text-[var(--v-muted)]">
                              {b.stars}
                            </span>
                            <Star size={13} className="fill-garnet text-garnet" />
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/10">
                              <div
                                className="h-full rounded-full bg-garnet"
                                style={{ width: `${b.pct}%` }}
                              />
                            </div>
                            <span className="w-9 text-right text-xs text-[var(--v-muted)]">
                              {b.pct}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Liste des avis */}
                    <div className={`mt-5 grid gap-4 ${showGoogleReviews ? "" : "sm:grid-cols-2"}`}>
                      {reviews.map((r) => (
                        <div
                          key={r.id}
                          className="rounded-2xl border border-black/5 bg-[var(--v-surface)] p-4"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-soft text-sm font-semibold text-violet">
                                {r.initial}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[var(--v-surface-text)]">
                                  {r.author}
                                </p>
                                <p className="text-xs text-[var(--v-muted)]">
                                  {r.event} · {r.date}
                                </p>
                              </div>
                            </div>
                            <Stars value={r.rating} size={13} />
                          </div>
                          <p className="mt-2 text-sm leading-relaxed text-[var(--v-muted)]">
                            {r.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="mt-4 rounded-2xl border border-dashed border-black/10 bg-[var(--v-surface)] p-6 text-center text-sm text-[var(--v-muted)]">
                    Aucun avis pour l&apos;instant. Soyez le premier à partager
                    votre expérience&nbsp;!
                  </p>
                )}

                {/* Laisser un avis (particuliers uniquement) */}
                <ReviewForm vendorId={vendor.id} />
              </section>

              {/* Avis Google — bloc séparé des avis Misstice : affichés en
                  direct par le composant officiel Google (rien n'est stocké ni
                  compté dans vendors.rating / vendors.reviews). Pas de lien
                  vers Google Maps de notre part, pour garder le client ici. */}
              {showGoogleReviews && vendor.googlePlaceId && (
                <section aria-labelledby="avis-google">
                  <h2 id="avis-google" className="font-display text-2xl font-semibold text-[var(--v-heading)]">
                    Avis Google
                  </h2>
                  <p className="mt-1 text-sm text-[var(--v-muted)]">
                    Note et avis publiés sur Google, affichés par Google. Ils ne
                    sont pas comptés dans les avis Misstice.
                  </p>
                  <GooglePlaceCard
                    placeId={vendor.googlePlaceId}
                    variant="reviews"
                    className="mt-4"
                  />
                </section>
              )}
            </div>
          </div>

          {/* Aside sticky */}
          <aside className="lg:col-span-1">
            <div className="space-y-4 lg:sticky lg:top-24">
              <div className="rounded-3xl border border-black/5 bg-[var(--v-surface)] p-6">
                <button
                  type="button"
                  onClick={() => setQuoteOpen(true)}
                  className="w-full rounded-2xl bg-[var(--v-button-bg)] px-6 py-3.5 text-base font-semibold text-[var(--v-button-text)] transition-opacity hover:opacity-90"
                >
                  Demander un devis
                </button>
                <button
                  type="button"
                  onClick={() => setMsgOpen(true)}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--v-surface-text)]/15 px-6 py-3 text-sm font-semibold text-[var(--v-surface-text)] hover:border-[var(--v-surface-text)]/30"
                >
                  <Send size={16} />
                  Envoyer un message
                </button>
                <p className="mt-4 text-center text-xs text-[var(--v-muted)]">
                  Devis gratuit et sans engagement.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Fiche vitrine non réclamée : réclamation ou demande de retrait */}
      {vendor.claimStatus === "non_reclamee" && (
        <div className="mx-auto max-w-content px-page pt-10">
          <div className="flex flex-col gap-2 border-t border-black/5 pt-6 text-xs text-[var(--v-muted)] sm:flex-row sm:items-center sm:justify-between">
            <p>
              Vous êtes ce professionnel ?{" "}
              <a href={`/creer?type=pro&reclamer=${vendor.id}`} className="font-semibold text-[var(--v-heading)] underline decoration-[var(--v-heading)]/40 underline-offset-2 hover:opacity-80">
                Réclamez votre fiche
              </a>
            </p>
            <p>
              <a href={removalHref(vendor.name)} className="underline hover:opacity-80">
                Demander le retrait ou la rectification de cette fiche
              </a>
            </p>
          </div>
        </div>
      )}

      {/* Petit encart "devenir prestataire", sur les fiches déjà membres
          (le cas non réclamé a déjà son propre appel à l'action ci-dessus). */}
      {vendor.claimStatus !== "non_reclamee" && (
        <div className="mx-auto max-w-content px-page pt-10">
          <p className="border-t border-black/5 pt-6 text-center text-xs text-[var(--v-muted)]">
            Vous êtes prestataire ?{" "}
            <a
              href="/devenir-prestataire"
              className="font-semibold text-[var(--v-heading)] underline decoration-[var(--v-heading)]/40 underline-offset-2 hover:opacity-80"
            >
              Créez votre page gratuite
            </a>
          </p>
        </div>
      )}

      <div className="h-16" />

      {/* ── Lightbox book ── */}
      {lightbox !== null && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-plum/80 p-6"
          onClick={() => setLightbox(null)}
        >
          <button
            aria-label="Fermer"
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <X size={20} />
          </button>
          {photos.length > 0 && photos[lightbox] ? (
            isVideoUrl(photos[lightbox]) ? (
              <video
                src={photos[lightbox]}
                controls
                autoPlay
                playsInline
                className="max-h-[85vh] w-full max-w-3xl rounded-3xl object-contain"
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photos[lightbox]}
                alt={`Réalisation ${lightbox + 1} de ${vendor.name} (${vendor.category.toLowerCase()})`}
                className="max-h-[85vh] w-full max-w-3xl rounded-3xl object-contain"
              />
            )
          ) : (
            <div
              className={`aspect-[4/3] w-full max-w-3xl rounded-3xl bg-gradient-to-br ${
                GALLERY_GRADS[lightbox % GALLERY_GRADS.length]
              }`}
            />
          )}
        </div>
      )}

      {/* ── Modale devis ── */}
      {quoteOpen && (
        <Modal onClose={() => setQuoteOpen(false)} title={`Demander un devis · ${vendor.name}`}>
          <QuoteForm
            vendor={vendor}
            prefill={mergedPrefill}
            currentEventId={currentEventId}
            onDone={() => {
              setQuoteOpen(false);
              setExtraPrefill({});
            }}
          />
        </Modal>
      )}

      {/* ── Modale message simple (sans demande de devis) ── */}
      {msgOpen && (
        <Modal onClose={() => setMsgOpen(false)} title={`Envoyer un message · ${vendor.name}`}>
          <MessageForm vendor={vendor} onDone={() => setMsgOpen(false)} />
        </Modal>
      )}

      {/* ── Modale "Voir mes disponibilités" ── */}
      {calendarOpen && vendor.userId && (
        <Modal onClose={() => setCalendarOpen(false)} title={`Disponibilités · ${vendor.name}`}>
          <AvailabilityCalendar
            vendorUserId={vendor.userId}
            onPickDate={(date) => {
              setExtraPrefill((p) => ({ ...p, date }));
              setCalendarOpen(false);
              setQuoteOpen(true);
            }}
          />
        </Modal>
      )}

      {/* ── Modale "Composer mon devis" ── */}
      {composerOpen && (
        <Modal onClose={() => setComposerOpen(false)} title={`Composer mon devis · ${vendor.name}`}>
          <PackageComposer
            packages={packages}
            onCompose={({ wanted, estimateNote }) => {
              setExtraPrefill((p) => ({ ...p, wanted, estimateNote }));
              setComposerOpen(false);
              setQuoteOpen(true);
            }}
          />
        </Modal>
      )}

    </div>
  );
}

/* ── Sous-composants ── */

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[75] flex items-end justify-center bg-plum/50 p-0 sm:items-center sm:p-6">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl sm:p-8">
        <div className="mb-5 flex items-start justify-between gap-3">
          <h3 className="font-display text-xl font-semibold text-plum">
            {title}
          </h3>
          <button
            aria-label="Fermer"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cream text-plum"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ReviewForm({ vendorId }: { vendorId: string }) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [canReview, setCanReview] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userName, setUserName] = useState("");
  const [rating, setRating] = useState(0);
  const [event, setEvent] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setChecking(false);
        return;
      }
      const { data: prof } = await supabase
        .from("profiles")
        .select("role, full_name")
        .eq("id", user.id)
        .single();
      const p = prof as { role: string; full_name: string | null } | null;
      if (p?.role === "particulier") {
        setCanReview(true);
        setUserId(user.id);
        setUserName(p.full_name?.trim() ?? "");
      }
      setChecking(false);
    })();
  }, []);

  const inputCls =
    "w-full rounded-xl border border-black/10 bg-cream px-4 py-2.5 text-sm text-plum outline-none focus:border-violet";

  if (checking || !canReview) return null;

  if (done) {
    return (
      <p className="mt-6 rounded-2xl bg-emerald-soft p-4 text-center text-sm font-medium text-emerald">
        Merci ! Votre avis a bien été publié.
      </p>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating || !body.trim() || sending) return;
    setSending(true);
    setError("");
    const supabase = createClient();
    const { error: insErr } = await supabase.from("reviews").insert({
      vendor_id: vendorId,
      author_id: userId,
      author_name: userName || "Client",
      rating,
      event_type: event.trim() || null,
      body: body.trim(),
    });
    setSending(false);
    if (insErr) {
      setError(
        insErr.code === "23505"
          ? "Vous avez déjà laissé un avis pour ce prestataire."
          : insErr.message
      );
      return;
    }
    setDone(true);
    router.refresh();
  };

  return (
    <div className="mt-6 rounded-2xl border border-black/5 bg-white p-5">
      <h3 className="font-display text-lg font-semibold text-plum">
        Laisser un avis
      </h3>
      <form onSubmit={submit} className="mt-3 space-y-3">
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setRating(s)}
              aria-label={`${s} étoile${s > 1 ? "s" : ""}`}
            >
              <Star
                size={26}
                className={
                  s <= rating ? "fill-garnet text-garnet" : "text-black/15"
                }
              />
            </button>
          ))}
        </div>
        <input
          value={event}
          onChange={(e) => setEvent(e.target.value)}
          placeholder="Type d'événement (ex. Mariage)"
          className={inputCls}
        />
        <textarea
          required
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Partagez votre expérience…"
          className={inputCls}
        />
        {error && <p className="text-sm text-garnet">{error}</p>}
        <button
          type="submit"
          disabled={sending || !rating || !body.trim()}
          className="rounded-xl bg-violet px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-dark disabled:opacity-50"
        >
          {sending ? "Envoi…" : "Publier mon avis"}
        </button>
      </form>
    </div>
  );
}

// Normalise le type d'événement de la base vers l'une des options du select.
function matchEventType(type: string | null): string {
  if (!type) return "";
  const t = type.toLowerCase();
  if (t.includes("mariage")) return "Mariage";
  if (t.includes("anniversaire")) return "Anniversaire";
  if (t.includes("baptême") || t.includes("bapteme")) return "Baptême";
  if (t.includes("gala") || t.includes("soirée") || t.includes("soiree"))
    return "Gala / soirée";
  return "Autre";
}

// Écran affiché quand on tente de contacter une fiche sans compte
// prestataire lié — vitrine de démo (ancien contenu d'exemple) ou fiche
// importée depuis SIRENE, pas encore réclamée. Pour ces dernières, on
// comptabilise la tentative (compteur réel, jamais estimé — voir
// increment_vendor_contact_attempt, supabase/vendor-import.sql) et on
// oriente vers la réclamation plutôt que de juste fermer la modale.
function UnclaimedContactNotice({ vendor, onDone }: { vendor: Vendor; onDone: () => void }) {
  useEffect(() => {
    if (vendor.claimStatus !== "non_reclamee") return;
    const supabase = createClient();
    supabase.rpc("increment_vendor_contact_attempt", { p_vendor_id: vendor.id }).then(({ error }) => {
      if (error) console.error("increment_vendor_contact_attempt:", error.message);
    });
    // Une fois par ouverture de la modale, pas par re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unclaimed = vendor.claimStatus === "non_reclamee";

  return (
    <div className="py-4 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-soft text-violet">
        <Lock size={22} />
      </span>
      <p className="mt-3 font-semibold text-plum">Prestataire non inscrit</p>
      <p className="mt-1 text-sm text-slate">
        {unclaimed
          ? "Cette entreprise n'a pas encore rejoint Misstice. Le contact direct sera disponible dès qu'elle aura réclamé sa fiche."
          : "Cette fiche est une vitrine. Le contact direct sera disponible dès que ce prestataire aura rejoint Misstice."}
      </p>
      {unclaimed && (
        <a
          href={`/creer?type=pro&reclamer=${vendor.id}`}
          className="mt-5 block w-full rounded-xl bg-violet px-5 py-3 text-sm font-semibold text-white hover:bg-violet-dark"
        >
          Cette entreprise est la vôtre ? Réclamez-la
        </a>
      )}
      <button
        type="button"
        onClick={onDone}
        className={
          unclaimed
            ? "mt-2 w-full rounded-xl px-5 py-3 text-sm font-semibold text-slate hover:text-plum"
            : "mt-5 w-full rounded-xl bg-violet px-5 py-3 text-sm font-semibold text-white hover:bg-violet-dark"
        }
      >
        Fermer
      </button>
    </div>
  );
}

function QuoteForm({
  vendor,
  onDone,
  prefill = null,
  currentEventId = null,
}: {
  vendor: Vendor;
  onDone: () => void;
  prefill?: QuotePrefill | null;
  currentEventId?: string | null;
}) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [eventType, setEventType] = useState(matchEventType(prefill?.type ?? null));
  const [date, setDate] = useState(prefill?.date ?? "");
  const [location, setLocation] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>(
    prefill?.guests ? { invites: String(prefill.guests) } : {}
  );
  const [wanted, setWanted] = useState(prefill?.wanted ?? "");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState("");
  useContactInfoAlert(message);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const fields = quoteFields(vendor.category);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUserId(user?.id ?? null);
      setEmail(user?.email ?? "");
      setChecking(false);
    });
  }, []);

  const inputCls =
    "w-full rounded-xl border border-black/10 bg-cream px-4 py-2.5 text-sm text-plum outline-none focus:border-violet";

  // Fiche démo : pas de compte prestataire → contact indisponible.
  if (!vendor.userId) {
    return (
      <UnclaimedContactNotice vendor={vendor} onDone={onDone} />
    );
  }

  if (checking) {
    return <p className="py-6 text-center text-sm text-slate">Chargement…</p>;
  }

  // Non connecté : il faut un compte pour discuter sur le site.
  if (!userId) {
    return (
      <div className="py-4 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet text-white">
          <Lock size={22} />
        </span>
        <p className="mt-3 font-semibold text-plum">
          Connectez-vous pour envoyer votre demande
        </p>
        <p className="mt-1 text-sm text-slate">
          Vous échangerez avec le prestataire directement sur Misstice.
        </p>
        <a
          href={`/auth?next=/prestataires/${vendor.id}`}
          className="mt-4 inline-block w-full rounded-xl bg-violet px-5 py-3 text-sm font-semibold text-white hover:bg-violet-dark"
        >
          Se connecter
        </a>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventType || !date || !location.trim() || sending) return;
    if (!email.trim() || !phone.trim()) return;
    if (message.trim().length < 50) return;
    setSending(true);
    setError("");
    const supabase = createClient();

    // Prestations explicitement demandées par le client (une par ligne).
    const wantedItems = wanted
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((label) => ({ label, description: "", qty: 1 }));

    // Champs catégorie renseignés (label → valeur).
    const extra = fields
      .map((f) => ({ label: f.label, value: answers[f.key]?.trim() ?? "" }))
      .filter((e) => e.value);
    // Nombre d'invités déduit d'un éventuel champ catégorie « invités ».
    const guests = answers.invites?.trim() || "";

    const details = [
      eventType && `Type d'événement : ${eventType}`,
      date && `Date : ${date}`,
      location.trim() && `Lieu : ${location.trim()}`,
      ...extra.map((e) => `${e.label} : ${e.value}`),
      // Jamais le téléphone/email en clair dans le message : ils restent
      // dans `demande` (structuré) et sont révélés uniquement à
      // l'acceptation du devis (cf. DevisDocument `revealed`).
      "Coordonnées de contact protégées jusqu'à acceptation du devis.",
    ]
      .filter(Boolean)
      .join("\n");
    const body = details
      ? `${details}\n\n${message.trim()}`
      : message.trim();

    const demande = {
      event_need: eventType || null,
      event_date: date || null,
      event_location: location.trim() || null,
      guests_count: guests || null,
      client_email: email.trim() || null,
      client_phone: phone.trim() || null,
      client_address: address.trim() || null,
      extra,
      // Prestations dictées par le client (une par ligne) → le prestataire
      // n'ajoute que le prix. Repli sur la dérivation catégorie si vide.
      items: wantedItems.length
        ? wantedItems
        : demandeItems(vendor.category, answers),
    };

    // Nom + avatar de la famille — dénormalisés sur la conversation car le
    // prestataire ne peut pas lire le profil du particulier (RLS).
    const { data: me } = await supabase
      .from("profiles")
      .select("full_name, avatar_url")
      .eq("id", userId)
      .maybeSingle();
    const meRow = me as { full_name: string | null; avatar_url: string | null } | null;
    const clientName = meRow?.full_name?.trim() || null;
    const clientAvatar = meRow?.avatar_url || null;

    // UNE SEULE conversation par binôme (x ↔ y) : on RÉUTILISE si elle existe.
    // Chaque nouvelle demande va dans la MÊME conversation (elle pourra porter
    // plusieurs devis). On met à jour la demande courante (pré-remplissage) et
    // on remet le statut à « Nouvelle ».
    const { data: existingRows } = await supabase
      .from("conversations")
      .select("id")
      .eq("particulier_id", userId)
      .eq("prestataire_id", vendor.userId)
      .order("created_at", { ascending: true })
      .limit(1);
    const existing = (existingRows as { id: string }[] | null)?.[0];

    let convId: string;
    if (existing) {
      convId = existing.id;
      await supabase
        .from("conversations")
        .update({
          demande,
          particulier_name: clientName,
          particulier_avatar: clientAvatar,
          status: null,
          // Relie (ou remplace) l'événement concerné à chaque nouvelle
          // demande dans cette conversation : c'est cette date qui sert de
          // référence au séquestre du paiement (voir /api/stripe/checkout/create).
          ...(currentEventId ? { event_id: currentEventId } : {}),
        })
        .eq("id", convId);
    } else {
      const { data: conv, error: cErr } = await supabase
        .from("conversations")
        .insert({
          particulier_id: userId,
          prestataire_id: vendor.userId,
          vendor_id: vendor.id,
          vendor_name: vendor.name,
          particulier_name: clientName,
          particulier_avatar: clientAvatar,
          demande,
          subject: `Demande de devis · ${vendor.name}`,
          event_id: currentEventId,
          source: attributionSourceFor(vendor.id),
        })
        .select("id")
        .single();
      if (cErr || !conv) {
        setSending(false);
        setError(cErr?.message ?? "Impossible de démarrer la conversation.");
        return;
      }
      convId = conv.id;
    }

    const { error: mErr } = await supabase
      .from("messages")
      .insert({ conversation_id: convId, sender_id: userId, body });
    if (mErr) {
      setSending(false);
      setError(mErr.message);
      return;
    }

    // Rattache le prestataire à l'événement courant avec le statut « en attente »
    // (le statut passera à « confirmé » / « refusé » selon le devis). On ne
    // rétrograde jamais un prestataire déjà « confirmé ».
    if (currentEventId && vendor.userId) {
      const { data: ev } = await supabase
        .from("event_vendors")
        .select("id, status")
        .eq("event_id", currentEventId)
        .eq("vendor_id", vendor.id)
        .maybeSingle();
      const exv = ev as { id: string; status: string } | null;
      if (!exv) {
        await supabase.from("event_vendors").insert({
          event_id: currentEventId,
          vendor_id: vendor.id,
          name: vendor.name,
          category: vendor.category,
          status: "en attente",
          price: null,
        });
      } else if (exv.status === "refusé") {
        await supabase
          .from("event_vendors")
          .update({ status: "en attente" })
          .eq("id", exv.id);
      }
    }

    // Prévient le prestataire par email s'il doit activer ses paiements pour
    // répondre (sans bloquer la famille : un échec est rattrapé par le cron).
    void fetch("/api/demandes/notify-vendor", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversationId: convId }),
      keepalive: true,
    }).catch(() => {});

    onDone();
    router.push(`/dashboard/messages/${convId}`);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {prefill?.estimateNote && (
        <p className="rounded-xl bg-violet-soft px-4 py-2.5 text-sm text-violet">
          {prefill.estimateNote}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="text-sm font-medium text-plum">
            Type d&apos;événement
          </label>
          <select
            required
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className={`mt-1.5 ${inputCls}`}
          >
            <option value="">Choisir…</option>
            <option>Mariage</option>
            <option>Anniversaire</option>
            <option>Baptême</option>
            <option>Gala / soirée</option>
            <option>Autre</option>
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-plum">Date</label>
          <input
            required
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`mt-1.5 ${inputCls}`}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="text-sm font-medium text-plum">Lieu</label>
          <input
            required
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="ex. Paris 11e, salle des fêtes…"
            className={`mt-1.5 ${inputCls}`}
          />
        </div>
      </div>
      {fields.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <div
              key={f.key}
              className={fields.length === 1 ? "sm:col-span-2" : ""}
            >
              <label className="text-sm font-medium text-plum">{f.label}</label>
              <input
                type={f.type ?? "text"}
                {...(f.type === "number" ? { min: 1 } : {})}
                value={answers[f.key] ?? ""}
                onChange={(e) =>
                  setAnswers((a) => ({ ...a, [f.key]: e.target.value }))
                }
                placeholder={f.placeholder}
                className={`mt-1.5 ${inputCls}`}
              />
            </div>
          ))}
        </div>
      )}

      {/* Ce que le client veut exactement → devient les lignes du devis. */}
      <div>
        <label className="text-sm font-medium text-plum">
          Prestations souhaitées
        </label>
        <textarea
          rows={3}
          value={wanted}
          onChange={(e) => setWanted(e.target.value)}
          className={`mt-1.5 ${inputCls}`}
          placeholder={wantedPlaceholder(vendor.category)}
        />
        <p className="mt-1 text-xs text-slate">
          Listez précisément ce que vous voulez. Le prestataire fixera le prix
          de chaque ligne.
        </p>
      </div>

      {/* Coordonnées — permettent au prestataire d'établir le devis. */}
      <div>
        <p className="text-sm font-semibold text-plum">Vos coordonnées</p>
        <div className="mt-2 grid gap-4 sm:grid-cols-3">
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@exemple.com"
            className={inputCls}
          />
          <input
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Téléphone"
            className={inputCls}
          />
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Adresse (facultatif)"
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label className="text-sm font-medium text-plum">Message</label>
        <textarea
          required
          minLength={50}
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className={`mt-1.5 ${inputCls}`}
          placeholder="Décrivez votre projet, vos attentes, votre budget… (50 caractères minimum)"
        />
        <p className="mt-1 text-xs text-slate">
          {message.trim().length}/50 caractères minimum
        </p>
      </div>
      {error && <p className="text-sm text-garnet">{error}</p>}
      <button
        type="submit"
        disabled={sending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-violet px-6 py-3.5 text-base font-semibold text-white hover:bg-violet-dark disabled:opacity-60"
      >
        <Send size={17} />
        {sending ? "Envoi…" : "Envoyer la demande"}
      </button>
    </form>
  );
}

// Message simple (question avant devis) : même conversation, SANS demande.
function MessageForm({ vendor, onDone }: { vendor: Vendor; onDone: () => void }) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  useContactInfoAlert(message);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUserId(user?.id ?? null);
      setChecking(false);
    });
  }, []);

  if (!vendor.userId) {
    return (
      <UnclaimedContactNotice vendor={vendor} onDone={onDone} />
    );
  }

  if (checking) {
    return <p className="py-6 text-center text-sm text-slate">Chargement…</p>;
  }

  if (!userId) {
    return (
      <div className="py-4 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet text-white">
          <Lock size={22} />
        </span>
        <p className="mt-3 font-semibold text-plum">
          Connectez-vous pour envoyer un message
        </p>
        <a
          href={`/auth?next=/prestataires/${vendor.id}`}
          className="mt-4 inline-block w-full rounded-xl bg-violet px-5 py-3 text-sm font-semibold text-white hover:bg-violet-dark"
        >
          Se connecter
        </a>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || sending) return;
    setSending(true);
    setError("");
    const supabase = createClient();

    const { data: me } = await supabase
      .from("profiles")
      .select("full_name, avatar_url")
      .eq("id", userId)
      .maybeSingle();
    const meRow = me as { full_name: string | null; avatar_url: string | null } | null;
    const clientName = meRow?.full_name?.trim() || null;
    const clientAvatar = meRow?.avatar_url || null;

    // Même conversation x↔y (on ne touche PAS à la demande : simple message).
    const { data: existingRows } = await supabase
      .from("conversations")
      .select("id")
      .eq("particulier_id", userId)
      .eq("prestataire_id", vendor.userId!)
      .order("created_at", { ascending: true })
      .limit(1);
    const existing = (existingRows as { id: string }[] | null)?.[0];

    let convId: string;
    if (existing) {
      convId = existing.id;
      await supabase
        .from("conversations")
        .update({ particulier_name: clientName, particulier_avatar: clientAvatar })
        .eq("id", convId);
    } else {
      const { data: conv, error: cErr } = await supabase
        .from("conversations")
        .insert({
          particulier_id: userId,
          prestataire_id: vendor.userId,
          vendor_id: vendor.id,
          vendor_name: vendor.name,
          particulier_name: clientName,
          particulier_avatar: clientAvatar,
          subject: `Message · ${vendor.name}`,
          source: attributionSourceFor(vendor.id),
        })
        .select("id")
        .single();
      if (cErr || !conv) {
        setSending(false);
        setError(cErr?.message ?? "Impossible de démarrer la conversation.");
        return;
      }
      convId = conv.id;
    }

    const { error: mErr } = await supabase
      .from("messages")
      .insert({ conversation_id: convId, sender_id: userId, body: message.trim() });
    if (mErr) {
      setSending(false);
      setError(mErr.message);
      return;
    }

    onDone();
    router.push(`/dashboard/messages/${convId}`);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-slate">
        Une question avant de demander un devis ? Écrivez à {vendor.name},
        l&apos;échange se poursuivra dans votre messagerie.
      </p>
      <textarea
        required
        rows={5}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Bonjour, j'aimerais quelques informations sur…"
        className="w-full rounded-xl border border-black/10 bg-cream px-4 py-2.5 text-sm text-plum outline-none focus:border-violet"
      />
      {error && <p className="text-sm text-garnet">{error}</p>}
      <button
        type="submit"
        disabled={sending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-violet px-6 py-3.5 text-base font-semibold text-white hover:bg-violet-dark disabled:opacity-60"
      >
        <Send size={17} />
        {sending ? "Envoi…" : "Envoyer le message"}
      </button>
    </form>
  );
}

