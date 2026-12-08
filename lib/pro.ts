import { createClient } from "@/lib/supabase/server";
import { DEFAULT_THEME_ID } from "@/lib/themes";
import type {
  ProVendor,
  Quote,
  QuoteItem,
  VendorPackage,
  VendorPhoto,
  Availability,
  ProStats,
} from "@/lib/pro-types";

export type {
  ProVendor,
  Quote,
  QuoteItem,
  VendorPackage,
  VendorPhoto,
  Availability,
  ProStats,
} from "@/lib/pro-types";

const QUOTE_COLS =
  "id, prestataire_id, conversation_id, client_name, event_label, amount, status, created_at, quote_number, validity_days, intro_message, event_need, event_date, event_location, guests_count, client_email, client_phone, client_address, service_fee, tax_rate, tva_franchise, items, presta_name, presta_category, presta_email, presta_phone, presta_address, presta_siret, presta_company_name, escrow_event_date, vendor_amount, commission_amount, dispute_reason, dispute_comment, dispute_filed_at, dispute_resolved_at, deposit_percent, deposit_amount, deposit_due_at, deposit_paid_at, tasting_option, tasting_price, tasting_date";

export type PaymentsStatus = {
  /** Paiements Stripe actifs : seul cas où l'envoi de devis est autorisé. */
  payoutsEnabled: boolean;
  onboardingStatus: "non_demarre" | "en_attente" | "actif";
};

/**
 * État des paiements Stripe du prestataire connecté. Sans payouts_enabled,
 * il peut lire les demandes et répondre par message, mais pas envoyer de devis
 * (bloqué aussi en base, voir supabase/quotes-require-payouts.sql).
 */
export async function getMyPaymentsStatus(): Promise<PaymentsStatus> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { payoutsEnabled: false, onboardingStatus: "non_demarre" };
  const { data } = await supabase
    .from("vendor_profiles")
    .select("payouts_enabled, stripe_onboarding_status")
    .eq("id", user.id)
    .maybeSingle();
  const row = data as {
    payouts_enabled: boolean | null;
    stripe_onboarding_status: PaymentsStatus["onboardingStatus"] | null;
  } | null;
  return {
    payoutsEnabled: Boolean(row?.payouts_enabled),
    onboardingStatus: row?.stripe_onboarding_status ?? "non_demarre",
  };
}

/** Le prestataire connecté : profil détaillé + fiche annuaire liée. */
export async function getMyVendor(): Promise<ProVendor | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: vp } = await supabase
    .from("vendor_profiles")
    // select("*") : tolère l'absence des colonnes du programme pilote
    // (supabase/pilot-founding-members.sql) au lieu de faire échouer la requête.
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (!vp) return null;

  const { data: v } = await supabase
    .from("vendors")
    .select(
      "id, tagline, price_from, image, verified, rating, reviews, moods, energies, lights, palettes, atmospheres, music_styles, claim_status"
    )
    .eq("user_id", user.id)
    .maybeSingle();

  const vv = v as
    | {
        id: string;
        tagline: string | null;
        price_from: string | null;
        image: string | null;
        verified: boolean;
        rating: number;
        reviews: number;
        moods: string[] | null;
        energies: string[] | null;
        lights: string[] | null;
        palettes: string[] | null;
        atmospheres: string[] | null;
        music_styles: string[] | null;
        claim_status: string | null;
      }
    | null;

  const p = vp as {
    id: string;
    company: string;
    category: string | null;
    city: string | null;
    about: string | null;
    deposit_percent: number | null;
    theme_id?: string | null;
    founding_member?: boolean | null;
    pilot_member?: boolean | null;
    pilot_pack_pro_until?: string | null;
    slug?: string | null;
    cover_shape?: string | null;
    cover_gradient?: string | null;
    cover_is_illustration?: boolean | null;
    cover_illustration_url?: string | null;
    button_config?: string[] | null;
    afficher_anciennete?: boolean | null;
  };

  // Date de création (Sirene) de la fiche, si connue. Table absente ou
  // aucune ligne : null.
  let dateCreation: string | null = null;
  if (vv?.id) {
    const { data: ci } = await supabase
      .from("vendor_company_info")
      .select("date_creation")
      .eq("vendor_id", vv.id)
      .maybeSingle();
    dateCreation = (ci as { date_creation: string | null } | null)?.date_creation ?? null;
  }

  return {
    profileId: user.id,
    vendorId: vv?.id ?? null,
    company: p.company,
    category: p.category,
    city: p.city,
    about: p.about,
    depositPercent: p.deposit_percent == null ? null : Number(p.deposit_percent),
    themeId: p.theme_id ?? DEFAULT_THEME_ID,
    foundingMember: p.founding_member ?? false,
    pilotMember: p.pilot_member ?? false,
    pilotPackProUntil: p.pilot_pack_pro_until ?? null,
    slug: p.slug ?? null,
    coverShape: p.cover_shape ?? "droite",
    coverGradient: p.cover_gradient ?? "aucun",
    coverIsIllustration: p.cover_is_illustration ?? false,
    coverIllustrationUrl: p.cover_illustration_url ?? null,
    buttonConfig: p.button_config ?? ["devis", "message", "disponibilites", "composer"],
    dateCreation,
    claimed: vv?.claim_status === "reclamee",
    afficherAnciennete: p.afficher_anciennete ?? false,
    tagline: vv?.tagline ?? null,
    priceFrom: vv?.price_from ?? null,
    image: vv?.image ?? null,
    verified: vv?.verified ?? false,
    rating: Number(vv?.rating ?? 0),
    reviews: vv?.reviews ?? 0,
    moods: vv?.moods ?? [],
    energies: vv?.energies ?? [],
    lights: vv?.lights ?? [],
    palettes: vv?.palettes ?? [],
    atmospheres: vv?.atmospheres ?? [],
    music: vv?.music_styles ?? [],
  };
}

