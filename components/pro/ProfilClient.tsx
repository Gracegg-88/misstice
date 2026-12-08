"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Plus,
  X,
  Upload,
  ExternalLink,
  BadgeCheck,
  Pencil,
  ChevronDown,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import CategorySelect from "@/components/pro/CategorySelect";
import { CONTACT_INFO_FORBIDDEN_MESSAGE, containsContactInfo } from "@/lib/contact-alert";
import type { ProVendor, VendorPackage, VendorPhoto } from "@/lib/pro-types";
import {
  isVideoUrl,
  readVideoMeta,
  BOOK_VIDEO_MAX_SECONDS,
  BOOK_VIDEO_MAX_SHORT_SIDE,
} from "@/lib/media";
import {
  MOODS,
  ENERGIES,
  LIGHTS,
  PALETTES,
  ATMOSPHERES,
  MUSIC_STYLES,
  type VendorVibes,
} from "@/lib/vibes";
import ThemePicker from "@/components/pro/ThemePicker";
import { DEFAULT_THEME_ID, getTheme } from "@/lib/themes";
import { canUploadMorePhotos, isPilotPackProActive } from "@/lib/pilot-utils";
import { ensureVendorSlug } from "@/lib/slug";
import SharePanel from "@/components/pro/SharePanel";
import { Sparkles } from "lucide-react";
import CoverPicker from "@/components/pro/CoverPicker";
import ButtonsPicker from "@/components/pro/ButtonsPicker";
import MobilePreview from "@/components/pro/MobilePreview";
import PackProModal from "@/components/pro/PackProModal";
import {
  COVER_SHAPES,
  COVER_GRADIENTS,
  type CoverShape,
  type CoverGradient,
} from "@/lib/cover-options";
import { DEFAULT_BUTTON_CONFIG, toggleOptionalButton } from "@/lib/button-config";
import BottomSheet from "@/components/pro/BottomSheet";
import PencilTag from "@/components/pro/PencilTag";
import CoverBanner from "@/components/explorer/CoverBanner";
import ProPreviewWatermark from "@/components/pro/ProPreviewWatermark";
import { Eye } from "lucide-react";

