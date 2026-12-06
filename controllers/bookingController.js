import Booking, { VALID_STATUS_TRANSITIONS } from "../models/Booking.js";
import Service from "../models/Service.js";
import AvailabilitySlot from "../models/AvailabilitySlot.js";
import User from "../models/User.js";
import ProviderProfile from "../models/ProviderProfile.js";
import Review from "../models/Review.js";
import Notification from "../models/Notification.js";
import WalletTransaction from "../models/WalletTransaction.js";
import { generateTrackingNumber, generateReceiptNumber } from "../utils/trackingIdGenerator.js";
import { extractIdempotencyKey, findIdempotentTransaction, makeScopedIdempotencyKey } from "../utils/idempotencyHelper.js";
import { generateTrackingQrDataUrl } from "../utils/qrHelper.js";
import { sendSahulatEmail } from "../utils/mailer.js";

function toIdStr(val) {
  if (!val) return "";
  if (typeof val === "object" && val._id) return String(val._id);
  return String(val);
}

export async function createBooking(req, res, next) {
  try {
    const { serviceId, slotId, scheduledDate, scheduledTime, address, notes, payWithWallet } = req.body || {};
    if (!serviceId || !address || typeof address !== "string" || address.trim().length < 5) {
      return res.status(400).json({ message: "Service and full service address are required." });
    }

    const service = await Service.findById(serviceId).lean();
    if (!service || !service.isActive) {
      return res.status(404).json({ message: "Selected service is unavailable." });
    }

    let finalDate = scheduledDate;
    let finalTime = scheduledTime;
    let chosenSlot = null;

    if (slotId) {
      chosenSlot = await AvailabilitySlot.findById(slotId);
      if (!chosenSlot || toIdStr(chosenSlot.providerId) !== toIdStr(service.providerId)) {
        return res.status(400).json({ message: "Invalid availability slot selected." });
      }
      if (chosenSlot.isBooked) {
        return res.status(409).json({
          message: "Smart Slot Guard: this time window was just reserved. Please choose another open slot.",
        });
      }
      finalDate = chosenSlot.date;
      finalTime = chosenSlot.startTime;
    } else {
      if (!finalDate || !finalTime) {
        return res.status(400).json({ message: "Please select an available slot or date/time." });
      }
      // Smart Slot Conflict Guard for manual date+time selection
      const conflictingBooking = await Booking.findOne({
        providerId: service.providerId,
        scheduledDate: finalDate,
        scheduledTime: finalTime,
        status: { $in: ["Requested", "Accepted", "On the way", "In Progress"] },
      }).lean();

      if (conflictingBooking) {
        return res.status(409).json({
          message: `Smart Slot Guard: provider already has an active booking at ${finalTime} on ${finalDate}.`,
        });
      }
    }

    const basePrice = Number(service.basePrice);
    const platformFee = Number(service.platformFee || 150);
    const totalAmount = basePrice + platformFee;

    let paymentStatus = "Unpaid";
    const idempotencyKey = extractIdempotencyKey(req);

    if (payWithWallet) {
      if (idempotencyKey) {
        const existingTx = await findIdempotentTransaction(req.user._id, idempotencyKey);
        if (existingTx && existingTx.bookingId) {
          const existingBooking = await Booking.findById(existingTx.bookingId)
            .populate("serviceId", "title titleUr category")
            .populate("providerId", "name phone area")
            .populate("customerId", "name phone area");
          return res.status(200).json({
            booking: existingBooking,
            idempotentReplay: true,
          });
        }
      }

      const customer = await User.findById(req.user._id);
      if (!customer || Number(customer.walletBalance) < totalAmount) {
        return res.status(400).json({
          message: `Insufficient Sahulat Wallet balance (Need PKR ${totalAmount.toLocaleString()}).`,
        });
      }
    }

    const trackingNumber = await generateTrackingNumber();
    const receiptNumber = generateReceiptNumber(trackingNumber);

    const booking = await Booking.create({
      trackingNumber,
      receiptNumber,
      customerId: req.user._id,
      providerId: service.providerId,
      serviceId: service._id,
      slotId: chosenSlot ? chosenSlot._id : null,
      category: service.category,
      area: service.area,
      address: address.trim(),
      scheduledDate: finalDate,
      scheduledTime: finalTime,
      estimatedEtaMinutes: Number(service.estimatedEtaMinutes || 35),
      notes: typeof notes === "string" ? notes.trim() : "",
      basePrice,
      platformFee,
      totalAmount,
      paymentStatus: "Unpaid",
      paymentMethod: "SahulatWallet",
      status: "Requested",
      statusHistory: [
        {
          status: "Requested",
          timestamp: new Date().toISOString(),
          actorId: req.user._id,
          actorRole: req.user.role,
          actorName: req.user.name,
          note: payWithWallet
            ? "Booking requested and paid via Sahulat Wallet"
            : "Booking requested (payment pending)",
        },
      ],
    });

    if (chosenSlot) {
      chosenSlot.isBooked = true;
      chosenSlot.bookingId = booking._id;
      await chosenSlot.save();
    }

    if (payWithWallet) {
      const customer = await User.findById(req.user._id);
      customer.walletBalance = Number(customer.walletBalance) - totalAmount;
      await customer.save();

      booking.paymentStatus = "Paid";
      await booking.save();

      const txKey = idempotencyKey || `auto-book-${booking._id}`;
      await WalletTransaction.create({
        userId: customer._id,
        type: "BookingPayment",
        amount: -totalAmount,
        balanceAfter: customer.walletBalance,
        idempotencyKey: makeScopedIdempotencyKey(customer._id, txKey),
        bookingId: booking._id,
        trackingNumber: booking.trackingNumber,
        description: `Payment for ${booking.trackingNumber} — ${service.title}`,
      });
    }

    await Notification.create({
      userId: service.providerId,
      type: "booking",
      title: "New Booking Request",
      titleUr: "نئی بکنگ کی درخواست",
      message: `${req.user.name} requested ${service.title} (${trackingNumber}) for ${finalDate} at ${finalTime}.`,
      messageUr: `${req.user.name} نے ${finalDate} کو ${finalTime} بجے ${service.title} (${trackingNumber}) کی درخواست کی ہے۔`,
      bookingId: booking._id,
      trackingNumber,
    });

    sendSahulatEmail({
      to: req.user.email,
      subject: `Sahulat Booking Confirmed — ${trackingNumber}`,
      text: `Your booking ${trackingNumber} for ${service.title} on ${finalDate} at ${finalTime} has been received. Total: Rs. ${totalAmount.toLocaleString()}.`,
    });

    const populated = await Booking.findById(booking._id)
      .populate("serviceId", "title titleUr category")
      .populate("providerId", "name phone area")
      .populate("customerId", "name phone area")
      .lean();

    return res.status(201).json({ booking: populated });
  } catch (err) {
    next(err);
  }
}

