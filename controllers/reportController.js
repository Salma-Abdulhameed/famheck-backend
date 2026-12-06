import Booking from "../models/Booking.js";
import { buildBookingsCsv, buildBookingsPdfBuffer } from "../utils/csvPdfExporter.js";

function filterBookings(bookings, query) {
  const { status, category, area } = query || {};
  return bookings.filter((b) => {
    if (status && status !== "All" && b.status !== status) return false;
    if (category && category !== "All" && b.category !== category) return false;
    if (area && area !== "All" && !b.area.toLowerCase().includes(String(area).toLowerCase())) return false;
    return true;
  });
}

export async function exportBookingsCsv(req, res, next) {
  try {
    const bookings = await Booking.find({})
      .populate("customerId", "name")
      .populate("providerId", "name")
      .sort({ createdAt: -1 })
      .lean();

    const filtered = filterBookings(bookings, req.query);
    const csv = buildBookingsCsv(filtered);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="sahulat-bookings-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    return res.send(csv);
  } catch (err) {
    next(err);
  }
}

export async function exportBookingsPdf(req, res, next) {
  try {
    const bookings = await Booking.find({})
      .populate("customerId", "name")
      .populate("providerId", "name")
      .sort({ createdAt: -1 })
      .lean();

    const filtered = filterBookings(bookings, req.query);
    let paidRevenue = 0;
    let platformFees = 0;
    for (const b of filtered) {
      if (b.paymentStatus === "Paid") {
        paidRevenue += Number(b.totalAmount || 0);
        platformFees += Number(b.platformFee || 0);
      }
    }

    const pdfBuffer = buildBookingsPdfBuffer(filtered, { paidRevenue, platformFees });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="sahulat-report-${new Date().toISOString().slice(0, 10)}.pdf"`
    );
    return res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
}
