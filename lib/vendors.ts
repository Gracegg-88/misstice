import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Vendor } from "@/components/explorer/vendors";
import type { Pkg, Review } from "@/components/explorer/profileData";
import { vendorTier } from "@/lib/vendor-tier";
import { isPilotPackProActive } from "@/lib/pilot-utils";

type Row = {
  id: string;
  name: string;
  category: string;
  city: string | null;
  region: string | null;
  price_level: number;
  price_from: string | null;
  rating: number;
  reviews: number;
  verified: boolean;
  google_place_id?: string | null;
  google_place_status?: string | null;
  payouts_enabled: boolean | null;
  retire_le: string | null;
  reviewed_at: string | null;
  created_at: string;
  // Colonne ajoutée par supabase/vendors-updated-at.sql ; absente tant que
  // ce script n'a pas été lancé (repli sur created_at).
  updated_at?: string | null;
  response_hours: number;
  response_rate: number;
  languages: string[] | null;
  tagline: string | null;
  review_snippet: string | null;
  review_author: string | null;
  grad: string;
  image: string | null;
  user_id: string | null;
  claim_status: "reclamee" | "non_reclamee";
  siret: string | null;
  moods: string[] | null;
  energies: string[] | null;
  lights: string[] | null;
  palettes: string[] | null;
  atmospheres: string[] | null;
  music_styles: string[] | null;
};

function map(r: Row): Vendor {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    city: r.city ?? "",
    region: r.region ?? "",
    priceLevel: ((r.price_level as 1 | 2 | 3) || 2),
    priceFrom: r.price_from?.trim() || "Sur devis",
    rating: Number(r.rating),
    reviews: r.reviews,
    verified: r.verified,
    // Seul un lien validé par l'admin est public (voir supabase/google-places.sql).
    googlePlaceId: r.google_place_status === "valide" ? r.google_place_id ?? null : null,
    payoutsEnabled: Boolean(r.payouts_enabled),
    retired: Boolean(r.retire_le),
    updatedAt: r.updated_at ?? r.created_at ?? null,
    isNew: !r.reviewed_at,
    responseHours: r.response_hours,
    responseRate: r.response_rate,
    languages: r.languages ?? [],
    tagline: r.tagline ?? "",
    reviewSnippet: r.review_snippet ?? undefined,
    reviewAuthor: r.review_author ?? undefined,
    grad: r.grad,
    img: r.image ?? "",
    userId: r.user_id ?? null,
    claimStatus: r.claim_status,
    // Jamais le n° SIRET lui-même : l'objet Vendor part aussi au navigateur.
    hasSiret: !!r.siret?.trim(),
    moods: r.moods ?? [],
    energies: r.energies ?? [],
    lights: r.lights ?? [],
    palettes: r.palettes ?? [],
    atmospheres: r.atmospheres ?? [],
    music: r.music_styles ?? [],
  };
}

/**
 * Annuaire PUBLIC (triés par position). `client` optionnel : passer un
 * client sans cookies (lib/supabase/static) quand l'appel vient de
 * generateStaticParams (build time, sans requête).
 *
 * Règle de visibilité (voir PUBLIC_VENDOR_FILTER / isPubliclyVisible) :
 * une fiche réclamée apparaît dès que le SIRET est vérifié, même si les
 * paiements Stripe ne sont pas encore actifs — ce sont l'envoi de devis
 * (côté pro) et le paiement (api/stripe/checkout/create) qui exigent
 * payouts_enabled. Les fiches vitrines importées (claim_status =
 * 'non_reclamee', voir supabase/vendor-import.sql) restent visibles pour
 * pouvoir être réclamées. Une fiche retirée (retire_le non nul, voir
 * supabase/vendor-removal.sql) n'est jamais publique : la politique RLS la
 * masque déjà au public, mais pas à son propriétaire ni à l'admin, d'où le
 * filtre explicite ici. Ordre : voir vendorTier (Stripe actif, puis
 * réclamée sans Stripe, puis fiches vitrines). L'annuaire (ExplorerClient)
 * réapplique cette priorité quel que soit le tri choisi. Statut
 * "en cours" affiché uniquement dans son propre tableau de bord (voir
 * app/pro/page.tsx), jamais dans l'annuaire.
 */
export const PUBLIC_VENDOR_FILTER =
  "and(claim_status.eq.reclamee,verified.eq.true),claim_status.eq.non_reclamee";

/** Même règle que getVendors(), pour une fiche déjà chargée. */
export function isPubliclyVisible(
  v: Pick<Vendor, "claimStatus" | "verified" | "retired">
): boolean {
  if (v.retired) return false;
  return v.claimStatus === "non_reclamee" || v.verified;
}

/**
 * Chiffres réels affichés sur l'accueil (section "01/04", Complément 2) —
 * jamais inventés. Comptes larges (head: true) ou agrégés côté application
 * (table prestataires modeste, pas besoin d'une fonction SQL dédiée).
 */