export async function listMyBookings(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === "customer") {
      filter.customerId = req.user._id;
    } else if (req.user.role === "provider") {
      filter.providerId = req.user._id;
    }

    const bookings = await Booking.find(filter)
      .populate("serviceId", "title titleUr category")
      .populate("providerId", "name phone area")
      .populate("customerId", "name phone area")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ bookings });
  } catch (err) {
    next(err);
  }
}

export async function getBookingById(req, res, next) {
  try {
    const booking = await Booking.findById(req.booking._id)
      .populate("serviceId", "title titleUr category description")
      .populate("providerId", "name phone area")
      .populate("customerId", "name phone area")
      .lean();

    const providerProfile = await ProviderProfile.findOne({
      userId: toIdStr(booking.providerId),
    }).lean();

    return res.json({
      booking: {
        ...booking,
        providerVerified: Boolean(providerProfile?.verifiedBadge),
        providerBusinessName: providerProfile?.businessName || booking.providerId?.name,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateBookingStatus(req, res, next) {
  try {
    const { status, note } = req.body || {};
    const booking = req.booking;

    if (!status) {
      return res.status(400).json({ message: "Target status is required." });
    }

    const allowedNext = VALID_STATUS_TRANSITIONS[booking.status] || [];
    if (!allowedNext.includes(status)) {
      return res.status(400).json({
        message: `Invalid status transition from '${booking.status}' to '${status}'.`,
      });
    }

    if (req.user.role === "customer") {
      if (status !== "Cancelled" || !["Requested", "Accepted"].includes(booking.status)) {
        return res.status(403).json({
          message: "Customers can only cancel bookings in Requested or Accepted status.",
        });
      }
    }

    booking.status = status;

    // Append-only immutable statusHistory entry
    const historyEntry = {
      status,
      timestamp: new Date().toISOString(),
      actorId: req.user._id,
      actorRole: req.user.role,
      actorName: req.user.name,
      note: typeof note === "string" && note.trim() ? note.trim() : `Status updated to ${status}`,
    };
    booking.statusHistory = [...(booking.statusHistory || []), historyEntry];

    // Release availability slot and refund paid wallet balance if cancelled
    if (status === "Cancelled") {
      if (booking.slotId) {
        await AvailabilitySlot.findByIdAndUpdate(booking.slotId, {
          isBooked: false,
          bookingId: null,
        });
      }
      if (booking.paymentStatus === "Paid") {
        const customer = await User.findById(toIdStr(booking.customerId));
        if (customer) {
          customer.walletBalance = Number(customer.walletBalance) + Number(booking.totalAmount);
          await customer.save();
          booking.paymentStatus = "Refunded";
          await WalletTransaction.create({
            userId: customer._id,
            type: "Refund",
            amount: Number(booking.totalAmount),
            balanceAfter: customer.walletBalance,
            idempotencyKey: makeScopedIdempotencyKey(customer._id, `refund-${booking._id}`),
            bookingId: booking._id,
            trackingNumber: booking.trackingNumber,
            description: `Refund for cancelled booking ${booking.trackingNumber}`,
          });
        }
      }
    }

    await booking.save();

    const notifyUserId =
      req.user.role === "provider"
        ? toIdStr(booking.customerId)
        : toIdStr(booking.providerId);

    await Notification.create({
      userId: notifyUserId,
      type: "status",
      title: `Booking ${status}`,
      titleUr: `بکنگ کی صورتحال: ${status}`,
      message: `${booking.trackingNumber} moved to ${status} by ${req.user.name}.`,
      messageUr: `بکنگ ${booking.trackingNumber} اب ${status} مرحلے میں ہے۔`,
      bookingId: booking._id,
      trackingNumber: booking.trackingNumber,
    });

    const targetUser = await User.findById(notifyUserId).lean();
    if (targetUser?.email) {
      sendSahulatEmail({
        to: targetUser.email,
        subject: `Sahulat Update — ${booking.trackingNumber} is now ${status}`,
        text: `Assalam-o-Alaikum ${targetUser.name},\n\nBooking ${booking.trackingNumber} has moved to '${status}' (updated by ${req.user.name}).`,
      });
    }

    const populated = await Booking.findById(booking._id)
      .populate("serviceId", "title titleUr category")
      .populate("providerId", "name phone area")
      .populate("customerId", "name phone area")
      .lean();

    return res.json({ booking: populated });
  } catch (err) {
    next(err);
  }
}

export async function flagBookingDispute(req, res, next) {
  try {
    const { reason, details } = req.body || {};
    const booking = req.booking;
    if (!reason || typeof reason !== "string") {
      return res.status(400).json({ message: "Dispute or re-check reason is required." });
    }

    booking.disputeFlag = {
      isFlagged: true,
      reason: reason.trim(),
      details: typeof details === "string" ? details.trim() : "",
      status: "Open",
      raisedByRole: req.user.role,
      raisedAt: new Date().toISOString(),
      resolutionNote: "",
      resolvedAt: null,
    };

    booking.statusHistory = [
      ...(booking.statusHistory || []),
      {
        status: booking.status,
        timestamp: new Date().toISOString(),
        actorId: req.user._id,
        actorRole: req.user.role,
        actorName: req.user.name,
        note: `Issue flagged for review: ${reason.trim()}`,
      },
    ];

    await booking.save();

    const admins = await User.find({ role: "admin" }).lean();
    for (const admin of admins) {
      await Notification.create({
        userId: admin._id,
        type: "dispute",
        title: `Dispute Flagged: ${booking.trackingNumber}`,
        titleUr: `تنازعہ رپورٹ: ${booking.trackingNumber}`,
        message: `${req.user.name} (${req.user.role}) flagged: ${reason.trim()}`,
        messageUr: `${req.user.name} نے مسئلہ رپورٹ کیا: ${reason.trim()}`,
        bookingId: booking._id,
        trackingNumber: booking.trackingNumber,
      });
    }

    return res.json({ booking });
  } catch (err) {
    next(err);
  }
}

export async function submitReview(req, res, next) {
  try {
    const { rating, comment } = req.body || {};
    const booking = req.booking;

    if (req.user.role !== "customer" || toIdStr(booking.customerId) !== String(req.user._id)) {
      return res.status(403).json({ message: "Only the customer who booked can leave a review." });
    }
    if (booking.status !== "Completed") {
      return res.status(400).json({ message: "Reviews can only be submitted after booking completion." });
    }
    if (booking.hasReview) {
      return res.status(409).json({ message: "A review has already been submitted for this booking." });
    }

    const numRating = Number(rating);
    if (Number.isNaN(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ message: "Rating must be between 1 and 5." });
    }

    const review = await Review.create({
      bookingId: booking._id,
      customerId: req.user._id,
      providerId: toIdStr(booking.providerId),
      serviceId: toIdStr(booking.serviceId),
      rating: numRating,
      comment: typeof comment === "string" ? comment.trim() : "",
    });

    booking.hasReview = true;
    await booking.save();

    // Recalculate provider rating aggregation
    const providerReviews = await Review.find({ providerId: toIdStr(booking.providerId) }).lean();
    const total = providerReviews.reduce((acc, r) => acc + Number(r.rating), 0);
    const avg = providerReviews.length > 0 ? Number((total / providerReviews.length).toFixed(2)) : 0;

    const profile = await ProviderProfile.findOne({ userId: toIdStr(booking.providerId) });
    if (profile) {
      profile.ratingAvg = avg;
      profile.reviewCount = providerReviews.length;
      await profile.save();
    }

    return res.status(201).json({ review, ratingAvg: avg, reviewCount: providerReviews.length });
  } catch (err) {
    next(err);
  }
}

export async function getPublicTracking(req, res, next) {
  try {
    const trackingNumber = String(req.params.trackingNumber || "").trim().toUpperCase();
    const booking = await Booking.findOne({ trackingNumber })
      .populate("serviceId", "title titleUr category")
      .populate("providerId", "name")
      .lean();

    if (!booking) {
      return res.status(404).json({ message: "Tracking code not found." });
    }

    const providerProfile = await ProviderProfile.findOne({
      userId: toIdStr(booking.providerId),
    }).lean();

    // Safe, anonymized public view — zero private customer PII (no address, phone, or email)
    return res.json({
      tracking: {
        trackingNumber: booking.trackingNumber,
        category: booking.category,
        serviceTitle: booking.serviceId?.title || booking.category,
        serviceTitleUr: booking.serviceId?.titleUr || "",
        area: booking.area,
        scheduledDate: booking.scheduledDate,
        scheduledTime: booking.scheduledTime,
        estimatedEtaMinutes: booking.estimatedEtaMinutes,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        providerDisplayName: providerProfile?.businessName || (booking.providerId?.name ? booking.providerId.name.split(" ")[0] : "Verified Partner"),
        providerVerified: Boolean(providerProfile?.verifiedBadge),
        statusHistory: (booking.statusHistory || []).map((h) => ({
          status: h.status,
          timestamp: h.timestamp,
          actorRole: h.actorRole,
          note: h.note,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getBookingReceipt(req, res, next) {
  try {
    const booking = await Booking.findById(req.booking._id)
      .populate("serviceId", "title titleUr category")
      .populate("providerId", "name area")
      .populate("customerId", "name area")
      .lean();

    const origin = `${req.protocol}://${req.get("host")}`;
    const { trackingUrl, qrDataUrl } = await generateTrackingQrDataUrl(
      booking.trackingNumber,
      origin
    );

    return res.json({
      receipt: {
        receiptNumber: booking.receiptNumber,
        trackingNumber: booking.trackingNumber,
        issuedAt: booking.createdAt,
        customerName: booking.customerId?.name,
        providerName: booking.providerId?.name,
        serviceTitle: booking.serviceId?.title,
        category: booking.category,
        area: booking.area,
        scheduledDate: booking.scheduledDate,
        scheduledTime: booking.scheduledTime,
        basePrice: booking.basePrice,
        platformFee: booking.platformFee,
        totalAmount: booking.totalAmount,
        paymentStatus: booking.paymentStatus,
        paymentMethod: booking.paymentMethod,
        status: booking.status,
        trackingUrl,
        qrDataUrl,
      },
    });
  } catch (err) {
    next(err);
  }
}
