import { Router } from "express";
import { randomUUID } from "node:crypto";
import { route } from "../lib/route";
import { verifyWebhookSignature } from "../workflows/webhooks/signature";
import { normalizeEvent } from "../workflows/webhooks/normalize";
import { workflowStore } from "../workflows/store";
import { workflowQueue } from "../workflows/queue";
import { saveRecord, deleteRecord } from "../db";
export const webhookRoutes = Router();
for (const provider of ["github", "gitlab", "vercel"] as const) {
  webhookRoutes.post(
    "/" + provider,
    route(async (req, res) => {
      const config = await workflowStore.getIntegration(provider);
      const secret =
        config?.webhookSecret ||
        process.env[provider.toUpperCase() + "_WEBHOOK_SECRET"];
      if (!secret && process.env.NODE_ENV === "production")
        return res
          .status(503)
          .json({ error: "Configure a webhook secret first" });
      if (secret && !verifyWebhookSignature(provider, req, secret))
        return res.status(401).json({ error: "Invalid webhook signature" });
      const header =
        provider === "github"
          ? req.get("x-github-event")
          : provider === "gitlab"
            ? req.get("x-gitlab-event")
            : req.body?.type;
      if (!header) return res.status(400).json({ error: "Missing event type" });
      const event = normalizeEvent(provider, header, req.body);
      if(config?.metadata?.acceptDeliveries===false || (config?.events.length && !config.events.includes(event.eventType))) return res.status(202).json({received:true,ignored:true});
      const delivery =
        provider === "github"
          ? req.get("x-github-delivery") || req.body.delivery_id
          : provider === "gitlab"
            ? req.get("x-gitlab-event-uuid") || req.body.event_id
            : req.body.id;
      event.id = String(delivery || event.id || randomUUID());
      const key = provider + "-" + event.id;
      if (
        !(await saveRecord(
          "deliveries",
          key,
          { receivedAt: event.receivedAt },
          true,
        ))
      )
        return res.json({ received: true, duplicate: true });
      try {
        await workflowQueue.add(provider + "-event", event, { jobId: key });
      } catch (error) {
        await deleteRecord("deliveries", key);
        throw error;
      }
      await workflowStore.recordDelivery(provider);
      res.json({
        received: true,
        provider,
        eventType: event.eventType,
        eventId: event.id,
        repository: event.repository.fullName,
      });
    }),
  );
}
export default webhookRoutes;
