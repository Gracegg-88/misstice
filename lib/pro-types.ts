// Types espace pro — SANS dépendance serveur (importables côté client).

export type ProVendor = {
  profileId: string; // = user id
  vendorId: string | null; // fiche annuaire liée
  company: string;
  category: string | null;
  city: string | null;
  about: string | null;
  tagline: string | null;
  priceFrom: string | null;
  image: string | null;
  verified: boolean;
  rating: number;
  reviews: number;
  // Acompte : null = suit le défaut de la catégorie (voir
  // lib/vendors.ts#getCategoryDefaultDepositPercent).
  depositPercent: number | null;
  // Thème visuel de la fiche publique (voir lib/themes.ts).
  themeId: string;
  // Couverture (Complément 3 — forme/dégradé réservés au Pack Pro, voir
  // lib/cover-options.ts) et boutons d'action (voir lib/button-config.ts).
  coverShape: string;
  coverGradient: string;
  coverIsIllustration: boolean;
  coverIllustrationUrl: string | null;
  buttonConfig: string[];
  // Lien court misstice.com/p/[slug] — null tant que la fiche n'a jamais été
  // enregistrée (voir lib/slug.ts#ensureVendorSlug).
  slug: string | null;
  // Programme pilote / membres fondateurs (voir lib/pilot.ts).
  foundingMember: boolean;
  pilotMember: boolean;
  pilotPackProUntil: string | null;
  // Ancienneté (date de création Sirene, jamais saisie) : affichée sur la
  // fiche publique seulement si elle est réclamée ET avec l'accord du
  // prestataire (supabase/vendor-claims.sql).
  dateCreation: string | null;
  claimed: boolean;
  afficherAnciennete: boolean;
  // Ambiance & Vibe
  moods: string[];
  energies: string[];
  lights: string[];
  palettes: string[];
  atmospheres: string[];
  music: string[];
};

export type QuoteItem = {
  label: string;
  description: string;
  qty: number;
  unit_price: number;
};

export type Quote = {
  id: string;
  prestataire_id: string;
  conversation_id: string | null;
  client_name: string | null;
  event_label: string | null;
  amount: number;
  status:
    | "envoyé"
    | "accepté"
    | "refusé"
    | "expiré"
    | "annulé"
    | "en litige"
    | "payé"
    | "en attente de confirmation"
    | "en attente de réalisation"
    | "fonds libérés";
  created_at: string;
  // Document de devis
  quote_number: string | null;
  validity_days: number;
  intro_message: string | null;
  event_need: string | null;
  event_date: string | null;
  event_location: string | null;
  guests_count: string | null;
  client_email: string | null;
  client_phone: string | null;
  client_address: string | null;
  service_fee: number;
  tax_rate: number;
  tva_franchise: boolean;
  items: QuoteItem[];
  presta_name: string | null;
  presta_category: string | null;
  presta_email: string | null;
  presta_phone: string | null;
  presta_address: string | null;
  presta_siret: string | null;
  presta_company_name: string | null;
  // Séquestre & litiges (Phase 3)
  escrow_event_date: string | null;
  vendor_amount: number | null;
  commission_amount: number | null;
  dispute_reason: "prestataire_absent" | "insatisfaction_qualite" | null;
  dispute_comment: string | null;
  dispute_filed_at: string | null;
  dispute_resolved_at: string | null;
  // Acompte prestataire
  deposit_percent: number;
  deposit_amount: number | null;
  deposit_due_at: string | null;
  deposit_paid_at: string | null;
  // Dégustation (catégorie Traiteur)
  tasting_option: "incluse" | "payante" | "non_proposee" | null;
  tasting_price: number | null;
  tasting_date: string | null;
};

export type VendorPackage = {
  id: string;
  vendor_id: string;
  name: string;
  price: string | null;
  features: string[];
  popular: boolean;
  position: number;
};

export type VendorPhoto = {
  id: string;
  vendor_id: string;
  url: string;
  position: number;
};

export type Availability = {
  id: string;
  date: string;
  status: "available" | "booked" | "pending" | "blocked";
  note: string | null;
};

export type ProStats = {
  demandes: number; // conversations reçues
  quotesSent: number;
  quotesAccepted: number;
  revenue: number; // somme des devis acceptés
  views: number;
  rating: number;
  reviews: number;
};
