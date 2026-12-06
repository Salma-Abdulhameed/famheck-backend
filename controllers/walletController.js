import User from "../models/User.js";
import Booking from "../models/Booking.js";
import WalletTransaction from "../models/WalletTransaction.js";
import Notification from "../models/Notification.js";
import {
  extractIdempotencyKey,
  findIdempotentTransaction,
  makeScopedIdempotencyKey,
} from "../utils/idempotencyHelper.js";

function toIdStr(val) {
  if (!val) return "";
  if (typeof val === "object" && val._id) return String(val._id);
  return String(val);
}

export async function getWallet(req, res, next) {
  try {
    const user = await User.findById(req.user._id).select("-passwordHash").lean();
    const transactions = await WalletTransaction.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.json({
      walletBalance: Number(user?.walletBalance || 0),
      transactions,
    });
  } catch (err) {
    next(err);
  }
}

export async function topUpWallet(req, res, next) {
  try {
    const idempotencyKey = extractIdempotencyKey(req);
    if (!idempotencyKey) {
      return res.status(400).json({
        message: "Idempotency-Key header is required for wallet mutations.",
      });
    }

    const existingTx = await findIdempotentTransaction(req.user._id, idempotencyKey);
    if (existingTx) {
      const user = await User.findById(req.user._id).lean();
      return res.status(200).json({
        idempotentReplay: true,
        transaction: existingTx,
        walletBalance: Number(user?.walletBalance || existingTx.balanceAfter),
      });
    }

    const amount = Number(req.body?.amount);
    if (Number.isNaN(amount) || amount < 100 || amount > 100000) {
      return res.status(400).json({
        message: "Top-up amount must be between PKR 100 and PKR 100,000.",
      });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found." });

    user.walletBalance = Number(user.walletBalance || 0) + amount;
    await user.save();

    const tx = await WalletTransaction.create({
      userId: user._id,
      type: "TopUp",
      amount,
      balanceAfter: user.walletBalance,
      idempotencyKey: makeScopedIdempotencyKey(user._id, idempotencyKey),
      description: `Sahulat Wallet Top-Up (Rs. ${amount.toLocaleString()})`,
    });

    return res.status(201).json({
      idempotentReplay: false,
      transaction: tx,
      walletBalance: user.walletBalance,
    });
  } catch (err) {
    next(err);
  }
}

export async function payBookingWithWallet(req, res, next) {
  try {
    const idempotencyKey = extractIdempotencyKey(req);
    if (!idempotencyKey) {
      return res.status(400).json({
        message: "Idempotency-Key header is required to prevent duplicate booking charges.",
      });
    }

    const existingTx = await findIdempotentTransaction(req.user._id, idempotencyKey);
    if (existingTx) {
      const user = await User.findById(req.user._id).lean();
      const booking = await Booking.findById(existingTx.bookingId).lean();
      return res.status(200).json({
        idempotentReplay: true,
        transaction: existingTx,
        walletBalance: Number(user?.walletBalance || existingTx.balanceAfter),
        booking,
      });
    }

    const booking = req.booking;
    if (toIdStr(booking.customerId) !== String(req.user._id)) {
      return res.status(403).json({ message: "You can only pay for your own bookings." });
    }
    if (booking.paymentStatus === "Paid") {
      return res.status(409).json({ message: "This booking has already been paid." });
    }
    if (booking.status === "Cancelled") {
      return res.status(400).json({ message: "Cannot pay for a cancelled booking." });
    }

    const user = await User.findById(req.user._id);
    const totalAmount = Number(booking.totalAmount);
    if (Number(user.walletBalance) < totalAmount) {
      return res.status(400).json({
        message: `Insufficient wallet balance. Need PKR ${totalAmount.toLocaleString()}, available PKR ${Number(user.walletBalance).toLocaleString()}.`,
      });
    }

    user.walletBalance = Number(user.walletBalance) - totalAmount;
    await user.save();

    booking.paymentStatus = "Paid";
    booking.statusHistory = [
      ...(booking.statusHistory || []),
      {
        status: booking.status,
        timestamp: new Date().toISOString(),
        actorId: user._id,
        actorRole: user.role,
        actorName: user.name,
        note: `Paid PKR ${totalAmount.toLocaleString()} via Sahulat Wallet`,
      },
    ];
    await booking.save();

    const tx = await WalletTransaction.create({
      userId: user._id,
      type: "BookingPayment",
      amount: -totalAmount,
      balanceAfter: user.walletBalance,
      idempotencyKey: makeScopedIdempotencyKey(user._id, idempotencyKey),
      bookingId: booking._id,
      trackingNumber: booking.trackingNumber,
      description: `Payment for ${booking.trackingNumber}`,
    });

    await Notification.create({
      userId: toIdStr(booking.providerId),
      type: "wallet",
      title: `Payment Received (${booking.trackingNumber})`,
      titleUr: `ادائیگی موصول (${booking.trackingNumber})`,
      message: `Customer completed Sahulat Wallet payment of PKR ${totalAmount.toLocaleString()}.`,
      messageUr: `کسٹمر نے PKR ${totalAmount.toLocaleString()} کی ادائیگی مکمل کر دی ہے۔`,
      bookingId: booking._id,
      trackingNumber: booking.trackingNumber,
    });

    return res.status(201).json({
      idempotentReplay: false,
      transaction: tx,
      walletBalance: user.walletBalance,
      booking,
    });
  } catch (err) {
    next(err);
  }
}
