import { useState, useEffect, useCallback } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Check, Minus, ShieldCheck, Users, ToggleLeft, ToggleRight, Loader2,
} from "lucide-react";

// ── Shared role config ────────────────────────────────────────────────────────
const ROLES = [
  "CEO", "Admin", "Marketing_Manager", "Sales_Rep", "Closer", "IT_Manager", "Employee",
] as const;
type Role = (typeof ROLES)[number];

const ROLE_LABELS: Record<string, string> = {
  CEO: "CEO",
  Admin: "Admin",
  Marketing_Manager: "Marketing Manager",
  Sales_Rep: "Sales Rep",
  Closer: "Closer",
  IT_Manager: "IT Manager",
  Employee: "Employee",
};

const roleBadgeColor: Record<string, string> = {
  CEO: "bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30",
  Admin: "bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/30",
  Marketing_Manager: "bg-purple-500/20 text-purple-600 dark:text-purple-400 border-purple-500/30",
  Sales_Rep: "bg-green-500/20 text-green-600 dark:text-green-400 border-green-500/30",
  Closer: "bg-orange-500/20 text-orange-600 dark:text-orange-400 border-orange-500/30",
  IT_Manager: "bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border-cyan-500/30",
  Employee: "bg-zinc-500/20 text-zinc-600 dark:text-zinc-400 border-zinc-500/30",
};

// ── Auth helper ───────────────────────────────────────────────────────────────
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

