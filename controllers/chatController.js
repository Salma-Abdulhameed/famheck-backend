import Message from "../models/Message.js";
import Notification from "../models/Notification.js";

function toIdStr(val) {
  if (!val) return "";
  if (typeof val === "object" && val._id) return String(val._id);
  return String(val);
}

export async function getBookingMessages(req, res, next) {
  try {
    const booking = req.booking;
    const { since } = req.query;
    const filter = { bookingId: booking._id };
    if (since && !Number.isNaN(Date.parse(String(since)))) {
      filter.createdAt = { $gt: new Date(String(since)).toISOString() };
    }

    const messages = await Message.find(filter).sort({ createdAt: 1 }).lean();

    // Mark messages sent to current user as read
    await Message.updateMany(
      { bookingId: booking._id, recipientId: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );

    return res.json({ messages });
  } catch (err) {
    next(err);
  }
}

export async function sendBookingMessage(req, res, next) {
  try {
    const booking = req.booking;
    const { body } = req.body || {};
    if (!body || typeof body !== "string" || !body.trim()) {
      return res.status(400).json({ message: "Message body cannot be empty." });
    }

    const customerId = toIdStr(booking.customerId);
    const providerId = toIdStr(booking.providerId);
    const senderId = String(req.user._id);

    const recipientId = senderId === customerId ? providerId : customerId;

    const message = await Message.create({
      bookingId: booking._id,
      senderId,
      senderRole: req.user.role,
      senderName: req.user.name,
      recipientId,
      body: body.trim().slice(0, 1500),
      isRead: false,
    });

    await Notification.create({
      userId: recipientId,
      type: "chat",
      title: `Message on ${booking.trackingNumber}`,
      titleUr: `بکنگ ${booking.trackingNumber} پر نیا پیغام`,
      message: `${req.user.name}: ${body.trim().slice(0, 80)}`,
      messageUr: `${req.user.name}: ${body.trim().slice(0, 80)}`,
      bookingId: booking._id,
      trackingNumber: booking.trackingNumber,
    });

    return res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
}