export async function getPlatformStats(): Promise<{
  verifiedVendors: number;
  categories: number;
  cities: number;
  avgResponseHours: number;
}> {
  const supabase = createClient();
  const [verifiedRes, categoriesRes, cityRes] = await Promise.all([
    supabase
      .from("vendors")
      .select("id", { count: "exact", head: true })
      .eq("claim_status", "reclamee")
      .eq("verified", true),
    supabase.from("vendor_categories").select("id", { count: "exact", head: true }),
    supabase
      .from("vendors")
      .select("city, response_hours")
      .eq("claim_status", "reclamee")
      .eq("verified", true),
  ]);
  const rows = (cityRes.data as { city: string | null; response_hours: number }[]) ?? [];
  const cities = new Set(
    rows.map((r) => r.city?.trim().toLowerCase()).filter((c): c is string => Boolean(c))
  ).size;
  const hours = rows.map((r) => r.response_hours).filter((h) => h > 0);
  const avgResponseHours = hours.length
    ? Math.round((hours.reduce((s, h) => s + h, 0) / hours.length) * 10) / 10
    : 0;
  return {
    verifiedVendors: verifiedRes.count ?? 0,
    categories: categoriesRes.count ?? 0,
    cities,
    avgResponseHours,
  };
}

export async function getVendors(client?: SupabaseClient): Promise<Vendor[]> {
  const supabase = client ?? createClient();
  const { data } = await supabase
    .from("vendors")
    .select("*")
    .or(PUBLIC_VENDOR_FILTER)
    .is("retire_le", null)
    .order("claim_status", { ascending: false })
    .order("position", { ascending: true });
  // Tri stable : l'ordre par position est conservé à l'intérieur d'un niveau.
  return ((data as Row[]) ?? []).map(map).sort((a, b) => vendorTier(a) - vendorTier(b));
}

/** Catégories de prestataire (gérées depuis l'admin). */
export async function getCategories(): Promise<string[]> {
  const supabase = createClient();
  const { data } = await supabase
    .from("vendor_categories")
    .select("name")
    .order("position", { ascending: true });
  return ((data as { name: string }[]) ?? []).map((c) => c.name);
}

/** Photos d'illustration d'une catégorie (téléversées par l'admin, voir
 *  app/admin/photos-illustration), pour le choix de couverture côté pro
 *  (CoverPicker.tsx) — vide tant que l'admin n'en a ajouté aucune. */
export async function getCategoryIllustrationPhotos(
  category: string | null
): Promise<{ id: string; url: string }[]> {
  if (!category) return [];
  const supabase = createClient();
  const { data } = await supabase
    .from("category_illustration_photos")
    .select("id, url")
    .eq("category", category)
    .order("position", { ascending: true });
  return (data as { id: string; url: string }[]) ?? [];
}

/** Pourcentage d'acompte par défaut d'une catégorie (0 si non renseignée/inconnue). */
export async function getCategoryDefaultDepositPercent(
  category: string | null
): Promise<number> {
  if (!category) return 0;
  const supabase = createClient();
  const { data } = await supabase
    .from("vendor_categories")
    .select("default_deposit_percent")
    .eq("name", category)
    .maybeSingle();
  return Number((data as { default_deposit_percent: number } | null)?.default_deposit_percent ?? 0);
}

/** Pourcentage d'acompte par défaut de TOUTES les catégories (nom → %), pour
 *  l'affichage indicatif côté profil prestataire (ProfilClient). */
export async function getCategoryDepositDefaults(): Promise<Record<string, number>> {
  const supabase = createClient();
  const { data } = await supabase
    .from("vendor_categories")
    .select("name, default_deposit_percent");
  const rows = (data as { name: string; default_deposit_percent: number }[]) ?? [];
  return Object.fromEntries(rows.map((r) => [r.name, Number(r.default_deposit_percent ?? 0)]));
}

/** Formules réelles d'un prestataire inscrit (pour sa fiche publique). */
export async function getPublicPackages(userId: string): Promise<Pkg[]> {
  const supabase = createClient();
  const { data } = await supabase
    .from("vendor_packages")
    .select("name, price, features, popular, position")
    .eq("vendor_id", userId)
    .order("position", { ascending: true });
  return (
    (data as
      | {
          name: string;
          price: string | null;
          features: string[] | null;
          popular: boolean;
        }[]
      | null) ?? []
  ).map((p) => ({
    name: p.name,
    price: p.price ?? "Sur devis",
    popular: p.popular,
    features: p.features ?? [],
  }));
}

/** Photos du book d'un prestataire inscrit (pour sa fiche publique). */
export async function getPublicPhotos(userId: string): Promise<string[]> {
  const supabase = createClient();
  const { data } = await supabase
    .from("vendor_photos")
    .select("url, position")
    .eq("vendor_id", userId)
    .order("position", { ascending: true });
  return ((data as { url: string }[] | null) ?? []).map((p) => p.url);
}

