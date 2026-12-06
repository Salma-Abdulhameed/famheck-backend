import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { connectDB } from "../config/db.js";
import User from "../models/User.js";
import ProviderProfile from "../models/ProviderProfile.js";
import Service from "../models/Service.js";
import AvailabilitySlot from "../models/AvailabilitySlot.js";
import Booking from "../models/Booking.js";
import WalletTransaction from "../models/WalletTransaction.js";
import Review from "../models/Review.js";
import Message from "../models/Message.js";
import Notification from "../models/Notification.js";

dotenv.config();

function getUpcomingDate(daysAhead) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

export async function ensureSeedData({ force = false } = {}) {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && !force) {
    return { seeded: false, reason: "Database already populated" };
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD || "SahulatDemo2026!";
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  // 1. Seed Users (Customer, Verified Providers, Pending Provider, Admin)
  const customer1 = await User.create({
    name: "Ayesha Siddiqui",
    email: "ayesha@sahulat.pk",
    phone: "+92 300 4128901",
    passwordHash,
    role: "customer",
    area: "Gulberg III, Lahore",
    walletBalance: 14500,
    language: "en",
  });

  const customer2 = await User.create({
    name: "Bilal Ahmed",
    email: "bilal@sahulat.pk",
    phone: "+92 321 5542190",
    passwordHash,
    role: "customer",
    area: "DHA Phase 5, Karachi",
    walletBalance: 8200,
    language: "en",
  });

  const provider1 = await User.create({
    name: "Tariq Mehmood",
    email: "tariq@sahulat.pk",
    phone: "+92 333 9821044",
    passwordHash,
    role: "provider",
    area: "Gulberg III, Lahore",
    walletBalance: 4200,
    language: "en",
  });

  const provider2 = await User.create({
    name: "Dr. Sana Farooq",
    email: "sana@sahulat.pk",
    phone: "+92 345 7710392",
    passwordHash,
    role: "provider",
    area: "F-7 Markaz, Islamabad",
    walletBalance: 9600,
    language: "en",
  });

  const provider3 = await User.create({
    name: "Hamza Raza",
    email: "hamza@sahulat.pk",
    phone: "+92 312 6640921",
    passwordHash,
    role: "provider",
    area: "DHA Phase 5, Karachi",
    walletBalance: 2500,
    language: "en",
  });

  const providerPending = await User.create({
    name: "Nadia Qureshi",
    email: "nadia@sahulat.pk",
    phone: "+92 301 8832104",
    passwordHash,
    role: "provider",
    area: "Bahria Town, Rawalpindi",
    walletBalance: 0,
    language: "en",
  });

  const adminUser = await User.create({
    name: "Zainab Malik",
    email: "admin@sahulat.pk",
    phone: "+92 300 1000001",
    passwordHash,
    role: "admin",
    area: "Lahore HQ",
    walletBalance: 0,
    language: "en",
    isSeedDemo: true,
  });

  // 2. Seed Provider Profiles
  await ProviderProfile.create({
    userId: provider1._id,
    businessName: "Tariq Climate & Electrical Care",
    cnicLast4: "4821",
    categories: ["Home Services", "Bills & Errands"],
    areas: ["Gulberg III, Lahore", "DHA Phase 4, Lahore", "Model Town, Lahore"],
    bio: "Certified HVAC, inverter AC diagnostics, and residential electrical specialist with 9 years of experience in Lahore.",
    verificationStatus: "Approved",
    verifiedBadge: true,
    verifiedAt: new Date(Date.now() - 86400000 * 14).toISOString(),
    documents: [
      {
        filename: "cnic_verified_tariq.pdf",
        url: "/api/providers/sample-doc/cnic-tariq.pdf",
        mimetype: "application/pdf",
        label: "CNIC Front & Back",
      },
      {
        filename: "tevta_hvac_certificate.jpg",
        url: "/src/assets/images/service_ac_tuneup_1796544495708.jpg",
        mimetype: "image/jpeg",
        label: "TEVTA Technical Diploma",
      },
    ],
    ratingAvg: 4.9,
    reviewCount: 2,
  });

  await ProviderProfile.create({
    userId: provider2._id,
    businessName: "MedHome Primary Visits — Dr. Sana",
    cnicLast4: "7319",
    categories: ["Health Appointments"],
    areas: ["F-7 Markaz, Islamabad", "F-6, Islamabad", "G-9, Islamabad"],
    bio: "PMDC-registered general physician offering calm at-home vitals monitoring, senior checkups, and lab sample coordination.",
    verificationStatus: "Approved",
    verifiedBadge: true,
    verifiedAt: new Date(Date.now() - 86400000 * 10).toISOString(),
    documents: [
      {
        filename: "pmdc_license_sana.pdf",
        url: "/api/providers/sample-doc/pmdc-sana.pdf",
        mimetype: "application/pdf",
        label: "PMDC Registration",
      },
    ],
    ratingAvg: 5.0,
    reviewCount: 1,
  });

  await ProviderProfile.create({
    userId: provider3._id,
    businessName: "Karachi Academic & Errand Desk",
    cnicLast4: "9104",
    categories: ["Tutoring", "Bills & Errands"],
    areas: ["DHA Phase 5, Karachi", "Clifton Block 4, Karachi"],
    bio: "O/A Level Mathematics & Physics home tutoring plus reliable municipal/utility bill & NADRA queue support.",
    verificationStatus: "Approved",
    verifiedBadge: true,
    verifiedAt: new Date(Date.now() - 86400000 * 7).toISOString(),
    documents: [
      {
        filename: "iba_transcript_hamza.pdf",
        url: "/api/providers/sample-doc/iba-hamza.pdf",
        mimetype: "application/pdf",
        label: "University Degree",
      },
    ],
    ratingAvg: 4.8,
    reviewCount: 1,
  });

  await ProviderProfile.create({
    userId: providerPending._id,
    businessName: "Qureshi Home Nursing & Tutoring",
    cnicLast4: "3392",
    categories: ["Health Appointments", "Tutoring"],
    areas: ["Bahria Town, Rawalpindi", "F-7 Markaz, Islamabad"],
    bio: "BSc Nursing graduate applying for home elder-care checkups and O-Level science tutoring.",
    verificationStatus: "Pending",
    verifiedBadge: false,
    documents: [
      {
        filename: "pnc_certificate_nadia.pdf",
        url: "/api/providers/sample-doc/pnc-nadia.pdf",
        mimetype: "application/pdf",
        label: "Pakistan Nursing Council Card",
      },
    ],
    ratingAvg: 0,
    reviewCount: 0,
  });

  // 3. Seed Services
  const service1 = await Service.create({
    title: "Inverter AC Tune-up & Gas Check",
    titleUr: "انورٹر اے سی سروس اور گیس چیک",
    category: "Home Services",
    area: "Gulberg III, Lahore",
    basePrice: 2800,
    platformFee: 150,
    durationMinutes: 75,
    estimatedEtaMinutes: 35,
    description: "Complete indoor/outdoor coil wash, refrigerant pressure audit, drain flush, and amp-draw safety check.",
    descriptionUr: "انڈور اور آؤٹ ڈور کوائل واش، گیس پریشر چیک اور مکمل حفاظتی معائنہ۔",
    imageUrl: "/src/assets/images/service_ac_tuneup_1796544495708.jpg",
    providerId: provider1._id,
  });

  const service2 = await Service.create({
    title: "UPS & Home Electrical Fault Diagnostics",
    titleUr: "یو پی ایس اور گھریلو بجلی کی مرمت",
    category: "Home Services",
    area: "DHA Phase 4, Lahore",
    basePrice: 1800,
    platformFee: 120,
    durationMinutes: 60,
    estimatedEtaMinutes: 30,
    description: "Breaker tripping inspection, UPS battery health test, earthing verification, and socket replacement.",
    descriptionUr: "بریکر فالٹ، یو پی ایس بیٹری ٹیسٹ اور گھریلو وائرنگ کا محفوظ معائنہ۔",
    imageUrl: "/src/assets/images/service_ups_electrical_1796544496742.jpg",
    providerId: provider1._id,
  });

  const service3 = await Service.create({
    title: "Home Physician Visit & Vitals Check",
    titleUr: "گھر پر ڈاکٹر کا معائنہ اور وائٹلز چیک",
    category: "Health Appointments",
    area: "F-7 Markaz, Islamabad",
    basePrice: 3500,
    platformFee: 200,
    durationMinutes: 45,
    estimatedEtaMinutes: 40,
    description: "In-home consultation with PMDC-licensed physician: blood pressure, glucose, ECG screening, and digital prescription.",
    descriptionUr: "پی ایم ڈی سی رجسٹرڈ ڈاکٹر کی گھر آمد، بلڈ پریشر، شوگر اور مکمل طبی مشورہ۔",
    imageUrl: "/src/assets/images/service_home_physician_1796544496795.jpg",
    providerId: provider2._id,
  });

  const service4 = await Service.create({
    title: "O/A Level Math & Physics Home Session",
    titleUr: "او/اے لیول ریاضی اور فزکس ہوم ٹیوشن",
    category: "Tutoring",
    area: "DHA Phase 5, Karachi",
    basePrice: 2400,
    platformFee: 120,
    durationMinutes: 90,
    estimatedEtaMinutes: 30,
    description: "90-minute structured one-on-one past-paper coaching with weekly concept mastery tracker.",
    descriptionUr: "۹۰ منٹ کی انفرادی کوچنگ اور پاسٹ پیپرز کی مکمل تیاری۔",
    imageUrl: "/src/assets/images/service_olevel_tutoring_1796544498549.jpg",
    providerId: provider3._id,
  });

  const service5 = await Service.create({
    title: "LESCO / Sui Gas / Property Tax Bill Concierge",
    titleUr: "بجلی، گیس اور پراپرٹی ٹیکس بل ادائیگی سروس",
    category: "Bills & Errands",
    area: "Gulberg III, Lahore",
    basePrice: 900,
    platformFee: 80,
    durationMinutes: 45,
    estimatedEtaMinutes: 25,
    description: "Verified doorstep utility bill collection, bank/app settlement with stamped receipt and digital archive.",
    descriptionUr: "بلوں کی تصدیق شدہ ادائیگی اور فوری مہر شدہ رسید کی ترسیل۔",
    imageUrl: "/src/assets/images/service_utility_concierge_1796544497920.jpg",
    providerId: provider1._id,
  });

  const service6 = await Service.create({
    title: "K-Electric & Water Board Filing Errand",
    titleUr: "کے الیکٹرک اور واٹر بورڈ بل و دستاویزات سروس",
    category: "Bills & Errands",
    area: "Clifton Block 4, Karachi",
    basePrice: 1100,
    platformFee: 90,
    durationMinutes: 60,
    estimatedEtaMinutes: 35,
    description: "Meter correction filing, duplicate bill retrieval, and verified receipt delivery across Clifton and DHA.",
    descriptionUr: "میٹر کی درستی، ڈپلیکیٹ بل اور دفتر کے تمام کاموں کی بااعتماد سہولت۔",
    imageUrl: "/src/assets/images/service_civic_filing_1796544497940.jpg",
    providerId: provider3._id,
  });

  // 4. Seed Availability Slots
  const d1 = getUpcomingDate(1);
  const d2 = getUpcomingDate(2);
  const d3 = getUpcomingDate(3);

  const slot1 = await AvailabilitySlot.create({
    providerId: provider1._id,
    date: d1,
    startTime: "10:00",
    endTime: "11:30",
    isBooked: true,
  });
  await AvailabilitySlot.create({
    providerId: provider1._id,
    date: d1,
    startTime: "14:00",
    endTime: "15:30",
    isBooked: false,
  });
  await AvailabilitySlot.create({
    providerId: provider1._id,
    date: d2,
    startTime: "11:00",
    endTime: "12:30",
    isBooked: false,
  });
  await AvailabilitySlot.create({
    providerId: provider2._id,
    date: d1,
    startTime: "12:00",
    endTime: "13:00",
    isBooked: false,
  });
  await AvailabilitySlot.create({
    providerId: provider2._id,
    date: d2,
    startTime: "16:00",
    endTime: "17:00",
    isBooked: false,
  });
  await AvailabilitySlot.create({
    providerId: provider3._id,
    date: d1,
    startTime: "17:00",
    endTime: "18:30",
    isBooked: false,
  });
  await AvailabilitySlot.create({
    providerId: provider3._id,
    date: d3,
    startTime: "16:00",
    endTime: "17:30",
    isBooked: false,
  });

  // 5. Seed Bookings with immutable statusHistory
  const b1 = await Booking.create({
    trackingNumber: "SH-2026-0001",
    receiptNumber: "RCP-2026-0001",
    customerId: customer1._id,
    providerId: provider1._id,
    serviceId: service1._id,
    slotId: slot1._id,
    category: "Home Services",
    area: "Gulberg III, Lahore",
    address: "House 42-B, Main Boulevard, Gulberg III, Lahore",
    scheduledDate: d1,
    scheduledTime: "10:00",
    estimatedEtaMinutes: 35,
    notes: "Master bedroom inverter AC cooling low.",
    basePrice: 2800,
    platformFee: 150,
    totalAmount: 2950,
    paymentStatus: "Paid",
    paymentMethod: "SahulatWallet",
    status: "On the way",
    statusHistory: [
      {
        status: "Requested",
        timestamp: new Date(Date.now() - 7200000).toISOString(),
        actorId: customer1._id,
        actorRole: "customer",
        actorName: customer1.name,
        note: "Booking submitted via Sahulat Wallet",
      },
      {
        status: "Accepted",
        timestamp: new Date(Date.now() - 5400000).toISOString(),
        actorId: provider1._id,
        actorRole: "provider",
        actorName: provider1.name,
        note: "Slot confirmed. Carrying digital pressure gauge.",
      },
      {
        status: "On the way",
        timestamp: new Date(Date.now() - 1200000).toISOString(),
        actorId: provider1._id,
        actorRole: "provider",
        actorName: provider1.name,
        note: "Departed from Liberty Market — ETA 20 mins.",
      },
    ],
  });

  await AvailabilitySlot.findByIdAndUpdate(slot1._id, { bookingId: b1._id });

  const b2 = await Booking.create({
    trackingNumber: "SH-2026-0002",
    receiptNumber: "RCP-2026-0002",
    customerId: customer1._id,
    providerId: provider2._id,
    serviceId: service3._id,
    category: "Health Appointments",
    area: "F-7 Markaz, Islamabad",
    address: "Street 14, House 9, F-7/2, Islamabad",
    scheduledDate: getUpcomingDate(-2),
    scheduledTime: "15:00",
    estimatedEtaMinutes: 40,
    notes: "Routine senior blood pressure & sugar review for mother.",
    basePrice: 3500,
    platformFee: 200,
    totalAmount: 3700,
    paymentStatus: "Paid",
    paymentMethod: "SahulatWallet",
    status: "Completed",
    hasReview: true,
    statusHistory: [
      {
        status: "Requested",
        timestamp: new Date(Date.now() - 86400000 * 3).toISOString(),
        actorId: customer1._id,
        actorRole: "customer",
        actorName: customer1.name,
        note: "Home visit requested",
      },
      {
        status: "Accepted",
        timestamp: new Date(Date.now() - 86400000 * 3 + 1800000).toISOString(),
        actorId: provider2._id,
        actorRole: "provider",
        actorName: provider2.name,
        note: "Appointment confirmed",
      },
      {
        status: "On the way",
        timestamp: new Date(Date.now() - 86400000 * 2 - 1800000).toISOString(),
        actorId: provider2._id,
        actorRole: "provider",
        actorName: provider2.name,
        note: "En route to F-7/2",
      },
      {
        status: "In Progress",
        timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
        actorId: provider2._id,
        actorRole: "provider",
        actorName: provider2.name,
        note: "Vitals assessment started",
      },
      {
        status: "Completed",
        timestamp: new Date(Date.now() - 86400000 * 2 + 2700000).toISOString(),
        actorId: provider2._id,
        actorRole: "provider",
        actorName: provider2.name,
        note: "Digital prescription shared with patient.",
      },
    ],
  });

  const b3 = await Booking.create({
    trackingNumber: "SH-2026-0003",
    receiptNumber: "RCP-2026-0003",
    customerId: customer2._id,
    providerId: provider3._id,
    serviceId: service4._id,
    category: "Tutoring",
    area: "DHA Phase 5, Karachi",
    address: "Khayaban-e-Mujahid, Plot 18-C, DHA Phase 5, Karachi",
    scheduledDate: getUpcomingDate(-1),
    scheduledTime: "17:00",
    estimatedEtaMinutes: 30,
    notes: "O-Level Kinematics & Vectors revision.",
    basePrice: 2400,
    platformFee: 120,
    totalAmount: 2520,
    paymentStatus: "Paid",
    paymentMethod: "SahulatWallet",
    status: "Completed",
    hasReview: true,
    statusHistory: [
      {
        status: "Requested",
        timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
        actorId: customer2._id,
        actorRole: "customer",
        actorName: customer2.name,
        note: "Booked O-Level tutoring session",
      },
      {
        status: "Accepted",
        timestamp: new Date(Date.now() - 86400000 * 2 + 1200000).toISOString(),
        actorId: provider3._id,
        actorRole: "provider",
        actorName: provider3.name,
        note: "Confirmed for 5:00 PM",
      },
      {
        status: "In Progress",
        timestamp: new Date(Date.now() - 86400000).toISOString(),
        actorId: provider3._id,
        actorRole: "provider",
        actorName: provider3.name,
        note: "Session started",
      },
      {
        status: "Completed",
        timestamp: new Date(Date.now() - 86400000 + 5400000).toISOString(),
        actorId: provider3._id,
        actorRole: "provider",
        actorName: provider3.name,
        note: "Completed past-paper worksheet #4",
      },
    ],
  });

  await Booking.create({
    trackingNumber: "SH-2026-0004",
    receiptNumber: "RCP-2026-0004",
    customerId: customer1._id,
    providerId: provider1._id,
    serviceId: service5._id,
    category: "Bills & Errands",
    area: "Gulberg III, Lahore",
    address: "House 42-B, Main Boulevard, Gulberg III, Lahore",
    scheduledDate: d2,
    scheduledTime: "11:00",
    estimatedEtaMinutes: 25,
    notes: "Monthly LESCO & SNGPL bills ready at gate.",
    basePrice: 900,
    platformFee: 80,
    totalAmount: 980,
    paymentStatus: "Unpaid",
    paymentMethod: "SahulatWallet",
    status: "Requested",
    statusHistory: [
      {
        status: "Requested",
        timestamp: new Date(Date.now() - 900000).toISOString(),
        actorId: customer1._id,
        actorRole: "customer",
        actorName: customer1.name,
        note: "Awaiting provider confirmation",
      },
    ],
  });

  // 6. Seed Wallet Transactions
  await WalletTransaction.create({
    userId: customer1._id,
    type: "TopUp",
    amount: 21150,
    balanceAfter: 21150,
    idempotencyKey: `${customer1._id}:seed-topup-1`,
    description: "Initial Sahulat Wallet Top-Up (JazzCash / Raast)",
  });
  await WalletTransaction.create({
    userId: customer1._id,
    type: "BookingPayment",
    amount: -2950,
    balanceAfter: 18200,
    idempotencyKey: `${customer1._id}:seed-pay-b1`,
    bookingId: b1._id,
    trackingNumber: b1.trackingNumber,
    description: `Payment for ${b1.trackingNumber} — Inverter AC Tune-up`,
  });
  await WalletTransaction.create({
    userId: customer1._id,
    type: "BookingPayment",
    amount: -3700,
    balanceAfter: 14500,
    idempotencyKey: `${customer1._id}:seed-pay-b2`,
    bookingId: b2._id,
    trackingNumber: b2.trackingNumber,
    description: `Payment for ${b2.trackingNumber} — Home Physician Visit`,
  });
  await WalletTransaction.create({
    userId: customer2._id,
    type: "TopUp",
    amount: 10720,
    balanceAfter: 10720,
    idempotencyKey: `${customer2._id}:seed-topup-2`,
    description: "Initial Sahulat Wallet Top-Up (Bank Transfer)",
  });
  await WalletTransaction.create({
    userId: customer2._id,
    type: "BookingPayment",
    amount: -2520,
    balanceAfter: 8200,
    idempotencyKey: `${customer2._id}:seed-pay-b3`,
    bookingId: b3._id,
    trackingNumber: b3.trackingNumber,
    description: `Payment for ${b3.trackingNumber} — O/A Level Math & Physics`,
  });

  // 7. Seed Reviews
  await Review.create({
    bookingId: b2._id,
    customerId: customer1._id,
    providerId: provider2._id,
    serviceId: service3._id,
    rating: 5,
    comment: "Dr. Sana arrived on time, checked vitals thoroughly, and explained every medication clearly in Urdu and English.",
  });
  await Review.create({
    bookingId: b3._id,
    customerId: customer2._id,
    providerId: provider3._id,
    serviceId: service4._id,
    rating: 5,
    comment: "Very structured revision session with clear past-paper solutions.",
  });

  // 8. Seed Chat Messages
  await Message.create({
    bookingId: b1._id,
    senderId: customer1._id,
    senderRole: "customer",
    senderName: customer1.name,
    recipientId: provider1._id,
    body: "Assalam-o-Alaikum Tariq bhai, please call at the main gate when you reach Block B.",
    isRead: true,
  });
  await Message.create({
    bookingId: b1._id,
    senderId: provider1._id,
    senderRole: "provider",
    senderName: provider1.name,
    recipientId: customer1._id,
    body: "Walaikum Assalam! Just crossed Main Boulevard signal, reaching in 15 minutes.",
    isRead: false,
  });

  // 9. Seed Notifications
  await Notification.create({
    userId: customer1._id,
    type: "status",
    title: "Provider On The Way",
    titleUr: "سروس فراہم کنندہ راستے میں ہیں",
    message: `${provider1.name} is on the way for booking ${b1.trackingNumber}.`,
    messageUr: `بکنگ ${b1.trackingNumber} کے لیے ${provider1.name} راستے میں ہیں۔`,
    bookingId: b1._id,
    trackingNumber: b1.trackingNumber,
    isRead: false,
  });

  await Notification.create({
    userId: provider1._id,
    type: "booking",
    title: "New Booking Request",
    titleUr: "نئی بکنگ کی درخواست",
    message: "New request SH-2026-0004 for LESCO / Sui Gas Bill Concierge in Gulberg III.",
    messageUr: "گلبرگ میں بل ادائیگی کی نئی درخواست SH-2026-0004 موصول ہوئی ہے۔",
    trackingNumber: "SH-2026-0004",
    isRead: false,
  });

  await Notification.create({
    userId: adminUser._id,
    type: "verification",
    title: "Provider Verification Pending",
    titleUr: "سروس فراہم کنندہ کی تصدیق زیر التوا",
    message: "Nadia Qureshi submitted Pakistan Nursing Council credentials for review.",
    messageUr: "نادیہ قریشی نے تصدیق کے لیے دستاویزات جمع کرائی ہیں۔",
    isRead: false,
  });

  return { seeded: true };
}

// Allow running directly via `npm run seed`
const isDirectRun = process.argv[1] && process.argv[1].endsWith("seedData.js");
if (isDirectRun) {
  connectDB()
    .then(() => ensureSeedData({ force: process.argv.includes("--force") }))
    .then((res) => {
      console.log("Seed result:", res);
      process.exit(0);
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
