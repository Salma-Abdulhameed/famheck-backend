import Booking from "../models/Booking.js";
import { isUsingMongo } from "../config/db.js";
import { getNextSequence } from "../config/localStore.js";

export async function generateTrackingNumber() {
  const year = new Date().getFullYear();
  const prefix = `SH-${year}-`;

  if (!isUsingMongo()) {
    const existing = await Booking.find({}).lean();
    let maxSeq = 0;
    for (const b of existing) {
      if (typeof b.trackingNumber === "string" && b.trackingNumber.startsWith(prefix)) {
        const num = parseInt(b.trackingNumber.slice(prefix.length), 10);
        if (!Number.isNaN(num) && num > maxSeq) maxSeq = num;
      }
    }
    const seq = Math.max(getNextSequence(`tracking_${year}`), maxSeq + 1);
    return `${prefix}${String(seq).padStart(4, "0")}`;
  }

  const latest = await Booking.find({ trackingNumber: new RegExp(`^${prefix}`) })
    .sort({ trackingNumber: -1 })
    .limit(1)
    .lean();

  let nextNum = 1;
  if (latest.length > 0) {
    const lastPart = latest[0].trackingNumber.slice(prefix.length);
    const parsed = parseInt(lastPart, 10);
    if (!Number.isNaN(parsed)) nextNum = parsed + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, "0")}`;
}

export function generateReceiptNumber(trackingNumber) {
  return `RCP-${trackingNumber.replace(/^SH-/, "")}`;
}