/** Avis réels d'un prestataire (les plus récents d'abord). */
export async function getVendorReviews(vendorId: string): Promise<Review[]> {
  const supabase = createClient();
  const { data } = await supabase
    .from("reviews")
    .select("id, author_name, rating, event_type, body, created_at")
    .eq("vendor_id", vendorId)
    .order("created_at", { ascending: false });
  return (
    (data as
      | {
          id: string;
          author_name: string | null;
          rating: number;
          event_type: string | null;
          body: string | null;
          created_at: string;
        }[]
      | null) ?? []
  ).map((r) => {
    const author = r.author_name?.trim() || "Client";
    return {
      id: r.id,
      author,
      initial: (author[0] || "C").toUpperCase(),
      date: new Date(r.created_at).toLocaleDateString("fr-FR", {
        month: "long",
        year: "numeric",
      }),
      rating: r.rating,
      text: r.body ?? "",
      event: r.event_type?.trim() || "Prestation",
    };
  });
}

/** Statistiques d'avis : moyenne, total, répartition par étoile. */
export async function getReviewStats(vendorId: string): Promise<{
  avg: number;
  count: number;
  breakdown: { stars: number; pct: number }[];
}> {
  const supabase = createClient();
  const { data } = await supabase
    .from("reviews")
    .select("rating")
    .eq("vendor_id", vendorId);
  const ratings = ((data as { rating: number }[] | null) ?? []).map(
    (r) => r.rating
  );
  const count = ratings.length;
  const avg = count
    ? Math.round((ratings.reduce((s, r) => s + r, 0) / count) * 10) / 10
    : 0;
  const breakdown = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    pct: count
      ? Math.round((ratings.filter((r) => r === stars).length / count) * 100)
      : 0,
  }));
  return { avg, count, breakdown };
}

/**
 * Prochaine date explicitement marquée « disponible » par le prestataire
 * (>= aujourd'hui). null si aucune. Réservé aux comptes réels (prestataire_id).
 */
export async function getNextAvailability(
  userId: string
): Promise<string | null> {
  const supabase = createClient();
  // Passe par la fonction SECURITY DEFINER : la table n'est plus lisible en
  // public (elle contient des notes privées). Voir availability-public.sql.
  const { data } = await supabase.rpc("public_next_availability", {
    p_user: userId,
  });
  return (data as string | null) ?? null;
}

/** Un prestataire par son id. */
export async function getVendor(id: string): Promise<Vendor | null> {
  const supabase = createClient();
  const { data } = await supabase
    .from("vendors")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const row = data as Row;
  const vendor = map(row);

  // Pour un prestataire inscrit, on récupère sa vraie description + son thème
  // + ses réglages d'apparence (couverture, boutons).
  if (row.user_id) {
    const { data: vp } = await supabase
      .from("vendor_profiles")
      // select("*") : tolère une base où les colonnes optionnelles (theme_id…)
      // n'existent pas encore — une colonne absente ferait échouer la requête
      // et la description ne s'afficherait plus.
      .select("*")
      .eq("id", row.user_id)
      .maybeSingle();
    const p = vp as {
      about?: string | null;
      theme_id?: string | null;
      cover_shape?: string | null;
      cover_gradient?: string | null;
      cover_is_illustration?: boolean | null;
      cover_illustration_url?: string | null;
      button_config?: string[] | null;
      founding_member?: boolean;
      pilot_member?: boolean;
      pilot_pack_pro_until?: string | null;
      afficher_anciennete?: boolean | null;
    } | null;
    vendor.about = p?.about ?? null;
    vendor.themeId = p?.theme_id ?? undefined;
    // La page publique n'affiche JAMAIS une option Pro non payée : on
    // revérifie les droits ici, même si l'enregistrement côté pro est déjà
    // censé les refuser (défense en profondeur, voir Complément 4).
    const hasAccess = p
      ? isPilotPackProActive({
          foundingMember: p.founding_member ?? false,
          pilotMember: p.pilot_member ?? false,
          pilotPackProUntil: p.pilot_pack_pro_until ?? null,
        })
      : false;
    vendor.coverShape = hasAccess ? p?.cover_shape ?? undefined : "droite";
    vendor.coverGradient = hasAccess ? p?.cover_gradient ?? undefined : "aucun";
    vendor.coverIsIllustration = Boolean(
      p?.cover_is_illustration && p?.cover_illustration_url
    );
    vendor.coverImg = vendor.coverIsIllustration
      ? p?.cover_illustration_url ?? null
      : null;
    vendor.buttonConfig = p?.button_config ?? undefined;
    // Ancienneté : jamais affichée sur une fiche non réclamée, ni sans
    // l'accord du prestataire (la politique RLS applique la même règle).
    if (row.claim_status === "reclamee" && p?.afficher_anciennete) {
      const { data: ci } = await supabase
        .from("vendor_company_info")
        .select("date_creation")
        .eq("vendor_id", row.id)
        .maybeSingle();
      const d = (ci as { date_creation: string | null } | null)?.date_creation;
      if (d) vendor.foundedYear = new Date(d).getFullYear();
    }
  }

  return vendor;
}
