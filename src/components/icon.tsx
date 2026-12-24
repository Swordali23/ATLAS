import {
  ArrowLeftRight, Baby, Banknote, Beer, Bike, BookOpen, Briefcase, Bus, Car, Cat, Church, Cigarette, Coffee, Coins, CreditCard, Dog, Dumbbell, Fuel, Gamepad2, Gift, GraduationCap, HandCoins, Hammer,
  Headphones, HeartPulse, House, KeyRound, Landmark, Laptop, Leaf, Music, Palette, PartyPopper, PawPrint, Percent, PiggyBank, Pill, Plane, Repeat, Scissors, Shield, Shirt, ShoppingBag, ShoppingCart,
  Smartphone, Sofa, Sparkles, Star, Stethoscope, Store, Sunrise, Tag, Target, Ticket, TrainFront, TreePalm, TrendingUp, Undo2, Umbrella, Utensils, Wallet, Wifi, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import { cssColor } from "@/lib/palette";
import { cn } from "@/lib/utils";

export const ICONS: Record<string, LucideIcon> = {
  tag: Tag, home: House, "shopping-cart": ShoppingCart, utensils: Utensils, coffee: Coffee, beer: Beer, train: TrainFront, bus: Bus, car: Car, fuel: Fuel, bike: Bike, plane: Plane, palm: TreePalm,
  "shopping-bag": ShoppingBag, shirt: Shirt, sofa: Sofa, hammer: Hammer, wrench: Wrench, zap: Zap, wifi: Wifi, smartphone: Smartphone, repeat: Repeat, ticket: Ticket, gamepad: Gamepad2, music: Music,
  headphones: Headphones, book: BookOpen, palette: Palette, party: PartyPopper, dumbbell: Dumbbell, "heart-pulse": HeartPulse, stethoscope: Stethoscope, pill: Pill, scissors: Scissors, sparkles: Sparkles,
  shield: Shield, umbrella: Umbrella, "graduation-cap": GraduationCap, baby: Baby, "paw-print": PawPrint, dog: Dog, cat: Cat, gift: Gift, church: Church, leaf: Leaf, cigarette: Cigarette,
  landmark: Landmark, "credit-card": CreditCard, banknote: Banknote, coins: Coins, "piggy-bank": PiggyBank, "arrow-left-right": ArrowLeftRight, briefcase: Briefcase, laptop: Laptop,
  "hand-coins": HandCoins, undo: Undo2, key: KeyRound, "trending-up": TrendingUp, percent: Percent, store: Store, wallet: Wallet, star: Star,
  // Objectifs, noms hérités de l'ancienne version compris.
  target: Target, vacation: Plane, education: GraduationCap, emergency: Shield, retire: Sunrise,
};

/** Noms lus par les lecteurs d'écran. */
export const ICON_LABELS: Record<string, string> = {
  tag: "Étiquette", home: "Maison", "shopping-cart": "Chariot", utensils: "Couverts", coffee: "Café", beer: "Bière", train: "Train", bus: "Bus", car: "Voiture", fuel: "Carburant", bike: "Vélo", plane: "Avion", palm: "Palmier", "shopping-bag": "Sac", shirt: "Vêtement", sofa: "Canapé", hammer: "Marteau", wrench: "Clé à molette", zap: "Électricité", wifi: "Internet", smartphone: "Téléphone", repeat: "Répétition", ticket: "Billet d’entrée", gamepad: "Jeu vidéo", music: "Musique", headphones: "Casque audio", book: "Livre", palette: "Peinture", party: "Fête", dumbbell: "Haltère", "heart-pulse": "Santé", stethoscope: "Médecin", pill: "Médicament", scissors: "Ciseaux", sparkles: "Étincelles", shield: "Bouclier", umbrella: "Parapluie", "graduation-cap": "Études", baby: "Bébé", "paw-print": "Patte", dog: "Chien", cat: "Chat", gift: "Cadeau", church: "Église", leaf: "Feuille", cigarette: "Cigarette", landmark: "Institution", "credit-card": "Carte bancaire", banknote: "Billet", coins: "Pièces", "piggy-bank": "Tirelire", "arrow-left-right": "Échange", briefcase: "Mallette", laptop: "Ordinateur", "hand-coins": "Main et pièces", undo: "Retour", key: "Clé", "trending-up": "Hausse", percent: "Pourcentage", store: "Boutique", wallet: "Portefeuille", star: "Étoile",
};

export function IconTile({ icon, color, size = "md", className }: { icon: string; color: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const Icon = ICONS[icon] ?? Tag;
  const c = cssColor(color);
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center", { sm: "size-7 rounded-lg [&_svg]:size-3.5", md: "size-9 rounded-[10px] [&_svg]:size-[18px]", lg: "size-11 rounded-xl [&_svg]:size-5" }[size], className)}
      style={{ background: `color-mix(in oklab, ${c} 16%, var(--surface))`, color: `color-mix(in oklab, ${c} 78%, var(--ink))` }}><Icon /></span>
  );
}
export const Dot = ({ color, className }: { color: string; className?: string }) => <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-[3px]", className)} style={{ background: cssColor(color) }} />;
