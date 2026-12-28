export type Vendor = {
  id: string;
  name: string;
  category: string;
  city: string;
  region: string;
  priceLevel: 1 | 2 | 3; // € / €€ / €€€
  priceFrom: string; // libellé affiché
  rating: number;
  reviews: number;
  verified: boolean; // vérifié par Misstice
  googlePlaceId?: string | null; // fiche Google VALIDÉE par l'admin (note affichée par le Places UI Kit, jamais stockée)
  payoutsEnabled?: boolean; // paiements Stripe Connect actifs (badge « Paiement sécurisé activé »)
  retired?: boolean; // retirée à la demande de l'entreprise (vendors.retire_le non nul) : jamais publique
  isNew: boolean; // pas encore relu manuellement par l'admin
  responseHours: number;
  responseRate: number;
  languages: string[];
  tagline: string;
  reviewSnippet?: string;
  reviewAuthor?: string;
  grad: string; // dégradé de repli
  img: string; // photo
  userId?: string | null; // compte prestataire lié (null = fiche démo, non contactable)
  claimStatus: "reclamee" | "non_reclamee"; // fiche vitrine importée (SIRENE) pas encore réclamée
  hasSiret?: boolean; // SIRET renseigné (activité confirmée), pour la sélection « 3 prestataires ». Jamais le numéro : cet objet part au navigateur.
  /** Dernière modification de la fiche (updated_at, sinon created_at) — lastmod du sitemap. */
  updatedAt?: string | null;
  about?: string | null; // description réelle (vendor_profiles.about)
  /** Année de création (Sirene), seulement si fiche réclamée et accord du prestataire. */
  foundedYear?: number;
  themeId?: string; // thème choisi pour la fiche publique (voir lib/themes.ts)
  // Couverture (voir lib/cover-options.ts) — forme/dégradé réservés au Pack Pro.
  coverShape?: string;
  coverGradient?: string;
  coverIsIllustration?: boolean;
  // Photo d'illustration choisie (si coverIsIllustration) — sinon la
  // couverture retombe sur `img` (photo du prestataire), voir CoverBanner.
  coverImg?: string | null;
  buttonConfig?: string[];
  // Ambiance & Vibe (tags renseignés par le prestataire).
  moods: string[];
  energies: string[];
  lights: string[];
  palettes: string[];
  atmospheres: string[];
  music: string[];
};

export const LANGUAGES = [
  "Français",
  "Anglais",
  "Espagnol",
  "Arabe",
  "Italien",
  "Allemand",
];

// Coordonnées approximatives par ville (pour la carte Leaflet).
export const CITY_COORDS: Record<string, [number, number]> = {
  Paris: [48.8566, 2.3522],
  Lyon: [45.764, 4.8357],
  Marseille: [43.2965, 5.3698],
  Bordeaux: [44.8378, -0.5792],
  Toulouse: [43.6047, 1.4442],
  Nantes: [47.2184, -1.5536],
  Lille: [50.6292, 3.0573],
  Strasbourg: [48.5734, 7.7521],
  Nice: [43.7102, 7.262],
};

function hashId(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

// Léger décalage déterministe pour éviter que deux pins d'une même ville
// se superposent parfaitement.
export function getCoords(v: Vendor): [number, number] {
  const base = CITY_COORDS[v.city] ?? [46.6, 2.4];
  const h = hashId(v.id);
  const jitter = ((h * 37) % 100) / 1000 - 0.05;
  const jitter2 = ((h * 53) % 100) / 1000 - 0.05;
  return [base[0] + jitter, base[1] + jitter2];
}
