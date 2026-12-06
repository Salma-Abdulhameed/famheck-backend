import WalletTransaction from "../models/WalletTransaction.js";

export function extractIdempotencyKey(req) {
  const headerKey = req.headers["idempotency-key"] || req.headers["x-idempotency-key"];
  const bodyKey = req.body?.idempotencyKey;
  const raw = typeof headerKey === "string" ? headerKey : typeof bodyKey === "string" ? bodyKey : "";
  return raw.trim().slice(0, 128);
}

export async function findIdempotentTransaction(userId, key) {
  if (!key) return null;
  const scopedKey = `${String(userId)}:${key}`;
  return WalletTransaction.findOne({ idempotencyKey: scopedKey }).lean();
}

export function makeScopedIdempotencyKey(userId, key) {
  return `${String(userId)}:${key}`;
}
