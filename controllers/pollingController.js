import Booking from "../models/Booking.js";
import Notification from "../models/Notification.js";
import Message from "../models/Message.js";

export async function pollUpdates(req, res, next) {
  try {
    const sinceParam = req.query.since ? String(req.query.since) : null;
    const bookingId = req.query.bookingId ? String(req.query.bookingId) : null;
    const sinceDate = sinceParam && !Number.isNaN(Date.parse(sinceParam))
      ? new Date(sinceParam).toISOString()
      : null;

    const notifFilter = { userId: req.user._id };
    if (sinceDate) notifFilter.createdAt = { $gt: sinceDate };

    const newNotifications = await Notification.find(notifFilter)
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const unreadNotificationCount = await Notification.countDocuments({
      userId: req.user._id,
      isRead: false,
    });

    const bookingFilter = {};
    if (req.user.role === "customer") bookingFilter.customerId = req.user._id;
    if (req.user.role === "provider") bookingFilter.providerId = req.user._id;
    if (sinceDate) bookingFilter.updatedAt = { $gt: sinceDate };

    const updatedBookings = await Booking.find(bookingFilter)
      .populate("serviceId", "title titleUr category")
      .populate("providerId", "name phone area")
      .populate("customerId", "name phone area")
      .sort({ updatedAt: -1 })
      .limit(25)
      .lean();

    let newMessages = [];
    if (bookingId) {
      const msgFilter = { bookingId };
      if (sinceDate) msgFilter.createdAt = { $gt: sinceDate };
      newMessages = await Message.find(msgFilter).sort({ createdAt: 1 }).lean();
    }

    const unreadChatCount = await Message.countDocuments({
      recipientId: req.user._id,
      isRead: false,
    });

    return res.json({
      serverTime: new Date().toISOString(),
      notifications: newNotifications,
      unreadNotificationCount,
      unreadChatCount,
      updatedBookings,
      newMessages,
    });
  } catch (err) {
    next(err);
  }
}

export async function getNotifications(req, res, next) {
  try {
    const notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();
    const unreadCount = await Notification.countDocuments({
      userId: req.user._id,
      isRead: false,
    });
    return res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const notif = await Notification.findById(req.params.id);
    if (!notif || String(notif.userId) !== String(req.user._id)) {
      return res.status(404).json({ message: "Notification not found." });
    }
    notif.isRead = true;
    await notif.save();
    return res.json({ notification: notif });
  } catch (err) {
    next(err);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    await Notification.updateMany({ userId: req.user._id, isRead: false }, { $set: { isRead: true } });
    return res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
