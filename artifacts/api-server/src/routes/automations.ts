import { Router } from "express";
import { requireAuth, isAdmin } from "../middlewares/auth";
import { listAutomations, runAutomation, previewMeetingLeads, assignMeetingLeadsManual } from "../lib/automations";

const router = Router();

// Admin-only: the Automation Engine is an operations control panel.
router.get("/automations", requireAuth, async (req, res) => {
  if (!isAdmin(req.user!.role)) {
    res.status(403).json({ error: "Only CEO/Admin can view automations" }); return;
  }
  res.json(await listAutomations());
});

// Preview which leads would be affected by the assign_meeting_leads automation
router.get("/automations/assign_meeting_leads/preview", requireAuth, async (req, res) => {
  if (!isAdmin(req.user!.role)) {
    res.status(403).json({ error: "Only CEO/Admin can view this" }); return;
  }
  res.json(await previewMeetingLeads());
});

// Manual per-lead assignment (CEO picks exactly who gets what)
router.post("/automations/assign_meeting_leads/assign", requireAuth, async (req, res) => {
  if (!isAdmin(req.user!.role)) {
    res.status(403).json({ error: "Only CEO/Admin can run this" }); return;
  }
  const assignments: { leadId: number; userId: number }[] = req.body?.assignments ?? [];
  if (!Array.isArray(assignments) || assignments.length === 0) {
    res.status(400).json({ error: "assignments array required" }); return;
  }
  try {
    const result = await assignMeetingLeadsManual(assignments);
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Manual assignment failed");
    res.status(500).json({ error: "Assignment failed" });
  }
});

router.post("/automations/:key/run", requireAuth, async (req, res) => {
  if (!isAdmin(req.user!.role)) {
    res.status(403).json({ error: "Only CEO/Admin can run automations" }); return;
  }
  try {
    const params: Record<string, unknown> = req.body && typeof req.body === "object" ? req.body : {};
    const run = await runAutomation(String(req.params.key), params);
    res.json(run);
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "UNKNOWN_AUTOMATION") {
      res.status(404).json({ error: "Unknown automation" }); return;
    }
    if (code === "EVENT_TRIGGERED") {
      res.status(400).json({ error: "This automation runs automatically on an event and cannot be run manually" }); return;
    }
    req.log.error({ err }, "Automation run failed");
    res.status(500).json({ error: "Failed to run automation" });
  }
});

export default router;
