import { Bus, Ellipsis, HeartPulse, House, ShoppingBasket, Smartphone, Users, UtensilsCrossed, type LucideIcon } from 'lucide-react-native';
import type { ExpenseCategory } from '@core/demoLedger.ts';

/** An icon and soft colour per spending category, used by the spending form and the summary. */
export const categoryStyle: Record<ExpenseCategory, { icon: LucideIcon; bg: string; fg: string; bar: string }> = {
  food: { icon: UtensilsCrossed, bg: '#FFF4DA', fg: '#6B4600', bar: '#F2A516' },
  groceries: { icon: ShoppingBasket, bg: '#E6F2D9', fg: '#3E6512', bar: '#5C9A1B' },
  travel: { icon: Bus, bg: '#DDF0F8', fg: '#0B5876', bar: '#1786B0' },
  rent: { icon: House, bg: '#E8E4FB', fg: '#4B3BA6', bar: '#6E5BD6' },
  family: { icon: Users, bg: '#F9E0EC', fg: '#8E1F5B', bar: '#C2407F' },
  phone: { icon: Smartphone, bg: '#E3F1E8', fg: '#0E5A3A', bar: '#0E5A3A' },
  health: { icon: HeartPulse, bg: '#FDECEC', fg: '#9B1C1C', bar: '#C62828' },
  other: { icon: Ellipsis, bg: '#EEF1EF', fg: '#3D4A43', bar: '#8A948E' },
};
