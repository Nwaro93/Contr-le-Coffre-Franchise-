import type { DenominationMap } from "./domain/cash";

export type UserSession = {
  email: string;
  role: "admin" | "user";
};

export type UserRecord = {
  id: string;
  email: string;
  role: "admin" | "user";
  active: boolean;
  createdAt: string;
  createdBy: string;
  source?: "secret" | "d1";
};

export type CreateUserPayload = {
  email: string;
  password: string;
  role: "admin" | "user";
};

export type AuditPayload = {
  restaurant: string;
  auditDate: string;
  controleur: string;
  statut: string;
  temoin: string;
  commentaire: string;
  cible: number;
  billets: DenominationMap;
  rouleaux: DenominationMap;
  pieces: DenominationMap;
  petiteCaisseEspeces: number;
  factures: number[];
  caissons60: number;
  caissons80: number;
  caissons100: number;
  caissonLibre: number;
  totals: {
    billets: number;
    rouleaux: number;
    pieces: number;
    fond: number;
    petiteCaisse: number;
    caissons: number;
    constate: number;
    ecart: number;
  };
};

export type AuditRecord = AuditPayload & {
  id: string;
  createdAt: string;
  createdBy: string;
};
