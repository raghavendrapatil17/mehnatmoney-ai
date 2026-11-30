import { Bus, Ellipsis, HeartPulse, House, ShoppingBasket, Smartphone, Users, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import type { ExpenseCategory } from '@core/demoLedger';

/** An icon and soft colour per spending category, used by the spending form and the summary. */
export const categoryStyle: Record<ExpenseCategory, { icon: LucideIcon; tone: string; bar: string }> = {
  food: { icon: UtensilsCrossed, tone: 'bg-[#FFF4DA] text-[#6B4600]', bar: 'bg-[#F2A516]' },
  groceries: { icon: ShoppingBasket, tone: 'bg-[#E6F2D9] text-[#3E6512]', bar: 'bg-[#5C9A1B]' },
  travel: { icon: Bus, tone: 'bg-[#DDF0F8] text-[#0B5876]', bar: 'bg-[#1786B0]' },
  rent: { icon: House, tone: 'bg-[#E8E4FB] text-[#4B3BA6]', bar: 'bg-[#6E5BD6]' },
  family: { icon: Users, tone: 'bg-[#F9E0EC] text-[#8E1F5B]', bar: 'bg-[#C2407F]' },
  phone: { icon: Smartphone, tone: 'bg-[#E3F1E8] text-[#0E5A3A]', bar: 'bg-[#0E5A3A]' },
  health: { icon: HeartPulse, tone: 'bg-[#FDECEC] text-[#9B1C1C]', bar: 'bg-[#C62828]' },
  other: { icon: Ellipsis, tone: 'bg-muted text-foreground/80', bar: 'bg-[#8A948E]' },
};
