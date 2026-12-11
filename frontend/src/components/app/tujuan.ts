/** The workspace's destination list, shared by desktop and mobile navigation. */
import type { IconName } from "@/components/ui/icons";

export interface Tujuan {
  to: string;
  label: string;
  icon: IconName;
  /** Primary actions are not destinations, they are entry points. */
  action?: boolean;
}

export const TUJUAN: Tujuan[] = [
  { to: "/dasbor", label: "Pajak", icon: "dasbor" },
  { to: "/transaksi", label: "Transaksi", icon: "transaksi" },
  { to: "/transaksi/baru", label: "Tambah transaksi", icon: "tambah", action: true },
  { to: "/asisten", label: "Asisten", icon: "asisten" },
  { to: "/profil", label: "Profil", icon: "profil" },
];

/** Reachable from the header and the account menu. */
export const TUJUAN_SEKUNDER: Tujuan[] = [{ to: "/kuota", label: "Langganan", icon: "kuota" }];

/** Header order: every destination once, in the order the owner reads them. */
export const NAVIGASI: Tujuan[] = [...TUJUAN, ...TUJUAN_SEKUNDER];
