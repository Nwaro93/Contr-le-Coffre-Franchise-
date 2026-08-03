export const VALEURS_BILLETS = {
  "100 EUR": 100,
  "50 EUR": 50,
  "20 EUR": 20,
  "10 EUR": 10,
  "5 EUR": 5,
} as const;

export const VALEURS_ROULEAUX = {
  "2 EUR": 50,
  "1 EUR": 25,
  "0.50 EUR": 20,
  "0.20 EUR": 8,
  "0.10 EUR": 4,
  "0.05 EUR": 2.5,
  "0.02 EUR": 1,
  "0.01 EUR": 0.5,
} as const;

export const VALEURS_PIECES = {
  "2 EUR": 2,
  "1 EUR": 1,
  "0.50 EUR": 0.5,
  "0.20 EUR": 0.2,
  "0.10 EUR": 0.1,
  "0.05 EUR": 0.05,
  "0.02 EUR": 0.02,
  "0.01 EUR": 0.01,
} as const;

export type DenominationMap = Record<string, number>;

export function totalFor(quantites: DenominationMap, valeurs: DenominationMap) {
  return Object.entries(valeurs).reduce((total, [denomination, valeur]) => {
    return total + (quantites[denomination] ?? 0) * valeur;
  }, 0);
}

export function calcBillets(quantites: DenominationMap) {
  return totalFor(quantites, VALEURS_BILLETS);
}

export function calcRouleaux(quantites: DenominationMap) {
  return totalFor(quantites, VALEURS_ROULEAUX);
}

export function calcPieces(quantites: DenominationMap) {
  return totalFor(quantites, VALEURS_PIECES);
}

export function money(value: number) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

export function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}
