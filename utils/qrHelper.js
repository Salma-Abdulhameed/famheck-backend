import QRCode from "qrcode";

export async function generateTrackingQrDataUrl(trackingNumber, baseUrl) {
  const origin = (baseUrl || process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");
  const trackingUrl = `${origin}/track/${encodeURIComponent(trackingNumber)}`;
  const qrDataUrl = await QRCode.toDataURL(trackingUrl, {
    width: 220,
    margin: 2,
    color: {
      dark: "#0F172A",
      light: "#FFFFFF",
    },
  });
  return { trackingUrl, qrDataUrl };
}
