import { useState, useCallback } from "react";
import AppLayout from "@/components/layout/AppLayout";
import {
  useListAutomations,
  useRunAutomation,
  getListAutomationsQueryKey,
} from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  Play, Clock, Zap, CheckCircle2, AlertCircle,
  Users, CalendarClock, Building2, UserCheck, AlertTriangle, Loader2,
} from "lucide-react";
import { formatDistanceToNow, parseISO, format } from "date-fns";

const ASSIGN_KEY = "assign_meeting_leads";

function authFetch(path: string, init?: RequestInit) {
  const token = localStorage.getItem("crm_token");
  return fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
}

type PreviewLead = {
  leadId: number;
  leadName: string;
  company: string | null;
  currentOwnerId: number | null;
  currentOwnerName: string | null;
  meetingId: number;
  meetingTitle: string;
  meetingStart: string;
};

type SalesMember = { id: number; name: string; role: string };

type PreviewData = { leads: PreviewLead[]; salesTeam: SalesMember[] };

function initials(name: string) {
  return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
}

function roleBadgeColor(role: string) {
  if (role === "CEO" || role === "Admin") return "bg-purple-100 text-purple-700";
  if (role === "Sales_Rep") return "bg-blue-100 text-blue-700";
  if (role === "Closer") return "bg-orange-100 text-orange-700";
  if (role === "Marketing_Manager") return "bg-pink-100 text-pink-700";
  return "bg-gray-100 text-gray-600";
}

