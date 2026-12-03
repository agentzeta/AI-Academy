import { Router, json, raw } from "express";
import { createHmac } from "node:crypto";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { ah, ok } from "../../lib/http.js";
import { safeEqual } from "../../lib/crypto.js";
import { badRequest, notFound, unavailable } from "../../lib/errors.js";
import { audit } from "../../lib/audit.js";
import { logger } from "../../lib/logger.js";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { queues } from "../../workers/queues.js";

export const paymentsRouter = Router();

/** Razorpay webhook — mounted with a raw body parser so the HMAC is computed over exact bytes. Idempotent. */
paymentsRouter.post("/webhooks/razorpay", raw({ type: "application/json", limit: "1mb" }), ah(async (req, res) => {
  if (!env.RAZORPAY_WEBHOOK_SECRET) throw unavailable("Payments aren't configured.");
  const sig = req.get("x-razorpay-signature") ?? "";
  const expected = createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET).update(req.body as Buffer).digest("hex");
  if (!safeEqual(sig, expected)) { logger.warn("razorpay webhook signature mismatch"); return res.status(400).json({ success: false, error: { code: "BAD_SIGNATURE", message: "Invalid signature." } }); }
  const eventId = req.get("x-razorpay-event-id"); if (!eventId) throw badRequest("Missing event id.");
  const seen = await prisma.webhookEvent.findUnique({ where: { id: eventId } });
  if (seen) return ok(res, { duplicate: true });

  const event = JSON.parse((req.body as Buffer).toString("utf8")) as { event: string; payload: { payment?: { entity: { id: string; order_id: string; amount: number } } } };
  const p = event.payload.payment?.entity;
  await prisma.$transaction(async (tx) => {
    await tx.webhookEvent.create({ data: { id: eventId, source: "razorpay" } });
    if (!p) return;
    const pay = await tx.payment.findUnique({ where: { razorpayOrderId: p.order_id } });
    if (!pay) { logger.warn({ order: p.order_id }, "webhook for unknown order"); return; }
    if (event.event === "payment.captured" && pay.status !== "paid") {
      if (p.amount !== pay.amountPaise) throw badRequest("Amount mismatch.");
      await tx.payment.update({ where: { id: pay.id }, data: { status: "paid", razorpayPaymentId: p.id, raw: event as object } });
      await tx.enrollment.update({ where: { id: pay.enrollmentId }, data: { status: "ACTIVE" } });
    } else if (event.event === "payment.failed") {
      await tx.payment.update({ where: { id: pay.id }, data: { status: "failed", raw: event as object } });
    }
  });
  if (event.event === "payment.captured") await queues.email.add("payment-receipt", { orderId: p?.order_id });
  ok(res, { received: true });
}));

/** Create an order for a pending enrollment. */
paymentsRouter.post("/payments/orders", json({ limit: "16kb" }), authenticate, validate({ body: z.object({ enrollmentId: z.string().uuid() }) }), ah(async (req, res) => {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) throw unavailable("Payments aren't configured.");
  const enr = await prisma.enrollment.findFirst({ where: { id: req.body.enrollmentId, userId: req.user!.id, status: "PENDING_PAYMENT" }, include: { program: true } });
  if (!enr) throw notFound("That enrollment");
  const r = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Basic " + Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64") },
    body: JSON.stringify({ amount: enr.program.priceInrPaise, currency: "INR", receipt: enr.id.slice(0, 40), notes: { enrollmentId: enr.id } })
  });
  if (!r.ok) throw unavailable("We couldn't start the payment. Try again in a minute.");
  const order = await r.json() as { id: string; amount: number };
  await prisma.payment.create({ data: { enrollmentId: enr.id, razorpayOrderId: order.id, amountPaise: order.amount } });
  await audit(req, "payment.order", "enrollment", enr.id);
  ok(res, { orderId: order.id, amount: order.amount, currency: "INR", keyId: env.RAZORPAY_KEY_ID }, undefined, 201);
}));
