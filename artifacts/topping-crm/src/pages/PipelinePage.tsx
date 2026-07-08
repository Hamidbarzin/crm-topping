import { useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { useListLeads, useLogLeadActivity, useScheduleLeadMeeting, getListLeadsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Phone, Mail, Clock, Building2, CalendarPlus, ClipboardList, Loader2,
  MessageCircle, Download, Printer, Archive, ArchiveRestore,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format, isPast, isToday } from "date-fns";

// ── Stage config ──────────────────────────────────────────────────────────────
const LEAD_STAGES = [
  { key: "new",         label: "New Leads",        color: "border-t-zinc-400",   badge: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20",    dot: "bg-zinc-400" },
  { key: "contacted",   label: "Contacted",         color: "border-t-blue-400",   badge: "bg-blue-500/10 text-blue-400 border-blue-500/20",     dot: "bg-blue-400" },
  { key: "qualified",   label: "Meeting / Qualified", color: "border-t-cyan-400", badge: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",      dot: "bg-cyan-400" },
  { key: "proposal",    label: "Proposal Sent",     color: "border-t-yellow-400", badge: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20", dot: "bg-yellow-400" },
  { key: "negotiation", label: "Negotiation",       color: "border-t-orange-400", badge: "bg-orange-500/10 text-orange-400 border-orange-500/20", dot: "bg-orange-400" },
  { key: "closed_won",  label: "Won",               color: "border-t-green-500",  badge: "bg-green-500/10 text-green-400 border-green-500/20",   dot: "bg-green-500" },
  { key: "closed_lost", label: "Lost",              color: "border-t-red-400",    badge: "bg-red-500/10 text-red-400 border-red-500/20",         dot: "bg-red-400" },
] as const;

type StageKey = typeof LEAD_STAGES[number]["key"];

const STATUS_LABEL: Record<string, string> = {
  new_lead: "New", contacted_email: "Emailed", contacted_call: "Called",
  contacted_linkedin: "LinkedIn", meeting_scheduled: "Meeting Set",
  meeting_done: "Meeting Done", proposal_sent: "Proposal", negotiating: "Negotiating",
  closed_won: "Won", closed_lost: "Lost", not_interested: "Not Interested", nurturing: "Nurturing",
};

const STATUS_COLOR: Record<string, string> = {
  new_lead: "bg-zinc-500/10 text-zinc-400",
  contacted_email: "bg-blue-500/10 text-blue-400",
  contacted_call: "bg-blue-500/10 text-blue-400",
  contacted_linkedin: "bg-indigo-500/10 text-indigo-400",
  meeting_scheduled: "bg-cyan-500/10 text-cyan-400",
  meeting_done: "bg-teal-500/10 text-teal-400",
  proposal_sent: "bg-yellow-500/10 text-yellow-400",
  negotiating: "bg-orange-500/10 text-orange-400",
  closed_won: "bg-green-500/10 text-green-500",
  closed_lost: "bg-red-500/10 text-red-400",
  not_interested: "bg-red-500/10 text-red-400",
  nurturing: "bg-purple-500/10 text-purple-400",
};

const PRIORITY_COLOR: Record<string, string> = {
  HOT: "text-red-400", WARM: "text-yellow-400", COLD: "text-blue-400",
};
const PRIORITY_ICON: Record<string, string> = { HOT: "🔥", WARM: "🟡", COLD: "❄️" };

const VALID_STAGES: StageKey[] = ["new", "contacted", "qualified", "proposal", "negotiation", "closed_won", "closed_lost"];
const ACTIVITY_TYPES = ["call", "email", "meeting", "linkedin_message", "follow_up"];
const labelize = (v: string) => v.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function authFetch(path: string, init?: RequestInit) {
  const token = localStorage.getItem("crm_token");
  return fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.headers ?? {}) },
  });
}

type Lead = NonNullable<ReturnType<typeof useListLeads>["data"]>[number];

