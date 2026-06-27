import { useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import {
  useListAutomations,
  useRunAutomation,
  useListUsers,
  getListAutomationsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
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
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Play, Clock, Zap, CheckCircle2, AlertCircle, Users } from "lucide-react";
import { formatDistanceToNow, parseISO } from "date-fns";

const ASSIGN_KEY = "assign_meeting_leads";

export default function AutomationsPage() {
  const { data: automations, isLoading } = useListAutomations();
  const { data: users } = useListUsers();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [assigning, setAssigning] = useState(false);

  const runAutomation = useRunAutomation({
    mutation: {
      onSuccess: (run) => {
        qc.invalidateQueries({ queryKey: getListAutomationsQueryKey() });
        if (run.status === "success") {
          toast({ title: "Automation finished", description: run.message ?? `${run.itemsAffected} item(s) affected` });
        } else {
          toast({ title: "Automation reported an error", description: run.message ?? "Unknown error", variant: "destructive" });
        }
      },
      onError: () => toast({ title: "Couldn't run automation", variant: "destructive" }),
    },
  });

  const runningKey = runAutomation.isPending ? runAutomation.variables?.key : undefined;

  async function handleRunWithUser() {
    if (!selectedUserId) return;
    setAssigning(true);
    try {
      const token = localStorage.getItem("crm_token");
      const res = await fetch(`/api/automations/${ASSIGN_KEY}/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ targetUserId: Number(selectedUserId) }),
      });
      const run = await res.json();
      qc.invalidateQueries({ queryKey: getListAutomationsQueryKey() });
      setDialogOpen(false);
      setSelectedUserId("");
      if (run.status === "success") {
        toast({ title: "Automation finished", description: run.message ?? `${run.itemsAffected} item(s) affected` });
      } else {
        toast({ title: "Automation error", description: run.message ?? "Unknown error", variant: "destructive" });
      }
    } catch {
      toast({ title: "Couldn't run automation", variant: "destructive" });
    } finally {
      setAssigning(false);
    }
  }

  const activeUsers = users?.filter((u) => u.isActive) ?? [];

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
              const busy = runningKey === a.key || (isAssign && assigning);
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
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full"
                          disabled={busy}
                          onClick={() => setDialogOpen(true)}
                        >
                          <Users className="w-3.5 h-3.5 mr-1.5" />
                          {busy ? "Running…" : "Select user & run"}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full"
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

      <Dialog open={dialogOpen} onOpenChange={(o) => { setDialogOpen(o); if (!o) setSelectedUserId(""); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="w-4 h-4" />
              Assign Meeting Leads
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">
              Select a team member to assign all unassigned leads with upcoming meetings to.
            </p>
            <Select value={selectedUserId} onValueChange={setSelectedUserId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a team member…" />
              </SelectTrigger>
              <SelectContent>
                {activeUsers.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    <div className="flex items-center gap-2">
                      <span>{u.name}</span>
                      <span className="text-xs text-muted-foreground">({u.role?.replace(/_/g, " ")})</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => { setDialogOpen(false); setSelectedUserId(""); }}>
              Cancel
            </Button>
            <Button disabled={!selectedUserId || assigning} onClick={handleRunWithUser}>
              <Play className="w-3.5 h-3.5 mr-1.5" />
              {assigning ? "Running…" : "Run now"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