const TABS = [
  { id: "infos", label: "Infos" },
  { id: "apparence", label: "Apparence" },
  { id: "boutons", label: "Boutons" },
  { id: "partager", label: "Partager" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const VIBE_GROUPS = [
  { label: "Mood", axis: "moods", options: MOODS },
  { label: "Énergie", axis: "energies", options: ENERGIES },
  { label: "Lumière", axis: "lights", options: LIGHTS },
  { label: "Palette", axis: "palettes", options: PALETTES },
  { label: "Atmosphère", axis: "atmospheres", options: ATMOSPHERES },
  { label: "Style musical", axis: "music", options: MUSIC_STYLES },
] as const;

export default function ProfilClient({
  vendor,
  packages,
  photos,
  categories,
  categoryDepositDefaults = {},
  freeTierPhotoLimit = 3,
  categoryIllustrationPhotos = [],
}: {
  vendor: ProVendor;
  packages: VendorPackage[];
  photos: VendorPhoto[];
  categories: string[];
  // Pourcentage d'acompte par défaut de chaque catégorie (vendor_categories.
  // default_deposit_percent), pour l'afficher à titre indicatif quand le
  // prestataire n'a pas réglé le sien.
  categoryDepositDefaults?: Record<string, number>;
  // Limite de photos en formule gratuite (platform_settings.free_tier_photo_limit).
  freeTierPhotoLimit?: number;
  // Photos d'illustration de la catégorie du prestataire (voir CoverPicker.tsx).
  categoryIllustrationPhotos?: { id: string; url: string }[];
}) {
  const router = useRouter();

  // Infos éditables (vendor_profiles + vendors)
  const [info, setInfo] = useState({
    company: vendor.company ?? "",
    category: vendor.category ?? "",
    city: vendor.city ?? "",
    about: vendor.about ?? "",
    tagline: vendor.tagline ?? "",
    priceFrom: vendor.priceFrom ?? "",
  });
  // null = suit le défaut de la catégorie (champ laissé vide).
  const [depositPercent, setDepositPercent] = useState<string>(
    vendor.depositPercent == null ? "" : String(vendor.depositPercent)
  );
  const categoryDefaultDeposit = categoryDepositDefaults[info.category] ?? 0;
  const [themeId, setThemeId] = useState(vendor.themeId || DEFAULT_THEME_ID);
  const [slug, setSlug] = useState(vendor.slug);
  // Ancienneté : proposée seulement pour une fiche réclamée dont la date de
  // création officielle (Sirene) est connue.
  const canShowAnciennete = vendor.claimed && !!vendor.dateCreation;
  const [afficherAnciennete, setAfficherAnciennete] = useState(vendor.afficherAnciennete);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  // Onglet « Ma page » actif.
  const [activeTab, setActiveTab] = useState<TabId>("infos");

  // Édition mobile (Complément 5) : "wysiwyg" affiche la fiche telle que les
  // clients la voient, avec un crayon par zone modifiable ; "classic" bascule
  // vers l'éditeur par onglets (seul utilisé sur ordinateur) — notamment pour
  // Formules & tarifs et le Book, trop denses pour un petit panneau.
  const [mobileMode, setMobileMode] = useState<"wysiwyg" | "classic">("wysiwyg");
  const [mobileSheet, setMobileSheet] = useState<
    null | "couverture" | "photo" | "nom" | "presentation" | "apparence" | "boutons" | "partager"
  >(null);

  // Blocs en accordéon dans l'onglet "Infos" (ordinateur uniquement — un seul
  // ouvert à la fois, pour réduire le défilement). Sur mobile (repli
  // "classic"), tous les blocs restent visibles, plus simple à parcourir au
  // doigt que de rouvrir chacun.
  const [openBlock, setOpenBlock] = useState<
    "informations" | "ambiance" | "services" | "book"
  >("informations");
  const blockBodyCls = (id: typeof openBlock) => (openBlock === id ? "" : "lg:hidden");

  // Sélecteur "+ Ajouter" (Ambiance & Vibe) : un onglet (axe) à la fois, 8
  // étiquettes maximum au total tous axes confondus.
  const [vibePickerOpen, setVibePickerOpen] = useState(false);
  const [vibePickerAxis, setVibePickerAxis] = useState<keyof VendorVibes>("moods");
  const MAX_VIBES = 8;

  // Formulaire d'ajout d'une formule : masqué tant qu'on ne clique pas sur
  // "+ Ajouter une formule" (liste repliée sinon).
  const [addPkgFormOpen, setAddPkgFormOpen] = useState(false);

  // Couverture (Complément 3) — forme/dégradé réservés au Pack Pro, voir
  // lib/cover-options.ts. "Essayer" reste possible sans les droits : c'est
  // l'enregistrement qui est intercepté (voir saveInfo/doSaveInfo).
  const [coverShape, setCoverShape] = useState<CoverShape>(
    (vendor.coverShape as CoverShape) || "droite"
  );
  const [coverGradient, setCoverGradient] = useState<CoverGradient>(
    (vendor.coverGradient as CoverGradient) || "aucun"
  );
  const [coverIsIllustration, setCoverIsIllustration] = useState(
    vendor.coverIsIllustration
  );
  const [illustrationUrl, setIllustrationUrl] = useState<string | null>(
    vendor.coverIllustrationUrl
  );
  const hasAccess = isPilotPackProActive(vendor);

  // Boutons d'action affichés sur la fiche (voir lib/button-config.ts).
  const [buttonConfig, setButtonConfig] = useState<string[]>(
    vendor.buttonConfig?.length ? vendor.buttonConfig : DEFAULT_BUTTON_CONFIG
  );

  // Fenêtre Pack Pro (Complément 4), déclenchée par saveInfo quand une
  // option Pro non payée a été essayée.
  const [packProModalOpen, setPackProModalOpen] = useState(false);
  const [triedProOptions, setTriedProOptions] = useState<string[]>([]);
  const [interestSaved, setInterestSaved] = useState(false);

  // Ambiance & Vibe (tags auto-attribués, stockés sur vendors)
  const [vibes, setVibes] = useState<VendorVibes>({
    moods: vendor.moods ?? [],
    energies: vendor.energies ?? [],
    lights: vendor.lights ?? [],
    palettes: vendor.palettes ?? [],
    atmospheres: vendor.atmospheres ?? [],
    music: vendor.music ?? [],
  });
  const totalVibesCount = Object.values(vibes).reduce((s, arr) => s + arr.length, 0);
  // 8 étiquettes maximum au total, tous axes confondus — on ignore le clic
  // plutôt que d'afficher une erreur bloquante (retirer une étiquette
  // existante reste toujours possible).
  const toggleVibe = (axis: keyof VendorVibes, value: string) =>
    setVibes((v) => {
      const already = v[axis].includes(value);
      const total = Object.values(v).reduce((s, arr) => s + arr.length, 0);
      if (!already && total >= MAX_VIBES) return v;
      return {
        ...v,
        [axis]: already
          ? v[axis].filter((x) => x !== value)
          : [...v[axis], value],
      };
    });

  // Formules / tarifs (état optimiste local)
  const [pkgs, setPkgs] = useState<VendorPackage[]>(packages);
  const [newPkg, setNewPkg] = useState({ name: "", price: "", popular: false });
  const [newFeatures, setNewFeatures] = useState<string[]>([]);
  const [featureInput, setFeatureInput] = useState("");
  const [addingPkg, setAddingPkg] = useState(false);

  // Édition d'une formule existante
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({
    name: "",
    price: "",
    popular: false,
  });
  const [editFeatures, setEditFeatures] = useState<string[]>([]);
  const [editFeatureInput, setEditFeatureInput] = useState("");

  // Coordonnées interdites sur la fiche publique (téléphone, email, site,
  // réseaux, IBAN…) : bloqué ici, et de nouveau côté base
  // (supabase/vendor-contact-guard.sql) pour ne pas être contournable.
  const hasContactInfo = (...texts: (string | null | undefined)[]) =>
    texts.some((t) => containsContactInfo(t));

  const withEuro = (raw: string): string | null => {
    const v = raw.trim();
    if (!v) return null;
    return v.includes("€") ? v : `${v}€`;
  };

  const startEdit = (p: VendorPackage) => {
    setEditingId(p.id);
    setEditDraft({
      name: p.name,
      price: (p.price ?? "").replace(/€$/, ""),
      popular: p.popular,
    });
    setEditFeatures(p.features);
    setEditFeatureInput("");
  };

  const saveEdit = async () => {
    if (!editingId || !editDraft.name.trim()) return;
    setError("");
    if (hasContactInfo(editDraft.name, editDraft.price, ...editFeatures)) {
      setError(CONTACT_INFO_FORBIDDEN_MESSAGE);
      return;
    }
    const supabase = createClient();
    const payload = {
      name: editDraft.name.trim(),
      price: withEuro(editDraft.price),
      features: editFeatures,
      popular: editDraft.popular,
    };
    const { error: upErr } = await supabase
      .from("vendor_packages")
      .update(payload)
      .eq("id", editingId);
    if (upErr) {
      setError(upErr.message);
      return;
    }
    setPkgs((p) =>
      p.map((x) => (x.id === editingId ? { ...x, ...payload } : x))
    );
    setEditingId(null);
    router.refresh();
  };

  const addFeature = () => {
    const f = featureInput.trim();
    if (!f) return;
    setNewFeatures((p) => [...p, f]);
    setFeatureInput("");
  };

  // Garantit que la fiche (vendor_profiles) existe avant tout ajout qui la
  // référence (formules, photos). Renvoie un message d'erreur ou null.
  const ensureProfile = async (): Promise<string | null> => {
    if (!info.company.trim()) {
      return "Renseignez le nom de votre activité, puis « Enregistrer », avant d'ajouter une formule ou des photos.";
    }
    if (hasContactInfo(info.company, info.city, info.about)) {
      return CONTACT_INFO_FORBIDDEN_MESSAGE;
    }
    const supabase = createClient();
    const { error: e } = await supabase.from("vendor_profiles").upsert({
      id: vendor.profileId,
      company: info.company.trim(),
      category: info.category || null,
      city: info.city || null,
      about: info.about || null,
      theme_id: themeId,
    });
    if (e) return e.message;
    await ensureVendorSlug(supabase, vendor.profileId, info.company.trim());
    return null;
  };

  // Photo principale (vendors.image)
  const [mainImage, setMainImage] = useState<string | null>(vendor.image);
  const [uploadingMain, setUploadingMain] = useState(false);
  const mainRef = useRef<HTMLInputElement>(null);

  // Book photos
  const [pics, setPics] = useState<VendorPhoto[]>(photos);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const onUploadMain = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMain(true);
    setError("");
    const supabase = createClient();
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${vendor.profileId}/main-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("vendor-photos")
      .upload(path, file, { upsert: true });
    if (upErr) {
      setUploadingMain(false);
      setError(upErr.message);
      return;
    }
    const {
      data: { publicUrl },
    } = supabase.storage.from("vendor-photos").getPublicUrl(path);
    setMainImage(publicUrl);
    setUploadingMain(false);
    if (mainRef.current) mainRef.current.value = "";
  };

  const inputCls =
    "w-full rounded-xl border border-black/10 bg-cream px-4 py-2.5 text-sm text-plum outline-none focus:border-violet";

  // --- Couverture : options Pro essayées sans y avoir droit (Complément 3) ---
  const proOptionsTried = (shape: CoverShape, gradient: CoverGradient): string[] => {
    if (hasAccess) return [];
    const tried: string[] = [];
    const shapeDef = COVER_SHAPES.find((s) => s.id === shape);
    if (shapeDef && !shapeDef.free) {
      tried.push(`la couverture ${shapeDef.label.toLowerCase()}`);
    }
    const gradientDef = COVER_GRADIENTS.find((g) => g.id === gradient);
    if (gradientDef && !gradientDef.free) {
      tried.push(`le dégradé ${gradientDef.label.toLowerCase()}`);
    }
    return tried;
  };

  // --- Enregistrer les infos (crée la fiche si elle n'existe pas encore) ---
  // Intercepte l'enregistrement si une option Pack Pro non payée a été
  // essayée (Complément 3) : la fenêtre Pack Pro (Complément 4) décide alors
  // de la suite, voir handlePackProUpgrade / handleSaveWithoutPro ci-dessous.
  const saveInfo = async () => {
    if (!info.company.trim()) {
      setError("Le nom de votre activité est obligatoire.");
      return;
    }
    if (hasContactInfo(info.company, info.city, info.tagline, info.about, info.priceFrom)) {
      setError(CONTACT_INFO_FORBIDDEN_MESSAGE);
      return;
    }
    const depositTrim = depositPercent.trim();
    if (depositTrim !== "") {
      const n = Number(depositTrim);
      if (!Number.isFinite(n) || n < 0 || n > 50) {
        setError("L'acompte doit être un nombre entre 0 et 50.");
        return;
      }
    }
    setError("");

    const tried = proOptionsTried(coverShape, coverGradient);
    if (tried.length > 0) {
      setTriedProOptions(tried);
      setPackProModalOpen(true);
      return;
    }
    await doSaveInfo(coverShape, coverGradient);
  };

  const handleSaveWithoutPro = async () => {
    setPackProModalOpen(false);
    setCoverShape("droite");
    setCoverGradient("aucun");
    await doSaveInfo("droite", "aucun");
  };

  const handleContinueEditing = () => setPackProModalOpen(false);

  const handlePackProUpgradeInterest = async () => {
    setPackProModalOpen(false);
    const profErr = await ensureProfile();
    if (!profErr) {
      const supabase = createClient();
      await supabase
        .from("vendor_profiles")
        .update({ pack_pro_interest_at: new Date().toISOString() })
        .eq("id", vendor.profileId);
      setInterestSaved(true);
      setTimeout(() => setInterestSaved(false), 5000);
    }
    setCoverShape("droite");
    setCoverGradient("aucun");
    await doSaveInfo("droite", "aucun");
  };

  // Enregistrement effectif — appelé directement (pas d'option Pro essayée)
  // ou après le choix du prestataire dans la fenêtre Pack Pro. shapeToSave /
  // gradientToSave sont toujours "droite"/"aucun" quand hasAccess est faux
  // (déjà revérifié ici, et de nouveau côté base, voir
  // enforce_cover_pro_gate dans supabase/ma-page.sql).
  const doSaveInfo = async (shapeToSave: CoverShape, gradientToSave: CoverGradient) => {
    const depositTrim = depositPercent.trim();
    setSaving(true);
    setError("");
    setSaved(false);
    const supabase = createClient();

    // vendor_profiles : upsert (crée ou met à jour).
    const { error: pErr } = await supabase.from("vendor_profiles").upsert({
      id: vendor.profileId,
      company: info.company.trim(),
      category: info.category || null,
      city: info.city || null,
      about: info.about || null,
      deposit_percent: depositTrim === "" ? null : Number(depositTrim),
      theme_id: themeId,
      cover_shape: hasAccess ? shapeToSave : "droite",
      cover_gradient: hasAccess ? gradientToSave : "aucun",
      cover_is_illustration: coverIsIllustration,
      cover_illustration_url: coverIsIllustration ? illustrationUrl : null,
      button_config: buttonConfig,
      ...(canShowAnciennete ? { afficher_anciennete: afficherAnciennete } : {}),
    });
    if (pErr) {
      setSaving(false);
      setError(pErr.message);
      return;
    }
    setCoverShape(hasAccess ? shapeToSave : "droite");
    setCoverGradient(hasAccess ? gradientToSave : "aucun");
    const newSlug = await ensureVendorSlug(supabase, vendor.profileId, info.company.trim());
    setSlug(newSlug);

    // vendors (fiche annuaire) : met à jour si elle existe, sinon la crée.
    const { data: existing } = await supabase
      .from("vendors")
      .select("id")
      .eq("user_id", vendor.profileId)
      .maybeSingle();

    const vErr = existing
      ? (
          await supabase
            .from("vendors")
            .update({
              name: info.company.trim(),
              category: info.category?.trim() || "Autre",
              city: info.city || null,
              tagline: info.tagline || null,
              price_from: info.priceFrom || null,
              image: mainImage || null,
              moods: vibes.moods,
              energies: vibes.energies,
              lights: vibes.lights,
              palettes: vibes.palettes,
              atmospheres: vibes.atmospheres,
              music_styles: vibes.music,
            })
            .eq("id", (existing as { id: string }).id)
        ).error
      : (
          await supabase.from("vendors").insert({
            name: info.company.trim(),
            category: info.category?.trim() || "Autre",
            city: info.city || null,
            user_id: vendor.profileId,
            tagline: info.tagline || null,
            price_from: info.priceFrom || null,
            image: mainImage || null,
            verified: false,
            moods: vibes.moods,
            energies: vibes.energies,
            lights: vibes.lights,
            palettes: vibes.palettes,
            atmospheres: vibes.atmospheres,
            music_styles: vibes.music,
          })
        ).error;

    setSaving(false);
    if (vErr) {
      setError(vErr.message);
      return;
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
    router.refresh();
  };

  // --- Formules ---
  const addPackage = async () => {
    const name = newPkg.name.trim();
    if (!name) return;
    setError("");
    if (hasContactInfo(name, newPkg.price, ...newFeatures)) {
      setError(CONTACT_INFO_FORBIDDEN_MESSAGE);
      return;
    }
    setAddingPkg(true);
    const profErr = await ensureProfile();
    if (profErr) {
      setAddingPkg(false);
      setError(profErr);
      return;
    }
    const supabase = createClient();
    const position = pkgs.length;
    // Ajoute automatiquement « € » si l'utilisateur n'en a pas mis.
    const price = withEuro(newPkg.price);
    const { data, error: insErr } = await supabase
      .from("vendor_packages")
      .insert({
        vendor_id: vendor.profileId,
        name,
        price,
        features: newFeatures,
        popular: newPkg.popular,
        position,
      })
      .select("id, vendor_id, name, price, features, popular, position")
      .single();
    setAddingPkg(false);
    if (insErr || !data) {
      setError(insErr?.message ?? "Erreur lors de l'ajout.");
      return;
    }
    setPkgs((p) => [...p, data as VendorPackage]);
    setNewPkg({ name: "", price: "", popular: false });
    setNewFeatures([]);
    setFeatureInput("");
    setAddPkgFormOpen(false);
    router.refresh();
  };

  const deletePackage = async (id: string) => {
    setError("");
    const prev = pkgs;
    setPkgs((p) => p.filter((x) => x.id !== id));
    const supabase = createClient();
    const { error: delErr } = await supabase
      .from("vendor_packages")
      .delete()
      .eq("id", id);
    if (delErr) {
      setPkgs(prev);
      setError(delErr.message);
      return;
    }
    router.refresh();
  };

  // --- Book photos ---
  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploading(true);
    setError("");
    // Garantit que la fiche vendor_profiles existe (FK de vendor_photos) : sinon
    // un nouveau prestataire aurait un objet uploadé + un INSERT en échec (23503).
    const profErr = await ensureProfile();
    if (profErr) {
      setUploading(false);
      setError(profErr);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    const supabase = createClient();

    // Limite de la formule gratuite (jamais pour un membre fondateur, ni
    // pendant un Pack Pro pilote actif) — revérifiée côté base de toute
    // façon (trigger enforce_photo_limit), ceci n'est qu'un message clair
    // côté interface avant d'aller plus loin.
    let count = pics.length;
    const canUpload = () => canUploadMorePhotos(vendor, count, freeTierPhotoLimit);

    for (const file of files) {
      if (!canUpload()) {
        setError(
          `Limite de ${freeTierPhotoLimit} photos atteinte pour la formule gratuite. Passez au Pack Pro pour un book illimité.`
        );
        break;
      }
      if (file.type.startsWith("video/")) {
        try {
          const meta = await readVideoMeta(file);
          if (meta.duration > BOOK_VIDEO_MAX_SECONDS) {
            setError(
              `Vidéo trop longue (max ${Math.round(BOOK_VIDEO_MAX_SECONDS / 60)} minutes pour le moment).`
            );
            continue;
          }
          if (Math.min(meta.width, meta.height) > BOOK_VIDEO_MAX_SHORT_SIDE) {
            setError(
              `Résolution trop élevée (max ${BOOK_VIDEO_MAX_SHORT_SIDE}p pour le moment).`
            );
            continue;
          }
        } catch (e) {
          setError(e instanceof Error ? e.message : "Vidéo illisible.");
          continue;
        }
      }
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${vendor.profileId}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("vendor-photos")
        .upload(path, file, { upsert: true });
      if (upErr) {
        setError(upErr.message);
        continue;
      }
      const {
        data: { publicUrl },
      } = supabase.storage.from("vendor-photos").getPublicUrl(path);

      const { data, error: insErr } = await supabase
        .from("vendor_photos")
        .insert({
          vendor_id: vendor.profileId,
          url: publicUrl,
          position: pics.length,
        })
        .select("id, vendor_id, url, position")
        .single();
      if (insErr || !data) {
        setError(insErr?.message ?? "Erreur lors de l'enregistrement.");
        continue;
      }
      setPics((p) => [...p, data as VendorPhoto]);
      count += 1;
    }

    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    router.refresh();
  };

  // Extrait le chemin storage à partir d'une URL publique du bucket vendor-photos.
  const storagePath = (url: string): string | null => {
    const marker = "/vendor-photos/";
    const i = url.indexOf(marker);
    return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
  };

  const deletePhoto = async (id: string) => {
    setError("");
    const prev = pics;
    const target = pics.find((x) => x.id === id);
    setPics((p) => p.filter((x) => x.id !== id));
    const supabase = createClient();
    const { error: delErr } = await supabase
      .from("vendor_photos")
      .delete()
      .eq("id", id);
    if (delErr) {
      setPics(prev);
      setError(delErr.message);
      return;
    }
    // RGPD : on retire aussi l'objet du bucket (sinon l'URL publique reste servie).
    const path = target ? storagePath(target.url) : null;
    if (path) {
      await supabase.storage.from("vendor-photos").remove([path]);
    }
    router.refresh();
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-plum">
            Ma page
          </h1>
          {vendor.verified && (
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-violet">
              <BadgeCheck size={15} />
              Vérifié par Misstice
            </p>
          )}
          {vendor.foundingMember ? (
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-gold-dark">
              <Sparkles size={15} />
              Membre fondateur — book de photos illimité, pour toujours
            </p>
          ) : (
            isPilotPackProActive(vendor) && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-gold-dark">
                <Sparkles size={15} />
                Pack Pro gratuit (programme pilote) jusqu&apos;au{" "}
                {new Date(`${vendor.pilotPackProUntil}T00:00:00`).toLocaleDateString(
                  "fr-FR",
                  { day: "numeric", month: "long", year: "numeric" }
                )}
              </p>
            )
          )}
        </div>
        {vendor.vendorId && (
          <a
            href={`/prestataires/${vendor.vendorId}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-plum hover:border-violet/40"
          >
            <ExternalLink size={15} />
            Voir ma fiche publique
          </a>
        )}
      </div>

      {error && (
        <p className="mt-4 rounded-2xl bg-garnet-soft px-4 py-3 text-sm font-medium text-garnet">
          {error}
        </p>
      )}
      {interestSaved && (
        <p className="mt-4 rounded-2xl bg-emerald-soft px-4 py-3 text-sm font-medium text-emerald">
          Merci&nbsp;! On te recontacte dès que le Pack Pro est disponible.
        </p>
      )}

      {/* Édition mobile "sur la fiche" (Complément 5) — masquée sur ordinateur
          (seul l'éditeur classique ci-dessous y est utilisé) et quand le
          prestataire est passé en vue classique (formules/book). */}
      <div className={mobileMode === "wysiwyg" ? "lg:hidden" : "hidden"}>
        {(() => {
          const wysiwygTheme = getTheme(themeId);
          const coverUrl = coverIsIllustration ? illustrationUrl : mainImage;
          return (
            <>
              <div className="relative mt-6 overflow-hidden rounded-3xl border border-black/5 pb-24">
                <div className="relative">
                  <CoverBanner
                    imageUrl={coverUrl}
                    isIllustration={coverIsIllustration}
                    shape={coverShape}
                    gradient={coverGradient}
                    groundColor={wysiwygTheme.colors.ground}
                    heightClassName="h-36"
                  />
                  <ProPreviewWatermark
                    active={!hasAccess && (coverShape !== "droite" || coverGradient !== "aucun")}
                  />
                  <PencilTag
                    label="Couverture"
                    onClick={() => setMobileSheet("couverture")}
                    className="absolute right-3 top-3 z-20"
                  />
                </div>

                <div className="relative px-5 pb-5" style={{ background: wysiwygTheme.colors.ground }}>
                  <div className="relative -mt-9 inline-block">
                    {mainImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={mainImage}
                        alt=""
                        className="h-16 w-16 rounded-2xl border-2 object-cover shadow-sm"
                        style={{ borderColor: wysiwygTheme.colors.ground }}
                      />
                    ) : (
                      <div
                        className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 font-display text-xl font-semibold shadow-sm"
                        style={{ borderColor: wysiwygTheme.colors.ground, background: wysiwygTheme.colors.surface, color: wysiwygTheme.colors.heading }}
                      >
                        {(info.company.trim()[0] || "P").toUpperCase()}
                      </div>
                    )}
                    <PencilTag
                      label="Photo de profil"
                      onClick={() => setMobileSheet("photo")}
                      className="absolute -bottom-1 -right-1 h-6 w-6"
                    />
                  </div>

                  <div className="relative mt-3 pr-9">
                    <p className="truncate font-display text-xl font-semibold" style={{ color: wysiwygTheme.colors.heading }}>
                      {info.company.trim() || "Votre activité"}
                    </p>
                    <p className="mt-0.5 truncate text-sm" style={{ color: wysiwygTheme.colors.muted }}>
                      {info.tagline.trim() || "Votre accroche"}
                    </p>
                    <PencilTag
                      label="Nom et accroche"
                      onClick={() => setMobileSheet("nom")}
                      className="absolute right-0 top-0"
                    />
                  </div>

                  {vendor.verified && (
                    <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-violet-soft px-2.5 py-1 text-xs font-medium text-violet">
                      <BadgeCheck size={13} />
                      Vérifié par Misstice
                    </span>
                  )}

                  <div className="relative mt-4 pr-9">
                    <p className="text-sm leading-relaxed" style={{ color: wysiwygTheme.colors.text }}>
                      {info.about.trim() || "Ajoutez une présentation pour vous démarquer."}
                    </p>
                    <PencilTag
                      label="Présentation"
                      onClick={() => setMobileSheet("presentation")}
                      className="absolute right-0 top-0"
                    />
                  </div>

                  <div
                    className="relative mt-4 rounded-2xl p-3.5 pr-11"
                    style={{ background: wysiwygTheme.colors.surface }}
                  >
                    <p className="text-sm font-semibold" style={{ color: wysiwygTheme.colors.surfaceText }}>
                      Formules &amp; tarifs
                    </p>
                    <p className="mt-0.5 text-xs" style={{ color: wysiwygTheme.colors.muted }}>
                      {pkgs.length > 0 ? `${pkgs.length} formule${pkgs.length > 1 ? "s" : ""}` : "Aucune formule pour le moment"}
                    </p>
                    <PencilTag
                      label="Formules et tarifs"
                      onClick={() => {
                        setActiveTab("infos");
                        setMobileMode("classic");
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2"
                    />
                  </div>

                  <div
                    className="relative mt-3 rounded-2xl p-3.5 pr-11"
                    style={{ background: wysiwygTheme.colors.surface }}
                  >
                    <p className="text-sm font-semibold" style={{ color: wysiwygTheme.colors.surfaceText }}>
                      Mon book
                    </p>
                    <p className="mt-0.5 text-xs" style={{ color: wysiwygTheme.colors.muted }}>
                      {pics.length > 0 ? `${pics.length} photo${pics.length > 1 ? "s" : ""}` : "Aucune photo pour le moment"}
                    </p>
                    <PencilTag
                      label="Galerie"
                      onClick={() => {
                        setActiveTab("infos");
                        setMobileMode("classic");
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2"
                    />
                  </div>

                  <div className="relative mt-4 pr-9">
                    <div className="h-11 rounded-2xl" style={{ background: wysiwygTheme.colors.buttonBg }} />
                    <PencilTag
                      label="Boutons d'action"
                      onClick={() => setMobileSheet("boutons")}
                      className="absolute right-0 top-1/2 -translate-y-1/2"
                    />
                  </div>
                </div>
              </div>

              {/* Boutons flottants Apparence / Partager */}
              <div className="fixed bottom-24 right-4 z-[80] flex flex-col items-end gap-2">
                <button
                  type="button"
                  onClick={() => setMobileSheet("apparence")}
                  className="rounded-full bg-plum px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
                >
                  Apparence
                </button>
                <button
                  type="button"
                  onClick={() => setMobileSheet("partager")}
                  className="rounded-full border border-black/10 bg-white px-4 py-2.5 text-xs font-semibold text-plum shadow-lg"
                >
                  Partager
                </button>
              </div>

              {/* Barre "Enregistrer" fixe */}
              <div className="fixed inset-x-0 bottom-0 z-[75] border-t border-black/5 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                {error && (
                  <p className="mb-2 text-center text-xs font-medium text-garnet">{error}</p>
                )}
                <button
                  type="button"
                  onClick={saveInfo}
                  disabled={saving}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-violet py-3 text-sm font-semibold text-white disabled:opacity-60"
                >
                  <Check size={16} />
                  {saving ? "Enregistrement…" : saved ? "Modifications enregistrées" : "Enregistrer"}
                </button>
              </div>

              <BottomSheet
                open={mobileSheet === "couverture"}
                title="Couverture"
                onClose={() => setMobileSheet(null)}
              >
                <CoverPicker
                  hasAccess={hasAccess}
                  mainImage={mainImage}
                  categoryPhotos={categoryIllustrationPhotos}
                  coverIsIllustration={coverIsIllustration}
                  illustrationUrl={illustrationUrl}
                  shape={coverShape}
                  gradient={coverGradient}
                  onChangeCoverSource={(isIllustration, url) => {
                    setCoverIsIllustration(isIllustration);
                    setIllustrationUrl(url);
                  }}
                  onChangeShape={setCoverShape}
                  onChangeGradient={setCoverGradient}
                />
              </BottomSheet>

              <BottomSheet
                open={mobileSheet === "photo"}
                title="Photo de profil"
                onClose={() => setMobileSheet(null)}
              >
                <div className="flex items-center gap-4">
                  {mainImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mainImage} alt="" className="h-16 w-16 rounded-2xl object-cover" />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-soft font-display text-xl font-semibold text-violet">
                      {(info.company.trim()[0] || "P").toUpperCase()}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => mainRef.current?.click()}
                    disabled={uploadingMain}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 px-3 py-2 text-sm font-semibold text-plum disabled:opacity-60"
                  >
                    <Upload size={15} />
                    {uploadingMain ? "Envoi…" : "Changer la photo"}
                  </button>
                </div>
              </BottomSheet>

              <BottomSheet
                open={mobileSheet === "nom"}
                title="Nom et accroche"
                onClose={() => setMobileSheet(null)}
              >
                <div className="space-y-3">
                  <div>
                    <label className="text-sm font-medium text-plum">Nom</label>
                    <input
                      value={info.company}
                      onChange={(e) => setInfo({ ...info, company: e.target.value })}
                      className={`mt-1.5 ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-plum">Accroche</label>
                    <input
                      value={info.tagline}
                      onChange={(e) => setInfo({ ...info, tagline: e.target.value })}
                      placeholder="ex. Reportage doux et lumineux"
                      className={`mt-1.5 ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-plum">Catégorie</label>
                    <div className="mt-1.5">
                      <CategorySelect
                        value={info.category}
                        onChange={(v) => setInfo({ ...info, category: v })}
                        options={categories}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-plum">Ville</label>
                    <input
                      value={info.city}
                      onChange={(e) => setInfo({ ...info, city: e.target.value })}
                      className={`mt-1.5 ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-plum">À partir de</label>
                    <input
                      value={info.priceFrom}
                      onChange={(e) => setInfo({ ...info, priceFrom: e.target.value })}
                      placeholder="ex. dès 800 €"
                      className={`mt-1.5 ${inputCls}`}
                    />
                  </div>
                </div>
              </BottomSheet>

              <BottomSheet
                open={mobileSheet === "presentation"}
                title="Présentation"
                onClose={() => setMobileSheet(null)}
              >
                <label className="text-sm font-medium text-plum">À propos</label>
                <textarea
                  rows={5}
                  value={info.about}
                  onChange={(e) => setInfo({ ...info, about: e.target.value })}
                  className={`mt-1.5 ${inputCls}`}
                />
              </BottomSheet>

              <BottomSheet
                open={mobileSheet === "apparence"}
                title="Apparence — Thème"
                onClose={() => setMobileSheet(null)}
              >
                <ThemePicker value={themeId} onChange={setThemeId} />
              </BottomSheet>

              <BottomSheet
                open={mobileSheet === "boutons"}
                title="Boutons d'action"
                onClose={() => setMobileSheet(null)}
              >
                <ButtonsPicker
                  buttonConfig={buttonConfig}
                  onToggle={(id) => setButtonConfig((p) => toggleOptionalButton(p, id))}
                />
              </BottomSheet>

              <BottomSheet
                open={mobileSheet === "partager"}
                title="Partager"
                onClose={() => setMobileSheet(null)}
              >
                <SharePanel
                  vendorId={vendor.vendorId}
                  slug={slug}
                  company={info.company || vendor.company}
                  category={info.category || vendor.category || ""}
                  city={info.city || vendor.city || ""}
                  verified={vendor.verified}
                />
              </BottomSheet>
            </>
          );
        })()}
      </div>

      <div className="mt-6 flex flex-col gap-8 lg:flex-row lg:items-start">
        <div className={mobileMode === "classic" ? "min-w-0 flex-1" : "hidden min-w-0 flex-1 lg:block"}>
          {mobileMode === "classic" && (
            <button
              type="button"
              onClick={() => setMobileMode("wysiwyg")}
              className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-violet lg:hidden"
            >
              <Eye size={15} />
              Revenir à l&apos;aperçu de ma fiche
            </button>
          )}
          {/* Onglets Ma page */}
          <div className="flex gap-1 overflow-x-auto rounded-2xl bg-cream p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  activeTab === t.id
                    ? "bg-white text-plum shadow-sm"
                    : "text-slate hover:text-plum"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

      {/* Infos */}
      <section className={`mt-5 rounded-3xl border border-black/5 bg-white p-6 ${activeTab === "infos" ? "" : "hidden"}`}>
        <button
          type="button"
          onClick={() => setOpenBlock("informations")}
          className="flex w-full items-center justify-between gap-2 text-left lg:cursor-pointer"
        >
          <h2 className="font-display text-lg font-semibold text-plum">
            Informations
          </h2>
          <ChevronDown
            size={18}
            className={`hidden shrink-0 text-slate transition-transform lg:block ${openBlock === "informations" ? "rotate-180" : ""}`}
          />
        </button>

        <div className={blockBodyCls("informations")}>
        {/* Photo principale */}
        <div className="mt-4 flex items-center gap-4">
          {mainImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={mainImage}
              alt="Photo principale"
              className="h-20 w-20 shrink-0 rounded-2xl object-cover"
            />
          ) : (
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-violet-soft font-display text-2xl font-semibold text-violet">
              {(info.company.trim()[0] || "P").toUpperCase()}
            </div>
          )}
          <div>
            <button
              type="button"
              onClick={() => mainRef.current?.click()}
              disabled={uploadingMain}
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 px-3 py-2 text-sm font-semibold text-plum hover:border-violet/40 disabled:opacity-60"
            >
              <Upload size={15} />
              {uploadingMain ? "Envoi…" : "Changer la photo"}
            </button>
            <p className="mt-1 text-xs text-slate">
              Elle apparaît sur votre fiche et dans l&apos;annuaire.
            </p>
          </div>
          <input
            ref={mainRef}
            type="file"
            accept="image/*"
            onChange={onUploadMain}
            className="hidden"
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="text-sm font-medium text-plum">Nom</label>
            <input
              value={info.company}
              onChange={(e) => setInfo({ ...info, company: e.target.value })}
              className={`mt-1.5 ${inputCls}`}
            />
          </div>
          <div>
            <label className="text-sm font-medium text-plum">Catégorie</label>
            <div className="mt-1.5">
              <CategorySelect
                value={info.category}
                onChange={(v) => setInfo({ ...info, category: v })}
                options={categories}
              />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-plum">Ville</label>
            <input
              value={info.city}
              onChange={(e) => setInfo({ ...info, city: e.target.value })}
              className={`mt-1.5 ${inputCls}`}
            />
          </div>
        </div>
        <div className="mt-4">
          <label className="text-sm font-medium text-plum">
            Acompte demandé à la réservation (0 à 50 %)
          </label>
          <input
            type="number"
            min={0}
            max={50}
            value={depositPercent}
            onChange={(e) => setDepositPercent(e.target.value)}
            placeholder={`Défaut de votre catégorie : ${categoryDefaultDeposit}%`}
            className={`mt-1.5 ${inputCls} sm:w-56`}
          />
          <p className="mt-1 text-xs text-slate">
            Laissez vide pour suivre le défaut de votre catégorie (
            {categoryDefaultDeposit}% actuellement). Réglable aussi au cas
            par cas sur chaque devis.
          </p>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-sm font-medium text-plum">Accroche</label>
            <input
              value={info.tagline}
              onChange={(e) => setInfo({ ...info, tagline: e.target.value })}
              placeholder="ex. Reportage doux et lumineux"
              className={`mt-1.5 ${inputCls}`}
            />
          </div>
          <div>
            <label className="text-sm font-medium text-plum">À partir de</label>
            <input
              value={info.priceFrom}
              onChange={(e) => setInfo({ ...info, priceFrom: e.target.value })}
              placeholder="ex. dès 800 €"
              className={`mt-1.5 ${inputCls}`}
            />
          </div>
        </div>
        <div className="mt-4">
          <label className="text-sm font-medium text-plum">À propos</label>
          <textarea
            rows={3}
            value={info.about}
            onChange={(e) => setInfo({ ...info, about: e.target.value })}
            className={`mt-1.5 ${inputCls}`}
          />
        </div>
        </div>
      </section>

      {/* Apparence : thème + couverture */}
      <section className={`mt-5 rounded-3xl border border-black/5 bg-white p-6 ${activeTab === "apparence" ? "" : "hidden"}`}>
        <h2 className="font-display text-lg font-semibold text-plum">
          Thème de ma fiche
        </h2>
        <p className="mt-1 text-sm text-slate">
          Choisissez l&apos;apparence de votre fiche publique. La zone de
          confiance (badge Vérifié, avis, paiement sécurisé) reste toujours
          identique, quel que soit le thème. Sans choix de votre part, le
          thème « Signature » s&apos;applique par défaut.
        </p>
        <div className="mt-4">
          <ThemePicker value={themeId} onChange={setThemeId} />
        </div>

        <h2 className="mt-8 font-display text-lg font-semibold text-plum">
          Couverture
        </h2>
        <p className="mt-1 text-sm text-slate">
          La forme courbe/vague/arche et le dégradé font partie du Pack Pro —
          vous pouvez les essayer ici, l&apos;enregistrement vous proposera de
          passer au Pack Pro le cas échéant.
        </p>
        <div className="mt-4">
          <CoverPicker
            hasAccess={hasAccess}
            mainImage={mainImage}
            categoryPhotos={categoryIllustrationPhotos}
            coverIsIllustration={coverIsIllustration}
            illustrationUrl={illustrationUrl}
            shape={coverShape}
            gradient={coverGradient}
            onChangeCoverSource={(isIllustration, url) => {
              setCoverIsIllustration(isIllustration);
              setIllustrationUrl(url);
            }}
            onChangeShape={setCoverShape}
            onChangeGradient={setCoverGradient}
          />
        </div>
      </section>

      {/* Boutons affichés sur la fiche */}
      <section className={`mt-5 rounded-3xl border border-black/5 bg-white p-6 ${activeTab === "boutons" ? "" : "hidden"}`}>
        <h2 className="font-display text-lg font-semibold text-plum">
          Boutons affichés sur ma fiche
        </h2>
        <p className="mt-1 text-sm text-slate">
          Choisissez les boutons secondaires visibles sous vos deux actions
          principales.
        </p>
        <div className="mt-4">
          <ButtonsPicker
            buttonConfig={buttonConfig}
            onToggle={(id) => setButtonConfig((p) => toggleOptionalButton(p, id))}
          />
        </div>
      </section>

      <div className={activeTab === "partager" ? "" : "hidden"}>
        <SharePanel
          vendorId={vendor.vendorId}
          slug={slug}
          company={info.company || vendor.company}
          category={info.category || vendor.category || ""}
          city={info.city || vendor.city || ""}
          verified={vendor.verified}
        />
      </div>

      {canShowAnciennete && (
        <section className={`mt-5 rounded-3xl border border-black/5 bg-white p-6 ${activeTab === "infos" ? "" : "hidden"}`}>
          <h2 className="font-display text-lg font-semibold text-plum">Ancienneté de l&apos;entreprise</h2>
          <p className="mt-1 text-sm text-slate">
            D&apos;après le répertoire officiel des entreprises (Sirene), votre entreprise a été créée en{" "}
            {new Date(vendor.dateCreation as string).getFullYear()}. Vous choisissez si cette information
            apparaît sur votre fiche publique.
          </p>
          <label className="mt-4 flex items-start gap-3 text-sm text-plum">
            <input
              type="checkbox"
              checked={afficherAnciennete}
              onChange={(e) => setAfficherAnciennete(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-violet"
            />
            Afficher « Entreprise créée en {new Date(vendor.dateCreation as string).getFullYear()} » sur ma fiche
          </label>
        </section>
      )}

      {/* Ambiance & Vibe */}
      <section className={`mt-5 rounded-3xl border border-black/5 bg-white p-6 ${activeTab === "infos" ? "" : "hidden"}`}>
        <button
          type="button"
          onClick={() => setOpenBlock("ambiance")}
          className="flex w-full items-center justify-between gap-2 text-left lg:cursor-pointer"
        >
          <h2 className="font-display text-lg font-semibold text-plum">
            Ambiance &amp; Vibe
          </h2>
          <ChevronDown
            size={18}
            className={`hidden shrink-0 text-slate transition-transform lg:block ${openBlock === "ambiance" ? "rotate-180" : ""}`}
          />
        </button>

        <div className={blockBodyCls("ambiance")}>
        <p className="mt-1 text-sm text-slate">
          Choisissez les tags qui décrivent votre univers ({MAX_VIBES}
          {" "}maximum). Ils s&apos;affichent en badges sur votre fiche.
        </p>

        {/* Étiquettes choisies uniquement */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {VIBE_GROUPS.flatMap((g) =>
            vibes[g.axis].map((o) => (
              <span
                key={`${g.axis}-${o}`}
                className="inline-flex items-center gap-1 rounded-full bg-violet px-2.5 py-1 text-xs font-medium text-white"
              >
                {o}
                <button
                  type="button"
                  aria-label={`Retirer ${o}`}
                  onClick={() => toggleVibe(g.axis, o)}
                  className="text-white/70 hover:text-white"
                >
                  <X size={11} />
                </button>
              </span>
            ))
          )}
          {totalVibesCount === 0 && (
            <p className="text-sm text-slate">Aucune étiquette choisie.</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setVibePickerOpen((v) => !v)}
          disabled={totalVibesCount >= MAX_VIBES && !vibePickerOpen}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-dashed border-violet/40 px-3 py-1.5 text-xs font-semibold text-violet disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus size={13} />
          {totalVibesCount >= MAX_VIBES
            ? `${MAX_VIBES}/${MAX_VIBES} maximum`
            : vibePickerOpen
            ? "Fermer"
            : "Ajouter"}
        </button>

        {vibePickerOpen && (
          <div className="mt-3 rounded-2xl bg-cream p-4">
            <div className="flex flex-wrap gap-1.5">
              {VIBE_GROUPS.map((g) => (
                <button
                  key={g.axis}
                  type="button"
                  onClick={() => setVibePickerAxis(g.axis)}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                    vibePickerAxis === g.axis
                      ? "bg-plum text-white"
                      : "bg-white text-slate hover:text-plum"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {VIBE_GROUPS.find((g) => g.axis === vibePickerAxis)?.options.map((o) => {
                const on = vibes[vibePickerAxis].includes(o);
                const disabled = !on && totalVibesCount >= MAX_VIBES;
                return (
                  <button
                    key={o}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleVibe(vibePickerAxis, o)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      on
                        ? "bg-violet text-white"
                        : "bg-white text-slate hover:text-plum"
                    }`}
                  >
                    {o}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <p className="mt-4 text-xs text-slate">
          Pensez à cliquer sur «&nbsp;Enregistrer les modifications&nbsp;» en bas
          de page.
        </p>
        </div>
      </section>

      {/* Services & tarifs */}
      <section className={`mt-5 rounded-3xl border border-black/5 bg-white p-6 ${activeTab === "infos" ? "" : "hidden"}`}>
        <button
          type="button"
          onClick={() => setOpenBlock("services")}
          className="flex w-full items-center justify-between gap-2 text-left lg:cursor-pointer"
        >
          <h2 className="font-display text-lg font-semibold text-plum">
            Services &amp; tarifs
          </h2>
          <ChevronDown
            size={18}
            className={`hidden shrink-0 text-slate transition-transform lg:block ${openBlock === "services" ? "rotate-180" : ""}`}
          />
        </button>

        <div className={blockBodyCls("services")}>
        {/* Formules existantes */}
        <div className="mt-4 space-y-2">
          {pkgs.map((p) =>
            editingId === p.id ? (
              /* --- Mode édition --- */
              <div
                key={p.id}
                className="rounded-2xl border border-violet bg-cream p-4"
              >
                <input
                  value={editDraft.name}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, name: e.target.value })
                  }
                  placeholder="Nom"
                  className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm font-semibold text-plum outline-none focus:border-violet"
                />
                <div className="relative mt-2">
                  <input
                    value={editDraft.price}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, price: e.target.value })
                    }
                    placeholder="Tarif"
                    className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 pr-7 text-sm text-plum outline-none focus:border-violet"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-slate">
                    €
                  </span>
                </div>

                {/* Prestations */}
                <ul className="mt-2 space-y-1">
                  {editFeatures.map((f, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between gap-2 text-sm text-plum"
                    >
                      <span className="flex items-start gap-1.5">
                        <Check
                          size={13}
                          className="mt-0.5 shrink-0 text-emerald"
                        />
                        {f}
                      </span>
                      <button
                        type="button"
                        aria-label="Retirer"
                        onClick={() =>
                          setEditFeatures((prev) =>
                            prev.filter((_, j) => j !== i)
                          )
                        }
                        className="text-slate hover:text-garnet"
                      >
                        <X size={13} />
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex gap-1.5">
                  <input
                    value={editFeatureInput}
                    onChange={(e) => setEditFeatureInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const f = editFeatureInput.trim();
                        if (f) {
                          setEditFeatures((prev) => [...prev, f]);
                          setEditFeatureInput("");
                        }
                      }
                    }}
                    placeholder="Ajouter une prestation"
                    className="w-full flex-1 rounded-lg border border-black/10 bg-white px-3 py-1.5 text-sm text-plum outline-none focus:border-violet"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const f = editFeatureInput.trim();
                      if (f) {
                        setEditFeatures((prev) => [...prev, f]);
                        setEditFeatureInput("");
                      }
                    }}
                    className="shrink-0 rounded-lg border border-black/10 bg-white px-2 text-sm text-plum hover:border-violet/40"
                  >
                    <Plus size={14} />
                  </button>
                </div>

                <label className="mt-2 inline-flex items-center gap-2 text-sm text-plum">
                  <input
                    type="checkbox"
                    checked={editDraft.popular}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, popular: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-black/20 accent-violet"
                  />
                  «&nbsp;Le plus demandé&nbsp;»
                </label>

                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={saveEdit}
                    disabled={!editDraft.name.trim()}
                    className="flex-1 rounded-lg bg-violet py-2 text-sm font-semibold text-white hover:bg-violet-dark disabled:opacity-50"
                  >
                    Enregistrer
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded-lg border border-black/10 px-3 py-2 text-sm font-semibold text-plum hover:bg-white"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              /* --- Affichage compact (nom + prix sur une ligne) --- */
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-black/10 px-4 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <span className="truncate font-medium text-plum">
                    {p.name}
                  </span>
                  {p.popular && (
                    <span className="ml-2 rounded-full bg-violet-soft px-2 py-0.5 text-[11px] font-semibold text-violet">
                      Le plus demandé
                    </span>
                  )}
                </div>
                {p.price && (
                  <span className="shrink-0 text-sm font-semibold text-violet">
                    {p.price}
                  </span>
                )}
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    aria-label="Modifier la formule"
                    onClick={() => startEdit(p)}
                    className="text-slate hover:text-violet"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Supprimer la formule"
                    onClick={() => deletePackage(p.id)}
                    className="text-slate hover:text-garnet"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>
            )
          )}
          {pkgs.length === 0 && (
            <p className="text-sm text-slate">
              Aucune formule pour le moment. Ajoutez-en une ci-dessous.
            </p>
          )}
        </div>

        {/* Ajout d'une formule — masqué tant qu'on ne clique pas dessus. */}
        {!addPkgFormOpen ? (
          <button
            type="button"
            onClick={() => setAddPkgFormOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-dashed border-violet/40 px-3 py-1.5 text-xs font-semibold text-violet"
          >
            <Plus size={13} />
            Ajouter une formule
          </button>
        ) : (
        <div className="mt-4 rounded-2xl bg-cream p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-plum">Ajouter une formule</p>
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => setAddPkgFormOpen(false)}
              className="text-slate hover:text-plum"
            >
              <X size={15} />
            </button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <input
              value={newPkg.name}
              onChange={(e) => setNewPkg({ ...newPkg, name: e.target.value })}
              placeholder="Nom (ex. Repas assis)"
              className="w-full rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm text-plum outline-none focus:border-violet"
            />
            <div className="relative">
              <input
                value={newPkg.price}
                onChange={(e) => setNewPkg({ ...newPkg, price: e.target.value })}
                placeholder="Tarif (ex. 55)"
                className="w-full rounded-xl border border-black/10 bg-white px-4 py-2.5 pr-8 text-sm text-plum outline-none focus:border-violet"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate">
                €
              </span>
            </div>
          </div>

          {/* Prestations (puces) */}
          <div className="mt-3 flex gap-2">
            <input
              value={featureInput}
              onChange={(e) => setFeatureInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addFeature();
                }
              }}
              placeholder="Ajouter une prestation (ex. Service inclus)"
              className="w-full flex-1 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm text-plum outline-none focus:border-violet"
            />
            <button
              type="button"
              onClick={addFeature}
              className="shrink-0 rounded-xl border border-black/10 bg-white px-3 text-sm font-semibold text-plum hover:border-violet/40"
            >
              + Prestation
            </button>
          </div>
          {newFeatures.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {newFeatures.map((f, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs text-plum"
                >
                  {f}
                  <button
                    type="button"
                    aria-label="Retirer"
                    onClick={() =>
                      setNewFeatures((p) => p.filter((_, j) => j !== i))
                    }
                    className="text-slate hover:text-garnet"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="mt-3 flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-sm text-plum">
              <input
                type="checkbox"
                checked={newPkg.popular}
                onChange={(e) =>
                  setNewPkg({ ...newPkg, popular: e.target.checked })
                }
                className="h-4 w-4 rounded border-black/20 accent-violet"
              />
              «&nbsp;Le plus demandé&nbsp;»
            </label>
            <button
              type="button"
              onClick={addPackage}
              disabled={addingPkg || !newPkg.name.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-dark disabled:opacity-50"
            >
              <Plus size={15} />
              Ajouter la formule
            </button>
          </div>
        </div>
        )}
        </div>
      </section>

      {/* Book */}
      <section className={`mt-5 rounded-3xl border border-black/5 bg-white p-6 ${activeTab === "infos" ? "" : "hidden"}`}>
        <button
          type="button"
          onClick={() => setOpenBlock("book")}
          className="flex w-full items-center justify-between gap-2 text-left lg:cursor-pointer"
        >
          <h2 className="font-display text-lg font-semibold text-plum">
            Mon book
          </h2>
          <ChevronDown
            size={18}
            className={`hidden shrink-0 text-slate transition-transform lg:block ${openBlock === "book" ? "rotate-180" : ""}`}
          />
        </button>

        <div className={blockBodyCls("book")}>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={onUpload}
          className="hidden"
        />
        <p className="mt-1 text-xs text-slate">
          Vidéos acceptées pour le moment : {BOOK_VIDEO_MAX_SHORT_SIDE}p max,{" "}
          {Math.round(BOOK_VIDEO_MAX_SECONDS / 60)} minutes max.
          {!vendor.foundingMember && !isPilotPackProActive(vendor) && (
            <>
              {" "}
              Formule gratuite : {pics.length}/{freeTierPhotoLimit} photos
              utilisées.
            </>
          )}
        </p>
        <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {pics.map((photo, i) => (
            <div key={photo.id} className="group relative">
              {isVideoUrl(photo.url) ? (
                <video
                  src={photo.url}
                  controls
                  playsInline
                  className="aspect-[4/3] w-full rounded-2xl bg-plum/5 object-cover"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photo.url}
                  alt={`Réalisation ${i + 1}`}
                  className="aspect-[4/3] w-full rounded-2xl object-cover"
                />
              )}
              <button
                aria-label="Supprimer la photo"
                onClick={() => deletePhoto(photo.id)}
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-plum/70 text-white opacity-0 transition group-hover:opacity-100"
              >
                <X size={16} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading || !canUploadMorePhotos(vendor, pics.length, freeTierPhotoLimit)}
            aria-label="Ajouter des photos ou vidéos"
            className="flex aspect-[4/3] w-full items-center justify-center rounded-2xl border border-dashed border-violet/40 text-violet hover:bg-violet-soft disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? (
              <span className="text-xs font-semibold">Envoi…</span>
            ) : (
              <Plus size={22} />
            )}
          </button>
        </div>
        </div>
      </section>

          {error && <p className="mt-4 text-right text-sm text-garnet">{error}</p>}

          {/* Save */}
          <div className="mt-6 flex justify-end">
            <button
              onClick={saveInfo}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-2xl bg-violet px-6 py-3 text-sm font-semibold text-white hover:bg-violet-dark disabled:opacity-60"
            >
              <Check size={17} />
              {saving
                ? "Enregistrement…"
                : saved
                ? "Modifications enregistrées"
                : "Enregistrer les modifications"}
            </button>
          </div>
        </div>

        <div className="hidden w-[280px] shrink-0 lg:block">
          <MobilePreview
            company={info.company}
            themeId={themeId}
            mainImage={mainImage}
            coverIsIllustration={coverIsIllustration}
            illustrationUrl={illustrationUrl}
            shape={coverShape}
            gradient={coverGradient}
            hasAccess={hasAccess}
          />
        </div>
      </div>

      <PackProModal
        open={packProModalOpen}
        triedOptions={triedProOptions}
        onUpgrade={handlePackProUpgradeInterest}
        onSaveWithoutPro={handleSaveWithoutPro}
        onContinueEditing={handleContinueEditing}
      />
    </div>
  );
}