export default function AutomationsPage() {
  const { data: automations, isLoading } = useListAutomations();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [assignments, setAssignments] = useState<Record<number, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [globalUserId, setGlobalUserId] = useState<string>("");

  const { data: preview, isLoading: previewLoading, refetch: refetchPreview } = useQuery<PreviewData>({
    queryKey: ["meeting-leads-preview"],
    queryFn: () => authFetch("/api/automations/assign_meeting_leads/preview").then((r) => r.json()),
    enabled: dialogOpen,
    staleTime: 0,
  });

  const runAutomation = useRunAutomation({
    mutation: {
      onSuccess: (run) => {
        qc.invalidateQueries({ queryKey: getListAutomationsQueryKey() });
        if (run.status === "success") {
          toast({ title: "Automation finished", description: run.message ?? `${run.itemsAffected} item(s) affected` });
        } else {
          toast({ title: "Automation error", description: run.message ?? "Unknown error", variant: "destructive" });
        }
      },
      onError: () => toast({ title: "Couldn't run automation", variant: "destructive" }),
    },
  });

  const runningKey = runAutomation.isPending ? runAutomation.variables?.key : undefined;

  const openDialog = useCallback(() => {
    setAssignments({});
    setGlobalUserId("");
    setDialogOpen(true);
  }, []);

  function applyGlobalUser(uid: string) {
    setGlobalUserId(uid);
    if (!uid || !preview?.leads) return;
    const id = Number(uid);
    const next: Record<number, number> = {};
    for (const l of preview.leads) next[l.leadId] = id;
    setAssignments(next);
  }

  async function handleConfirm() {
    const list = Object.entries(assignments).map(([lid, uid]) => ({
      leadId: Number(lid),
      userId: uid,
    }));
    if (!list.length) {
      toast({ title: "هیچ lead‌ای انتخاب نشده", description: "حداقل یک lead رو assign کن", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch("/api/automations/assign_meeting_leads/assign", {
        method: "POST",
        body: JSON.stringify({ assignments: list }),
      });
      const data = await res.json();
      qc.invalidateQueries({ queryKey: getListAutomationsQueryKey() });
      setDialogOpen(false);
      toast({
        title: `${data.assigned} lead${data.assigned !== 1 ? "s" : ""} assigned`,
        description: data.details?.map((d: { leadName: string; userName: string }) => `${d.leadName} → ${d.userName}`).join(" · ") ?? "",
      });
    } catch {
      toast({ title: "Assignment failed", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  }

  const assignedCount = Object.keys(assignments).length;
  const totalLeads = preview?.leads?.length ?? 0;

  return (
    <AppLayout>
      <div className="p-6 space-y-5">
        <div>
          <h1 className="text-lg font-bold">Automation Engine</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Automated workflows that grow sales — follow-ups, alerts, scoring and reporting.
          </p>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-44 w-full" />)}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {automations?.map((a) => {
              const lastRun = a.lastRun ?? null;
              const isEvent = a.trigger === "event";
              const isAssign = a.key === ASSIGN_KEY;
              const busy = runningKey === a.key;
              return (
                <Card key={a.key} className="flex flex-col">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <CardTitle className="text-base">{a.name}</CardTitle>
                      <Badge variant="outline" className="gap-1 shrink-0">
                        {isEvent ? <Zap className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        {isEvent ? "Event" : "Scheduled"}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{a.description}</p>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="w-3.5 h-3.5" />
                      {a.schedule}
                    </div>
                    {lastRun ? (
                      <div className="flex items-start gap-1.5 text-xs">
                        {lastRun.status === "success"
                          ? <CheckCircle2 className="w-3.5 h-3.5 text-green-500 mt-0.5 shrink-0" />
                          : <AlertCircle className="w-3.5 h-3.5 text-red-500 mt-0.5 shrink-0" />}
                        <div className="text-muted-foreground">
                          <span className="text-foreground">{lastRun.message ?? lastRun.status}</span>
                          {" · "}
                          {formatDistanceToNow(parseISO(lastRun.ranAt), { addSuffix: true })}
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">Never run yet</div>
                    )}
                    {!isEvent && (
                      isAssign ? (
                        <Button size="sm" variant="outline" className="w-full" onClick={openDialog}>
                          <Users className="w-3.5 h-3.5 mr-1.5" />
                          Assign Meeting Leads
                        </Button>
                      ) : (
                        <Button
                          size="sm" variant="outline" className="w-full"
                          disabled={busy}
                          onClick={() => runAutomation.mutate({ key: a.key })}
                        >
                          <Play className="w-3.5 h-3.5 mr-1.5" />
                          {busy ? "Running…" : "Run now"}
                        </Button>
                      )
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Assignment Dialog ── */}
      <Dialog open={dialogOpen} onOpenChange={(o) => { if (!submitting) setDialogOpen(o); }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col gap-0 p-0">
          <DialogHeader className="px-6 pt-6 pb-4 shrink-0">
            <DialogTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="w-4 h-4 text-primary" />
              Assign Meeting Leads to Sales Team
            </DialogTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Leads with upcoming meetings (next 7 days) that need a sales rep assigned.
            </p>
          </DialogHeader>

          <Separator />

          {/* Global assign bar */}
          <div className="px-6 py-3 bg-muted/40 shrink-0 flex items-center gap-3">
            <span className="text-sm font-medium shrink-0">Assign all to:</span>
            <Select value={globalUserId} onValueChange={applyGlobalUser}>
              <SelectTrigger className="h-8 text-sm flex-1">
                <SelectValue placeholder="Pick a team member for all leads…" />
              </SelectTrigger>
              <SelectContent>
                {preview?.salesTeam?.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    <div className="flex items-center gap-2">
                      <span>{u.name}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${roleBadgeColor(u.role)}`}>
                        {u.role.replace(/_/g, " ")}
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Separator />

          {/* Lead list */}
          <div className="flex-1 overflow-y-auto">
            {previewLoading ? (
              <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm">Loading leads…</span>
              </div>
            ) : !preview?.leads?.length ? (
              <div className="flex flex-col items-center justify-center py-12 gap-2 text-muted-foreground">
                <CheckCircle2 className="w-8 h-8 text-green-400" />
                <p className="text-sm font-medium">No unassigned meeting leads</p>
                <p className="text-xs">All leads with upcoming meetings already have a sales rep.</p>
              </div>
            ) : (
              <div className="divide-y">
                {preview.leads.map((lead) => {
                  const assigned = assignments[lead.leadId];
                  const assignedUser = preview.salesTeam.find((u) => u.id === assigned);
                  const hasOwner = !!lead.currentOwnerName;
                  return (
                    <div key={lead.leadId} className="px-6 py-4 flex items-start gap-4 hover:bg-muted/30 transition-colors">
                      {/* Avatar */}
                      <Avatar className="w-9 h-9 shrink-0 mt-0.5">
                        <AvatarFallback className="text-xs bg-primary/10 text-primary font-semibold">
                          {initials(lead.leadName)}
                        </AvatarFallback>
                      </Avatar>

                      {/* Lead info */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm truncate">{lead.leadName}</span>
                          {hasOwner && (
                            <span className="text-[10px] bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded-full shrink-0">
                              Already assigned
                            </span>
                          )}
                        </div>
                        {lead.company && (
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Building2 className="w-3 h-3" />
                            {lead.company}
                          </div>
                        )}
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <CalendarClock className="w-3 h-3" />
                          <span className="font-medium text-foreground">{lead.meetingTitle}</span>
                          <span>·</span>
                          <span>{lead.meetingStart ? format(new Date(lead.meetingStart), "EEE, MMM d · h:mm a") : "—"}</span>
                        </div>
                        {lead.currentOwnerName && (
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <UserCheck className="w-3 h-3" />
                            Current: {lead.currentOwnerName}
                          </div>
                        )}
                      </div>

                      {/* User selector */}
                      <div className="shrink-0 w-48">
                        <Select
                          value={assigned ? String(assigned) : ""}
                          onValueChange={(val) =>
                            setAssignments((prev) => ({ ...prev, [lead.leadId]: Number(val) }))
                          }
                        >
                          <SelectTrigger className={`h-8 text-xs ${assigned ? "border-primary/50 bg-primary/5" : "border-dashed"}`}>
                            <SelectValue placeholder="Assign to…" />
                          </SelectTrigger>
                          <SelectContent>
                            {preview.salesTeam.map((u) => (
                              <SelectItem key={u.id} value={String(u.id)}>
                                <div className="flex items-center gap-2">
                                  <Avatar className="w-5 h-5">
                                    <AvatarFallback className="text-[9px]">{initials(u.name)}</AvatarFallback>
                                  </Avatar>
                                  <span>{u.name}</span>
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {assignedUser && (
                          <p className="text-[10px] text-primary mt-1 text-right">→ {assignedUser.name}</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <Separator />

          {/* Footer */}
          <div className="px-6 py-4 shrink-0 flex items-center justify-between gap-4">
            <div className="text-sm text-muted-foreground">
              {totalLeads > 0 && (
                assignedCount === 0
                  ? <span className="flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 text-yellow-500" /> No leads assigned yet</span>
                  : <span className="text-green-600 font-medium">{assignedCount} of {totalLeads} lead{totalLeads !== 1 ? "s" : ""} ready to assign</span>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setDialogOpen(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={assignedCount === 0 || submitting}
                onClick={handleConfirm}
              >
                {submitting
                  ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />Assigning…</>
                  : <><UserCheck className="w-3.5 h-3.5 mr-1.5" />Confirm Assignments</>
                }
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