// ── Types ─────────────────────────────────────────────────────────────────────
interface CRMUser {
  id: number;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  slug: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

// ── User Management Tab ───────────────────────────────────────────────────────
function UserManagementTab({ currentUserId, isAdminUser }: { currentUserId: number; isAdminUser: boolean }) {
  const { toast } = useToast();
  const [users, setUsers] = useState<CRMUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<number | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch("/api/users");
      if (res.ok) setUsers(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const updateUser = async (userId: number, changes: { role?: string; isActive?: boolean }) => {
    setUpdating(userId);
    try {
      const res = await authFetch(`/api/users/${userId}`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast({ title: "Update failed", description: body.error ?? "Unknown error", variant: "destructive" });
        return;
      }
      const updated: CRMUser = await res.json();
      setUsers(prev => prev.map(u => u.id === userId ? updated : u));
      toast({ title: "User updated" });
    } catch {
      toast({ title: "Network error", variant: "destructive" });
    } finally {
      setUpdating(null);
    }
  };

  const pendingUsers = users.filter(u => !u.isActive);
  const activeUsers = users.filter(u => u.isActive);

  const UserRow = ({ user }: { user: CRMUser }) => {
    const isSelf = user.id === currentUserId;
    const isUpdating = updating === user.id;

    return (
      <tr className={cn("border-b border-border", !user.isActive && "opacity-70 bg-muted/20")}>
        <td className="px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
              <span className="text-xs font-bold text-primary">
                {user.name.charAt(0).toUpperCase()}
              </span>
            </div>
            <div>
              <div className="font-medium text-sm flex items-center gap-1.5">
                {user.name}
                {isSelf && <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-medium">You</span>}
              </div>
              <div className="text-xs text-muted-foreground">{user.email}</div>
            </div>
          </div>
        </td>
        <td className="px-4 py-3">
          {isAdminUser && !isSelf ? (
            <Select
              value={user.role}
              disabled={isUpdating}
              onValueChange={v => updateUser(user.id, { role: v })}
            >
              <SelectTrigger className="h-7 text-xs w-40 border-0 bg-muted px-2">
                {isUpdating ? <Loader2 className="w-3 h-3 animate-spin" /> : <SelectValue />}
              </SelectTrigger>
              <SelectContent>
                {ROLES.map(r => (
                  <SelectItem key={r} value={r} className="text-xs">{ROLE_LABELS[r]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Badge variant="outline" className={cn("text-xs border", roleBadgeColor[user.role] ?? "")}>
              {ROLE_LABELS[user.role] ?? user.role}
            </Badge>
          )}
        </td>
        <td className="px-4 py-3 text-center">
          {user.isActive ? (
            <span className="inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
              Active
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Pending
            </span>
          )}
        </td>
        <td className="px-4 py-3 text-xs text-muted-foreground">
          {new Date(user.createdAt).toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric" })}
        </td>
        <td className="px-4 py-3 text-right">
          {isAdminUser && !isSelf && (
            <Button
              size="sm"
              variant={user.isActive ? "outline" : "default"}
              className={cn("h-7 text-xs gap-1", user.isActive ? "text-muted-foreground" : "bg-green-600 hover:bg-green-700 text-white border-0")}
              disabled={isUpdating}
              onClick={() => updateUser(user.id, { isActive: !user.isActive })}
            >
              {isUpdating ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : user.isActive ? (
                <><ToggleLeft className="w-3 h-3" />Deactivate</>
              ) : (
                <><ToggleRight className="w-3 h-3" />Activate</>
              )}
            </Button>
          )}
        </td>
      </tr>
    );
  };

  if (loading) {
    return (
      <div className="space-y-3 mt-4">
        {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
      </div>
    );
  }

  return (
    <div className="space-y-6 mt-2">
      {/* Pending approvals banner */}
      {pendingUsers.length > 0 && (
        <div className="border border-amber-500/30 bg-amber-500/5 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <h3 className="font-semibold text-sm text-amber-600 dark:text-amber-400">
              {pendingUsers.length} Pending Approval{pendingUsers.length > 1 ? "s" : ""}
            </h3>
          </div>
          <div className="overflow-x-auto rounded-lg border border-amber-500/20">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/30">
                  <th className="text-left font-semibold px-4 py-2.5 text-xs">User</th>
                  <th className="text-left font-semibold px-4 py-2.5 text-xs">Requested Role</th>
                  <th className="text-center font-semibold px-4 py-2.5 text-xs">Status</th>
                  <th className="text-left font-semibold px-4 py-2.5 text-xs">Registered</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {pendingUsers.map(u => <UserRow key={u.id} user={u} />)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Active users */}
      <div>
        <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
          <Users className="w-4 h-4 text-muted-foreground" />
          Active Team Members ({activeUsers.length})
        </h3>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/40">
                <th className="text-left font-semibold px-4 py-2.5 text-xs">User</th>
                <th className="text-left font-semibold px-4 py-2.5 text-xs">Role</th>
                <th className="text-center font-semibold px-4 py-2.5 text-xs">Status</th>
                <th className="text-left font-semibold px-4 py-2.5 text-xs">Joined</th>
                <th className="px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody>
              {activeUsers.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-10 text-muted-foreground text-sm">No active users found</td></tr>
              ) : (
                activeUsers.map(u => <UserRow key={u.id} user={u} />)
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Permissions Matrix Tab ────────────────────────────────────────────────────
type Cell = "full" | "none" | string;
const F: Cell = "full";
const N: Cell = "none";
const all = (c: Cell): Cell[] => ROLES.map(() => c);

interface Action { action: string; note?: string; cells: Cell[]; }
interface Group { title: string; actions: Action[]; }

const GROUPS: Group[] = [
  {
    title: "Deals & Pipeline",
    actions: [
      { action: "View deals & pipeline", note: "Non-admins see only deals they own", cells: [F, F, "Own", "Own", "Own", "Own", "Own"] },
      { action: "Create a deal", cells: all(F) },
      { action: "Edit a deal", note: "Locked for non-admins once submitted or approved", cells: [F, F, "Own", "Own", "Own", "Own", "Own"] },
      { action: "Submit a deal for review", cells: [F, F, "Own", "Own", "Own", "Own", "Own"] },
      { action: "Approve / reject a submission", cells: [F, F, N, N, N, N, N] },
      { action: "Delete a deal", cells: [F, F, N, N, N, N, N] },
    ],
  },
  {
    title: "Leads",
    actions: [
      { action: "View leads", note: "Managers see all; others see only their own", cells: [F, F, F, "Own", "Own", "Own", "Own"] },
      { action: "Create / edit a lead", note: "Marketing Manager is observer only", cells: [N, N, N, "Own", "Own", "Own", "Own"] },
      { action: "Send to Pipeline", cells: [F, F, N, F, F, F, F] },
    ],
  },
  {
    title: "Clients, Companies, Meetings & Tasks",
    actions: [
      { action: "Manage clients (full CRUD)", cells: all(F) },
      { action: "Manage companies (full CRUD)", cells: all(F) },
      { action: "Manage meetings & team calendar", cells: all(F) },
      { action: "Manage tasks (full CRUD)", cells: all(F) },
    ],
  },
  {
    title: "KPI & Reports",
    actions: [
      { action: "View KPI dashboard", note: "Managers see team-wide; others see self", cells: [F, F, F, "Self", "Self", "Self", "Self"] },
      { action: "Submit daily KPI report", cells: all(F) },
      { action: "View all KPI reports", note: "Managers see all; others see own", cells: [F, F, F, "Own", "Own", "Own", "Own"] },
    ],
  },
  {
    title: "Payroll & Compensation",
    actions: [
      { action: "View own payroll", cells: all(F) },
      { action: "View all payroll", cells: [F, F, N, N, N, N, N] },
      { action: "Approve / mark paid", cells: [F, F, N, N, N, N, N] },
    ],
  },
  {
    title: "Team & User Management",
    actions: [
      { action: "View team directory", cells: all(F) },
      { action: "Add a team member", cells: [F, F, F, N, N, N, N] },
      { action: "Change a user's role", cells: [F, F, N, N, N, N, N] },
      { action: "Activate / deactivate users", cells: [F, F, N, N, N, N, N] },
    ],
  },
];

function CellMark({ value }: { value: Cell }) {
  if (value === "full") return <span className="inline-flex items-center justify-center"><Check className="w-4 h-4 text-green-600 dark:text-green-400" /></span>;
  if (value === "none") return <span className="inline-flex items-center justify-center"><Minus className="w-3.5 h-3.5 text-muted-foreground/40" /></span>;
  return <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] font-semibold border bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 whitespace-nowrap">{value}</span>;
}

function GroupRows({ group, currentRole }: { group: Group; currentRole?: string }) {
  return (
    <>
      <tr>
        <td colSpan={ROLES.length + 1} className="px-4 py-2 bg-muted/30 text-xs font-bold uppercase tracking-wide text-muted-foreground sticky left-0 border-b border-border">
          {group.title}
        </td>
      </tr>
      {group.actions.map((a, i) => (
        <tr key={a.action} className={cn("border-b border-border", i % 2 === 1 && "bg-muted/10")}>
          <td className="px-4 py-2.5 sticky left-0 bg-background z-10 align-top min-w-[220px]">
            <div className="font-medium text-sm">{a.action}</div>
            {a.note && <div className="text-xs text-muted-foreground mt-0.5">{a.note}</div>}
          </td>
          {a.cells.map((cell, idx) => (
            <td key={ROLES[idx]} className={cn("px-2 py-2.5 text-center align-middle", ROLES[idx] === currentRole && "bg-primary/5")}>
              <CellMark value={cell} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function PermissionsPage() {
  const { user } = useAuth();
  const currentRole = user?.role;
  const isAdminUser = currentRole === "CEO" || currentRole === "Admin";
  const [tab, setTab] = useState<"users" | "matrix">(isAdminUser ? "users" : "matrix");

  return (
    <AppLayout>
      <div className="p-4 md:p-6 max-w-[1400px] mx-auto">
        {/* Header */}
        <div className="flex items-start gap-3 mb-4">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
            <ShieldCheck className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight">Permissions & Access</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Manage team access levels and view the full permissions matrix.
            </p>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex gap-1 border border-border rounded-lg p-1 w-fit mb-6 bg-muted/30">
          {isAdminUser && (
            <button
              onClick={() => setTab("users")}
              className={cn(
                "px-4 py-1.5 rounded-md text-sm font-medium transition-colors",
                tab === "users" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" />User Management</span>
            </button>
          )}
          <button
            onClick={() => setTab("matrix")}
            className={cn(
              "px-4 py-1.5 rounded-md text-sm font-medium transition-colors",
              tab === "matrix" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" />Permissions Matrix</span>
          </button>
        </div>

        {/* ── User Management ── */}
        {tab === "users" && isAdminUser && (
          <UserManagementTab currentUserId={user?.id ?? 0} isAdminUser={isAdminUser} />
        )}

        {/* ── Permissions Matrix ── */}
        {tab === "matrix" && (
          <>
            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-4 text-xs">
              <div className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-green-600 dark:text-green-400" />
                <span className="text-muted-foreground">Full access</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold border bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30">Own</span>
                <span className="text-muted-foreground">Limited to own records</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Minus className="w-3.5 h-3.5 text-muted-foreground/40" />
                <span className="text-muted-foreground">No access</span>
              </div>
            </div>

            <div className="rounded-lg border border-border overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted/50">
                    <th className="text-left font-semibold px-4 py-3 sticky left-0 bg-muted/50 z-10 min-w-[220px] border-b border-border">Action</th>
                    {ROLES.map((role) => (
                      <th key={role} className={cn("px-2 py-3 text-center font-semibold border-b border-border whitespace-nowrap", role === currentRole && "bg-primary/5")}>
                        <span className={cn("inline-block px-2 py-0.5 rounded border text-xs", roleBadgeColor[role])}>
                          {ROLE_LABELS[role]}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {GROUPS.map((group) => (
                    <GroupRows key={group.title} group={group} currentRole={currentRole} />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