// ── Lead card ─────────────────────────────────────────────────────────────────
function LeadCard({ lead, onLogActivity, onScheduleMeeting, onStageChange, onArchive, stageChanging, archiving }: {
  lead: Lead & { isArchived?: boolean };
  onLogActivity: (id: number) => void;
  onScheduleMeeting: (id: number) => void;
  onStageChange: (id: number, stage: StageKey) => void;
  onArchive: (id: number, archive: boolean) => void;
  stageChanging: number | null;
  archiving: number | null;
}) {
  const overdue = lead.nextActionDate && isPast(new Date(lead.nextActionDate)) && !isToday(new Date(lead.nextActionDate));
  const dueToday = lead.nextActionDate && isToday(new Date(lead.nextActionDate));

  return (
    <Card className={cn("border hover:border-primary/40 transition-all group", overdue && "border-red-500/30")}>
      <CardContent className="p-3 space-y-2.5">
        {/* Header */}
        <div className="flex items-start justify-between gap-1">
          <div className="min-w-0">
            <div className="font-semibold text-sm leading-tight truncate">{lead.name}</div>
            {lead.companyName && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                <Building2 className="w-3 h-3 shrink-0" />
                <span className="truncate">{lead.companyName}</span>
              </div>
            )}
          </div>
          {lead.priority && (
            <span className={cn("text-xs shrink-0 font-bold", PRIORITY_COLOR[lead.priority])}>
              {PRIORITY_ICON[lead.priority]}
            </span>
          )}
        </div>

        {/* Status badge */}
        {lead.status && (
          <span className={cn("inline-block text-[10px] px-1.5 py-0.5 rounded font-medium", STATUS_COLOR[lead.status] ?? "bg-zinc-500/10 text-zinc-400")}>
            {STATUS_LABEL[lead.status] ?? lead.status}
          </span>
        )}

        {/* Contact info */}
        <div className="space-y-1">
          {lead.phone && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Phone className="w-3 h-3 shrink-0" />
              <a href={`tel:${lead.phone}`} className="hover:text-foreground truncate" onClick={e => e.stopPropagation()}>{lead.phone}</a>
            </div>
          )}
          {lead.email && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Mail className="w-3 h-3 shrink-0" />
              <span className="truncate">{lead.email}</span>
            </div>
          )}
        </div>

        {/* Value */}
        {lead.value && (
          <div className="text-xs font-semibold text-primary">${Number(lead.value).toLocaleString()}</div>
        )}

        {/* Next action */}
        {lead.nextActionDate && (
          <div className={cn("flex items-center gap-1 text-[10px] font-medium",
            overdue ? "text-red-400" : dueToday ? "text-yellow-400" : "text-muted-foreground")}>
            <Clock className="w-3 h-3" />
            {overdue ? "Overdue · " : dueToday ? "Today · " : ""}
            {format(new Date(lead.nextActionDate), "MMM d")}
          </div>
        )}

        {/* Latest note */}
        {lead.notes && (
          <p className="text-[10px] text-muted-foreground line-clamp-2 italic">{lead.notes}</p>
        )}

        {/* Stage mover */}
        <Select
          value={lead.stage}
          onValueChange={(v) => onStageChange(lead.id, v as StageKey)}
          disabled={stageChanging === lead.id}
        >
          <SelectTrigger className="h-6 text-[10px] bg-muted border-0 px-2 py-0 rounded">
            {stageChanging === lead.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <SelectValue />}
          </SelectTrigger>
          <SelectContent>
            {VALID_STAGES.map(s => (
              <SelectItem key={s} value={s} className="text-xs">
                {LEAD_STAGES.find(st => st.key === s)?.label ?? s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Quick actions */}
        <div className="flex gap-1 pt-0.5">
          <Button
            size="sm" variant="ghost"
            className="h-6 flex-1 text-[10px] gap-1 text-muted-foreground hover:text-foreground px-1"
            onClick={() => onLogActivity(lead.id)}
            title="Log Activity"
          >
            <ClipboardList className="w-3 h-3" />
            <span className="hidden sm:inline">Activity</span>
          </Button>
          <Button
            size="sm" variant="ghost"
            className="h-6 flex-1 text-[10px] gap-1 text-muted-foreground hover:text-foreground px-1"
            onClick={() => onScheduleMeeting(lead.id)}
            title="Schedule Meeting"
          >
            <CalendarPlus className="w-3 h-3" />
            <span className="hidden sm:inline">Meeting</span>
          </Button>
          {lead.phone && (
            <Button
              size="sm" variant="ghost"
              className="h-6 flex-1 text-[10px] gap-1 text-muted-foreground hover:text-green-500 px-1"
              onClick={() => window.open(`https://wa.me/${lead.phone?.replace(/\D/g, "")}`, "_blank")}
              title="WhatsApp"
            >
              <MessageCircle className="w-3 h-3" />
            </Button>
          )}
          <Button
            size="sm" variant="ghost"
            className="h-6 text-[10px] gap-1 text-muted-foreground hover:text-amber-500 px-1"
            onClick={() => onArchive(lead.id, !lead.isArchived)}
            title={lead.isArchived ? "Restore from Archive" : "Send to Archive"}
            disabled={archiving === lead.id}
          >
            {archiving === lead.id
              ? <Loader2 className="w-3 h-3 animate-spin" />
              : lead.isArchived
                ? <ArchiveRestore className="w-3 h-3" />
                : <Archive className="w-3 h-3" />
            }
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function PipelinePage() {
  const { data: leads, isLoading } = useListLeads();
  const { user } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [stageChanging, setStageChanging] = useState<number | null>(null);
  const [archiving, setArchiving] = useState<number | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [activityLeadId, setActivityLeadId] = useState<number | null>(null);
  const [meetingLeadId, setMeetingLeadId] = useState<number | null>(null);

  const emptyActivity = { activityType: "call", notes: "", status: "", nextActionDate: "" };
  const [activityForm, setActivityForm] = useState(emptyActivity);
  const emptyMeeting = { title: "", startTime: "", endTime: "", location: "", onlineLink: "", notes: "" };
  const [meetingForm, setMeetingForm] = useState(emptyMeeting);

  const invalidate = () => qc.invalidateQueries({ queryKey: getListLeadsQueryKey() });

  const logActivity = useLogLeadActivity({
    mutation: {
      onSuccess: () => { invalidate(); setActivityLeadId(null); setActivityForm(emptyActivity); },
      onError: () => toast({ title: "Couldn't log activity", variant: "destructive" }),
    },
  });

  const scheduleMeeting = useScheduleLeadMeeting({
    mutation: {
      onSuccess: () => { invalidate(); setMeetingLeadId(null); setMeetingForm(emptyMeeting); toast({ title: "Meeting scheduled" }); },
      onError: () => toast({ title: "Couldn't schedule meeting", variant: "destructive" }),
    },
  });

  const downloadCSV = () => {
    const all = leads ?? [];
    const headers = ["Name", "Company", "Phone", "Email", "Stage", "Status", "Value", "Source", "Priority", "Next Action Date", "Notes"];
    const escape = (v: unknown) => {
      const s = v == null ? "" : String(v);
      return s.includes(",") || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csvRows = [
      headers.join(","),
      ...all.map(l => [
        l.name, l.companyName, l.phone, l.email, l.stage, l.status,
        l.value, l.source, l.priority, l.nextActionDate, l.notes,
      ].map(escape).join(",")),
    ];
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `pipeline-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  async function handleStageChange(leadId: number, newStage: StageKey) {
    setStageChanging(leadId);
    try {
      const res = await authFetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        body: JSON.stringify({ stage: newStage }),
      });
      if (!res.ok) throw new Error();
      invalidate();
    } catch {
      toast({ title: "Couldn't update stage", variant: "destructive" });
    } finally {
      setStageChanging(null);
    }
  }

  const openActivity = (id: number) => { setActivityForm(emptyActivity); setActivityLeadId(id); };
  const openMeeting = (id: number) => { setMeetingForm(emptyMeeting); setMeetingLeadId(id); };

  async function handleArchive(leadId: number, archive: boolean) {
    setArchiving(leadId);
    try {
      const token = localStorage.getItem("crm_token");
      const res = await fetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ isArchived: archive }),
      });
      if (!res.ok) { toast({ title: "Couldn't archive lead", variant: "destructive" }); return; }
      await qc.invalidateQueries({ queryKey: getListLeadsQueryKey() });
      toast({ title: archive ? "Lead archived" : "Lead restored", description: archive ? "Removed from pipeline view" : "Back in pipeline" });
    } catch {
      toast({ title: "Network error", variant: "destructive" });
    } finally {
      setArchiving(null);
    }
  }

  // Active (non-archived) leads only for the board; archived leads shown separately
  const activeLeads = (leads ?? []).filter(l => !(l as Lead & { isArchived?: boolean }).isArchived);
  const archivedLeads = (leads ?? []).filter(l => (l as Lead & { isArchived?: boolean }).isArchived);

  // Separate leads by stage
  const byStage = (stageKey: StageKey) => activeLeads.filter(l => l.stage === stageKey);

  const totalValue = activeLeads.reduce((s, l) =>
    !["closed_lost"].includes(l.stage) ? s + Number(l.value ?? 0) : s, 0);
  const openCount = activeLeads.filter(l => !["closed_won", "closed_lost"].includes(l.stage)).length;
  const overdueCount = activeLeads.filter(l =>
    l.nextActionDate && isPast(new Date(l.nextActionDate)) && !isToday(new Date(l.nextActionDate))
  ).length;

  return (
    <AppLayout>
      <div className="p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold">Sales Pipeline</h1>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-sm text-muted-foreground">{openCount} open leads</span>
              {totalValue > 0 && (
                <span className="text-sm text-muted-foreground">${(totalValue / 1000).toFixed(1)}k pipeline value</span>
              )}
              {overdueCount > 0 && (
                <Badge variant="outline" className="text-[10px] bg-red-500/10 text-red-400 border-red-500/20 gap-1">
                  <Clock className="w-2.5 h-2.5" /> {overdueCount} overdue
                </Badge>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            {archivedLeads.length > 0 && (
              <Button
                size="sm" variant={showArchived ? "secondary" : "outline"}
                onClick={() => setShowArchived(v => !v)}
                className="gap-1.5"
              >
                <Archive className="w-4 h-4" />
                Archived ({archivedLeads.length})
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => window.print()} title="Print pipeline">
              <Printer className="w-4 h-4 mr-1.5" />Print
            </Button>
            <Button size="sm" variant="outline" onClick={downloadCSV} title="Download as CSV">
              <Download className="w-4 h-4 mr-1.5" />Download
            </Button>
          </div>
        </div>

        {/* Kanban board */}
        {isLoading ? (
          <div className="flex gap-3 overflow-x-auto pb-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="min-w-[220px] space-y-2">
                <Skeleton className="h-6 w-32" />
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-6 -mx-6 px-6">
            {LEAD_STAGES.map(({ key, label, color, badge, dot }) => {
              const stageLeads = byStage(key);
              const stageValue = stageLeads.reduce((s, l) => s + Number(l.value ?? 0), 0);
              const overdueHere = stageLeads.filter(l =>
                l.nextActionDate && isPast(new Date(l.nextActionDate)) && !isToday(new Date(l.nextActionDate))
              ).length;

              return (
                <div key={key} className="min-w-[220px] max-w-[240px] flex-shrink-0">
                  {/* Column header */}
                  <div className={cn("bg-card border border-border rounded-t-lg border-t-2 px-3 py-2.5 mb-1", color)}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={cn("w-2 h-2 rounded-full shrink-0", dot)} />
                        <span className="text-xs font-semibold">{label}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {overdueHere > 0 && (
                          <span className="text-[9px] bg-red-500/15 text-red-400 px-1.5 py-0.5 rounded-full font-medium">
                            {overdueHere} overdue
                          </span>
                        )}
                        <Badge variant="outline" className={cn("text-[10px] px-1.5 border font-semibold h-4", badge)}>
                          {stageLeads.length}
                        </Badge>
                      </div>
                    </div>
                    {stageValue > 0 && (
                      <div className="text-[10px] text-muted-foreground mt-1">
                        ${(stageValue / 1000).toFixed(1)}k
                      </div>
                    )}
                  </div>

                  {/* Cards */}
                  <div className="space-y-2 max-h-[calc(100vh-220px)] overflow-y-auto pr-0.5">
                    {stageLeads.map(lead => (
                      <LeadCard
                        key={lead.id}
                        lead={lead as Lead & { isArchived?: boolean }}
                        onLogActivity={openActivity}
                        onScheduleMeeting={openMeeting}
                        onStageChange={handleStageChange}
                        onArchive={handleArchive}
                        stageChanging={stageChanging}
                        archiving={archiving}
                      />
                    ))}
                    {stageLeads.length === 0 && (
                      <div className="border-2 border-dashed border-border rounded-lg h-16 flex items-center justify-center">
                        <span className="text-[10px] text-muted-foreground/40">No leads</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── Archived Leads ── */}
        {showArchived && archivedLeads.length > 0 && (
          <div className="mt-4">
            <div className="flex items-center gap-2 mb-3">
              <Archive className="w-4 h-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold text-muted-foreground">Archived Leads ({archivedLeads.length})</h2>
            </div>
            <div className="rounded-lg border border-dashed border-border overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/30 text-xs">
                    <th className="text-left font-semibold px-4 py-2.5">Name</th>
                    <th className="text-left font-semibold px-4 py-2.5">Company</th>
                    <th className="text-left font-semibold px-4 py-2.5">Stage</th>
                    <th className="text-right font-semibold px-4 py-2.5">Value</th>
                    <th className="px-4 py-2.5"></th>
                  </tr>
                </thead>
                <tbody>
                  {archivedLeads.map((lead, i) => (
                    <tr key={lead.id} className={cn("border-t border-border", i % 2 === 0 && "bg-muted/10")}>
                      <td className="px-4 py-2.5 font-medium">{lead.name}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">{(lead as any).companyName ?? "—"}</td>
                      <td className="px-4 py-2.5">
                        <span className="text-xs text-muted-foreground capitalize">{lead.stage.replace(/_/g, " ")}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right text-muted-foreground">
                        {lead.value ? `$${Number(lead.value).toLocaleString()}` : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          size="sm" variant="ghost"
                          className="h-7 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
                          onClick={() => handleArchive(lead.id, false)}
                          disabled={archiving === lead.id}
                        >
                          {archiving === lead.id
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <ArchiveRestore className="w-3 h-3" />
                          }
                          Restore
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ── Log Activity Dialog ── */}
      <Dialog open={activityLeadId != null} onOpenChange={o => { if (!o) setActivityLeadId(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><ClipboardList className="w-4 h-4" />Log Activity</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Activity Type</Label>
              <Select value={activityForm.activityType} onValueChange={v => setActivityForm(f => ({ ...f, activityType: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{ACTIVITY_TYPES.map(s => <SelectItem key={s} value={s}>{labelize(s)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Update Status (optional)</Label>
              <Select value={activityForm.status} onValueChange={v => setActivityForm(f => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue placeholder="Keep current status" /></SelectTrigger>
                <SelectContent>
                  {Object.keys(STATUS_LABEL).map(s => (
                    <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Next Action Date</Label>
              <Input type="date" value={activityForm.nextActionDate} onChange={e => setActivityForm(f => ({ ...f, nextActionDate: e.target.value }))} />
              <p className="text-xs text-muted-foreground">Defaults to 3 days from now if blank.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea rows={3} value={activityForm.notes} onChange={e => setActivityForm(f => ({ ...f, notes: e.target.value }))} placeholder="What happened?" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActivityLeadId(null)}>Cancel</Button>
            <Button
              disabled={logActivity.isPending}
              onClick={() => activityLeadId != null && logActivity.mutate({ id: activityLeadId, data: {
                activityType: activityForm.activityType as "email" | "call" | "meeting" | "linkedin_message" | "follow_up",
                status: activityForm.status || undefined,
                nextActionDate: activityForm.nextActionDate || undefined,
                notes: activityForm.notes || undefined,
              } })}
            >
              {logActivity.isPending ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />Saving…</> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Schedule Meeting Dialog ── */}
      <Dialog open={meetingLeadId != null} onOpenChange={o => { if (!o) setMeetingLeadId(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><CalendarPlus className="w-4 h-4" />Schedule Meeting</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={meetingForm.title} onChange={e => setMeetingForm(f => ({ ...f, title: e.target.value }))} placeholder="Defaults to: Meeting with lead name" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start</Label>
                <Input type="datetime-local" value={meetingForm.startTime} onChange={e => setMeetingForm(f => ({ ...f, startTime: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>End</Label>
                <Input type="datetime-local" value={meetingForm.endTime} onChange={e => setMeetingForm(f => ({ ...f, endTime: e.target.value }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Location</Label>
                <Input value={meetingForm.location} onChange={e => setMeetingForm(f => ({ ...f, location: e.target.value }))} placeholder="Optional" />
              </div>
              <div className="space-y-1.5">
                <Label>Online Link</Label>
                <Input value={meetingForm.onlineLink} onChange={e => setMeetingForm(f => ({ ...f, onlineLink: e.target.value }))} placeholder="Optional" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea rows={2} value={meetingForm.notes} onChange={e => setMeetingForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMeetingLeadId(null)}>Cancel</Button>
            <Button
              disabled={scheduleMeeting.isPending || !meetingForm.startTime || !meetingForm.endTime}
              onClick={() => meetingLeadId != null && scheduleMeeting.mutate({ id: meetingLeadId, data: {
                title: meetingForm.title || undefined,
                startTime: new Date(meetingForm.startTime).toISOString(),
                endTime: new Date(meetingForm.endTime).toISOString(),
                location: meetingForm.location || undefined,
                onlineLink: meetingForm.onlineLink || undefined,
                notes: meetingForm.notes || undefined,
              } })}
            >
              {scheduleMeeting.isPending ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />Scheduling…</> : "Schedule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
