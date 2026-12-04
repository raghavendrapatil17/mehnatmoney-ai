// Pictures beside choice words, so a worker who reads slowly can find the right button.
import { Banknote, Car, ClipboardList, Factory, HandCoins, Hammer, HardHat, House, Package, PaintRoller, Scissors, Wallet, Wheat, Wrench,
  type LucideIcon } from 'lucide-react-native';

export const jobIcons: Record<string, LucideIcon> = {
  construction: HardHat, painter: PaintRoller, domestic: House, driver: Car, loader: Package, farm: Wheat, factory: Factory, otherWork: Wrench,
};

export const kindIcons: Record<string, LucideIcon> = {
  work: Hammer, payment: Banknote, workAndPayment: HandCoins, advance: Wallet, deduction: Scissors, statement: ClipboardList,
};
