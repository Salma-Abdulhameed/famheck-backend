import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

function escapeCsvCell(value) {
  const str = String(value ?? "");
  // Prevent CSV formula injection in Excel/Sheets
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildBookingsCsv(bookings) {
  const headers = [
    "Tracking Number",
    "Date",
    "Time",
    "Category",
    "Area",
    "Customer",
    "Provider",
    "Status",
    "Payment Status",
    "Base Price (Rs.)",
    "Platform Fee (Rs.)",
    "Total (Rs.)",
  ];

  const rows = bookings.map((b) => [
    b.trackingNumber,
    b.scheduledDate,
    b.scheduledTime,
    b.category,
    b.area,
    b.customerId?.name || "Customer",
    b.providerId?.name || "Provider",
    b.status,
    b.paymentStatus,
    b.basePrice,
    b.platformFee,
    b.totalAmount,
  ]);

  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(","));
  }
  return lines.join("\r\n");
}

export function buildBookingsPdfBuffer(bookings, summary) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Sahulat Platform — Marketplace Bookings & Revenue Report", 40, 42);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(80, 90, 100);
  doc.text(
    `Generated: ${new Date().toISOString().slice(0, 19).replace("T", " ")} UTC  |  Total Bookings: ${bookings.length}  |  Paid Volume: Rs. ${Number(summary.paidRevenue || 0).toLocaleString()}  |  Platform Fees: Rs. ${Number(summary.platformFees || 0).toLocaleString()}`,
    40,
    60
  );

  autoTable(doc, {
    startY: 78,
    head: [[
      "Tracking #",
      "Date / Time",
      "Category",
      "Area",
      "Customer",
      "Provider",
      "Status",
      "Payment",
      "Total (Rs.)",
    ]],
    body: bookings.map((b) => [
      b.trackingNumber,
      `${b.scheduledDate} ${b.scheduledTime}`,
      b.category,
      b.area,
      b.customerId?.name || "Customer",
      b.providerId?.name || "Provider",
      b.status,
      b.paymentStatus,
      `Rs. ${Number(b.totalAmount || 0).toLocaleString()}`,
    ]),
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [75, 85, 99],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  const arrayBuffer = doc.output("arraybuffer");
  return Buffer.from(arrayBuffer);
}
