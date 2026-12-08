import { Heart, Users } from "lucide-react";
import Reveal from "./Reveal";
import CalendlyButton from "./CalendlyButton";

// Bloc CTA "Devenir prestataire" de la home. Copy volontairement orientée
// communauté / petite échelle plutôt qu'expertise événementielle
// professionnelle — Misstice cible les prestataires qui accompagnent des
// familles, pas des agences.
export default function BecomeVendorCallout({
  headline,
  body,
  signupHref,
  signupLabel = "Devenir prestataire",
  ctaLabel = "Réserver un appel",
  seoHref,
  seoLabel,
}: {
  headline: string;
  body: string;
  signupHref?: string;
  signupLabel?: string;
  ctaLabel?: string;
  /** Lien secondaire, discret, vers la page de présentation (SEO) — ex.
   *  "/devenir-prestataire" avec une ancre riche en mots-clés. */
  seoHref?: string;
  seoLabel?: string;
}) {
  return (
    <section className="mx-auto max-w-content px-page py-6">
      <Reveal>
        <div className="bg-violet-soft/35 px-6 py-8 text-center sm:px-10 sm:py-10">
          <span className="mx-auto flex h-11 w-11 items-center justify-center text-violet">
            <Heart size={19} strokeWidth={1.75} />
          </span>
          <h2 className="mx-auto mt-4 max-w-3xl font-display text-h2 font-medium text-plum">
            {headline}
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-base leading-relaxed text-slate">
            {body}
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {signupHref && (
              <a
                href={signupHref}
                className="ev-cta inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-cream shadow-lg shadow-violet/25"
              >
                <Users size={17} />
                {signupLabel}
              </a>
            )}
            <CalendlyButton
              label={ctaLabel}
              className={
                signupHref
                  ? "inline-flex items-center justify-center gap-2 px-3 py-3.5 text-sm font-semibold text-plum underline decoration-violet/40 decoration-2 underline-offset-8 transition-colors hover:text-violet"
                  : "ev-cta inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-cream shadow-lg shadow-violet/25"
              }
            />
          </div>
          {seoHref && (
            <p className="mt-4 text-sm">
              <a
                href={seoHref}
                className="font-semibold text-violet underline decoration-violet/30 underline-offset-4 hover:text-violet-dark"
              >
                {seoLabel}
              </a>
            </p>
          )}
        </div>
      </Reveal>
    </section>
  );
}
