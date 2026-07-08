import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import AppLayout from "@/components/layout/AppLayout";
import { getListLeadsQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Archive, ArchiveRestore, Trash2, Search, Loader2,
  Mail, Phone, Building2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Lead = {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
  companyName?: string | null;
  stage: string;
  value?: string | null;
  createdAt: string;
  isArchived?: boolean;
};

const ARCHIVED_LEADS_KEY = ["/api/leads", { archived: true }] as const;

const STAGE_LABELS: Record<string, string> = {
  new: "New", contacted: "Contacted", qualified: "Qualified",
  proposal: "Proposal", negotiation: "Negotiation",
  closed_won: "Won", closed_lost: "Lost",
};

const STAGE_COLOR: Record<string, string> = {
  new: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20",
  contacted: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  qualified: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  proposal: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  negotiation: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  closed_won: "bg-green-500/10 text-green-400 border-green-500/20",
  closed_lost: "bg-red-500/10 text-red-400 border-red-500/20",
};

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

export default function ArchivePage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data: leads, isLoading } = useQuery({
    queryKey: ARCHIVED_LEADS_KEY,
    queryFn: async () => {
      const res = await authFetch("/api/leads?archived=true");
      if (!res.ok) throw new Error("Could not load archived leads");
      return res.json() as Promise<Lead[]>;
    },
    enabled: !!user,
  });

  const [search, setSearch] = useState("");
  const [archiving, setArchiving] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const archivedLeads = leads ?? [];
  const filtered = archivedLeads.filter(l =>
    l.name.toLowerCase().includes(search.toLowerCase()) ||
    (l.companyName ?? "").toLowerCase().includes(search.toLowerCase()) ||
    (l.email ?? "").toLowerCase().includes(search.toLowerCase())
  );

  const restoreLead = useCallback(async (leadId: number) => {
    setArchiving(leadId);
    try {
      const res = await authFetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        body: JSON.stringify({ isArchived: false }),
      });
      if (!res.ok) { toast({ title: "Could not restore", variant: "destructive" }); return; }
      await Promise.all([
        qc.invalidateQueries({ queryKey: getListLeadsQueryKey() }),
        qc.invalidateQueries({ queryKey: ARCHIVED_LEADS_KEY }),
      ]);
      toast({ title: "Lead restored", description: "Moved back to pipeline" });
    } catch {
      toast({ title: "Network error", variant: "destructive" });
    } finally {
      setArchiving(null);
    }
  }, [qc, toast]);

  const deleteLead = useCallback(async (leadId: number) => {
    setDeleting(leadId);
    try {
      const res = await authFetch(`/api/leads/${leadId}`, { method: "DELETE" });
      if (!res.ok) { toast({ title: "Could not delete", variant: "destructive" }); return; }
      await Promise.all([
        qc.invalidateQueries({ queryKey: getListLeadsQueryKey() }),
        qc.invalidateQueries({ queryKey: ARCHIVED_LEADS_KEY }),
      ]);
      toast({ title: "Lead permanently deleted" });
    } catch {
      toast({ title: "Network error", variant: "destructive" });
    } finally {
      setDeleting(null);
      setConfirmDeleteId(null);
    }
  }, [qc, toast]);

  return (
    <AppLayout>
      <div className="p-4 md:p-6 max-w-[1200px] mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/10 flex items-center justify-center">
              <Archive className="w-5 h-5 text-amber-500" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold tracking-tight">Archive</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                {archivedLeads.length} archived lead{archivedLeads.length !== 1 ? "s" : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search archived leads..."
                className="h-9 pl-9 w-56 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="border border-dashed border-border rounded-lg h-48 flex flex-col items-center justify-center text-muted-foreground">
            <Archive className="w-10 h-10 mb-3 opacity-30" />
            <p className="text-sm">No archived leads</p>
            <p className="text-xs mt-1 opacity-60">Archived leads from the pipeline appear here</p>
          </div>
        ) : (
          <div className="rounded-lg border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/40 text-xs">
                  <th className="text-left font-semibold px-4 py-3">Lead</th>
                  <th className="text-left font-semibold px-4 py-3">Company</th>
                  <th className="text-left font-semibold px-4 py-3">Stage</th>
                  <th className="text-left font-semibold px-4 py-3">Contact</th>
                  <th className="text-right font-semibold px-4 py-3">Value</th>
                  <th className="text-right font-semibold px-4 py-3">Archived</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((lead, i) => (
                  <tr key={lead.id} className={cn("border-t border-border", i % 2 === 0 && "bg-muted/10")}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                          <span className="text-xs font-bold text-primary">{lead.name.charAt(0).toUpperCase()}</span>
                        </div>
                        <div>
                          <div className="font-medium text-sm">{lead.name}</div>
                          {lead.email && (
                            <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                              <Mail className="w-2.5 h-2.5" />{lead.email}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      <div className="flex items-center gap-1">
                        <Building2 className="w-3 h-3" />
                        {lead.companyName ?? "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className={cn("text-[10px] border capitalize", STAGE_COLOR[lead.stage] ?? "")}>
                        {STAGE_LABELS[lead.stage] ?? lead.stage}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {lead.phone ? (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Phone className="w-3 h-3" />{lead.phone}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground/40">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-sm">
                      {lead.value ? `$${Number(lead.value).toLocaleString()}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                      {new Date(lead.createdAt).toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric" })}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm" variant="ghost"
                          className="h-7 text-xs gap-1.5 text-muted-foreground hover:text-green-600"
                          onClick={() => restoreLead(lead.id)}
                          disabled={archiving === lead.id || deleting === lead.id}
                        >
                          {archiving === lead.id
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <ArchiveRestore className="w-3 h-3" />
                          }
                          Restore
                        </Button>
                        <Button
                          size="sm" variant="ghost"
                          className="h-7 text-xs gap-1.5 text-muted-foreground hover:text-destructive"
                          onClick={() => setConfirmDeleteId(lead.id)}
                          disabled={archiving === lead.id || deleting === lead.id}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete confirmation */}
      <AlertDialog open={confirmDeleteId != null} onOpenChange={o => { if (!o) setConfirmDeleteId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="w-4 h-4" />
              Permanently delete lead?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the lead from the archive. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmDeleteId(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => confirmDeleteId && deleteLead(confirmDeleteId)}
            >
              Delete Forever
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