// Normalise une ligne quotes (items en jsonb) vers le type Quote.
function normalizeQuote(row: Record<string, unknown>): Quote {
  const rawItems = row.items;
  const items: QuoteItem[] = Array.isArray(rawItems)
    ? (rawItems as QuoteItem[])
    : [];
  return {
    ...(row as unknown as Quote),
    items,
    amount: Number(row.amount ?? 0),
    service_fee: Number(row.service_fee ?? 0),
    tax_rate: Number(row.tax_rate ?? 0),
    tva_franchise: Boolean(row.tva_franchise),
    validity_days: Number(row.validity_days ?? 15),
    deposit_percent: Number(row.deposit_percent ?? 0),
    deposit_amount: row.deposit_amount == null ? null : Number(row.deposit_amount),
    tasting_price: row.tasting_price == null ? null : Number(row.tasting_price),
  };
}

export async function getMyQuotes(): Promise<Quote[]> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("quotes")
    .select(QUOTE_COLS)
    .eq("prestataire_id", user.id)
    .order("created_at", { ascending: false });
  return ((data as Record<string, unknown>[]) ?? []).map(normalizeQuote);
}

/** Tous les devis, réservé admin (RLS quotes_admin_read) — pour la médiation
 *  en cas de litige (politique d'annulation, art. 6 des CGU). */
export async function getAdminQuotes(): Promise<Quote[]> {
  const supabase = createClient();
  const { data } = await supabase
    .from("quotes")
    .select(QUOTE_COLS)
    .order("created_at", { ascending: false });
  return ((data as Record<string, unknown>[]) ?? []).map(normalizeQuote);
}

/** Un devis par id (visible par le prestataire ET la famille via le RLS). */
export async function getQuote(id: string): Promise<Quote | null> {
  const supabase = createClient();
  const { data } = await supabase
    .from("quotes")
    .select(QUOTE_COLS)
    .eq("id", id)
    .maybeSingle();
  return data ? normalizeQuote(data as Record<string, unknown>) : null;
}

export async function getMyPackages(): Promise<VendorPackage[]> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("vendor_packages")
    .select("id, vendor_id, name, price, features, popular, position")
    .eq("vendor_id", user.id)
    .order("position", { ascending: true });
  return (data as VendorPackage[]) ?? [];
}

export async function getMyPhotos(): Promise<VendorPhoto[]> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("vendor_photos")
    .select("id, vendor_id, url, position")
    .eq("vendor_id", user.id)
    .order("position", { ascending: true });
  return (data as VendorPhoto[]) ?? [];
}

export async function getMyAvailability(): Promise<Availability[]> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("vendor_availability")
    .select("id, date, status, note")
    .eq("prestataire_id", user.id)
    .order("date", { ascending: true });
  return (data as Availability[]) ?? [];
}

export async function getProStats(): Promise<ProStats> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const empty: ProStats = {
    demandes: 0,
    quotesSent: 0,
    quotesAccepted: 0,
    revenue: 0,
    views: 0,
    rating: 0,
    reviews: 0,
  };
  if (!user) return empty;

  const [convs, quotes, vendor] = await Promise.all([
    supabase
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("prestataire_id", user.id)
      // Une « demande » = une conversation avec un devis demandé (demande != null),
      // cohérent avec la page Demandes (sinon le compteur est gonflé).
      .not("demande", "is", null),
    supabase.from("quotes").select("amount, status").eq("prestataire_id", user.id),
    supabase
      .from("vendors")
      .select("id, rating, reviews")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const qs = (quotes.data as { amount: number; status: string }[] | null) ?? [];
  const accepted = qs.filter((q) => q.status === "accepté");
  const v = vendor.data as { id: string; rating: number; reviews: number } | null;

  let views = 0;
  if (v?.id) {
    const { count } = await supabase
      .from("profile_views")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", v.id);
    views = count ?? 0;
  }

  return {
    demandes: convs.count ?? 0,
    quotesSent: qs.length,
    quotesAccepted: accepted.length,
    revenue: accepted.reduce((s, q) => s + Number(q.amount), 0),
    views,
    rating: Number(v?.rating ?? 0),
    reviews: v?.reviews ?? 0,
  };
}
