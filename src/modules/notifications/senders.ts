import nodemailer from "nodemailer";
import { prisma } from "@/infrastructure/database/prisma";
import { logger } from "@/lib/logger";
import { NotificationStatus } from "@/generated/prisma/client";

export interface NotificationSender {
  channel: "EMAIL" | "IN_APP" | "WEB_PUSH";
  send(notificationId: string): Promise<void>;
}

const inAppSender: NotificationSender = {
  channel: "IN_APP",
  async send(notificationId) {
    await prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: NotificationStatus.SENT,
        sentAt: new Date(),
      },
    });
  },
};

const emailSender: NotificationSender = {
  channel: "EMAIL",
  async send(notificationId) {
    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
      include: { user: true, search: true },
    });
    if (!notification) return;

    if (process.env.DEBUG_NOTIFICATION_MODE === "true") {
      logger.info("NOTIFICATION WOULD BE SENT", {
        stage: "NOTIFICATION",
        notificationId,
        type: "EMAIL",
        recipient: notification.user.email,
        subject: notification.title,
        payload: notification.payload,
        searchId: notification.searchId ?? undefined,
      });
      await prisma.notification.update({
        where: { id: notificationId },
        data: {
          status: NotificationStatus.SKIPPED,
          errorMessage: "DEBUG_NOTIFICATION_MODE — email not sent",
          sentAt: new Date(),
        },
      });
      return;
    }

    const host = process.env.SMTP_HOST;
    if (!host) {
      await prisma.notification.update({
        where: { id: notificationId },
        data: {
          status: NotificationStatus.SKIPPED,
          errorMessage: "SMTP not configured",
        },
      });
      return;
    }

    const transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: false,
      auth:
        process.env.SMTP_USER && process.env.SMTP_PASSWORD
          ? {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASSWORD,
            }
          : undefined,
    });

    const payload = (notification.payload ?? {}) as Record<string, unknown>;
    const previous = Number(payload.previousPrice ?? 0);
    const current = Number(payload.currentPrice ?? 0);
    const drop = Number(payload.dropPercent ?? 0);
    const economy = previous > 0 ? previous - current : 0;

    const html = `
      <h2>🔥 Passagem caiu de preço</h2>
      <p><strong>Origem:</strong> ${payload.origin ?? notification.search?.origin ?? "—"}</p>
      <p><strong>Destino:</strong> ${payload.destination ?? notification.search?.destination ?? "—"}</p>
      <p><strong>Data:</strong> ${payload.departureDate ?? "—"}</p>
      <p><strong>Preço anterior:</strong> R$ ${previous.toFixed(2)}</p>
      <p><strong>Preço atual:</strong> R$ ${current.toFixed(2)}</p>
      <p><strong>Economia:</strong> R$ ${economy.toFixed(2)}</p>
      <p><strong>Queda:</strong> ${drop.toFixed(2)}%</p>
      <p><strong>Deal Score:</strong> ${payload.dealScore ?? "—"}/100</p>
      <p><strong>Fonte:</strong> ${payload.providerSlug ?? "—"}</p>
      <p><a href="${process.env.APP_URL ?? "http://localhost:3000"}/dashboard/search/${notification.searchId}">Ver passagem</a></p>
    `;

    await transporter.sendMail({
      from: process.env.SMTP_FROM ?? "Flight Monitor <noreply@localhost>",
      to: notification.user.email,
      subject: notification.title || "🔥 Passagem caiu de preço",
      html,
      text: notification.body,
    });

    await prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: NotificationStatus.SENT,
        sentAt: new Date(),
      },
    });

    logger.info("notification_email_sent", { notificationId });
  },
};

const webPushSender: NotificationSender = {
  channel: "WEB_PUSH",
  async send(notificationId) {
    if (!process.env.WEB_PUSH_PUBLIC_KEY || !process.env.WEB_PUSH_PRIVATE_KEY) {
      await prisma.notification.update({
        where: { id: notificationId },
        data: {
          status: NotificationStatus.SKIPPED,
          errorMessage: "Web Push not configured",
        },
      });
      return;
    }
    // Subscription storage ready for future; mark skipped until clients register
    await prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: NotificationStatus.SKIPPED,
        errorMessage: "No web push subscriptions registered",
      },
    });
  },
};

export async function dispatchNotification(notificationId: string) {
  const notification = await prisma.notification.findUnique({
    where: { id: notificationId },
  });
  if (!notification) return;
  if (notification.status === NotificationStatus.SENT) return;

  try {
    if (notification.channel === "IN_APP") {
      await inAppSender.send(notificationId);
    } else if (notification.channel === "EMAIL") {
      await emailSender.send(notificationId);
    } else if (notification.channel === "WEB_PUSH") {
      await webPushSender.send(notificationId);
    } else {
      await prisma.notification.update({
        where: { id: notificationId },
        data: {
          status: NotificationStatus.SKIPPED,
          errorMessage: `Channel ${notification.channel} not implemented`,
        },
      });
    }
  } catch (error) {
    await prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: NotificationStatus.FAILED,
        errorMessage: error instanceof Error ? error.message : "send failed",
      },
    });
    logger.error("notification_send_failed", {
      notificationId,
      message: error instanceof Error ? error.message : "unknown",
    });
  }
}
