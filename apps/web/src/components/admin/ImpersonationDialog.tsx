'use client';

import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Shield, AlertTriangle, X, Loader2, UserCheck } from 'lucide-react';
import { adminTenantsApi, adminImpersonationApi } from '@/lib/admin-api';

interface ImpersonationDialogProps {
  /** The tenant whose users we want to impersonate. If provided, loads user list. */
  tenantId?: string;
  /** Pre-selected user ID (skips the user picker). */
  targetUserId?: string;
  /** Pre-filled user display name. */
  targetUserName?: string;
  /** Called when the dialog should close. */
  onClose: () => void;
}

export function ImpersonationDialog({
  tenantId,
  targetUserId: initialUserId,
  targetUserName,
  onClose,
}: ImpersonationDialogProps) {
  const [selectedUserId, setSelectedUserId] = useState(initialUserId ?? '');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<{ accessToken: string; targetEmail?: string } | null>(null);

  // Load tenant users if no user was pre-selected
  const { data: users, isLoading: usersLoading } = useQuery({
    queryKey: ['admin-tenant-users', tenantId],
    queryFn: () => adminTenantsApi.getUsers(tenantId!),
    enabled: !!tenantId && !initialUserId,
  });

  const impersonateMutation = useMutation({
    mutationFn: () => adminImpersonationApi.impersonate(selectedUserId, reason),
    onSuccess: (data) => {
      const user = users?.find((u) => u.id === selectedUserId);
      setResult({ accessToken: data.accessToken, targetEmail: user?.email ?? targetUserName });
    },
  });

  const canSubmit = selectedUserId && reason.trim().length >= 10 && confirmed;

  const handleSubmit = () => {
    if (!canSubmit) return;
    impersonateMutation.mutate();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[400] flex items-center justify-center p-4"
        style={{ background: 'hsl(0 0% 0% / 0.6)', backdropFilter: 'blur(4px)' }}
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        {/* Dialog */}
        <div
          className="w-full max-w-md rounded-2xl shadow-2xl animate-in zoom-in-95 duration-200"
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
          }}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between px-6 py-4 border-b"
            style={{ borderColor: 'var(--color-border)' }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center"
                style={{ background: 'hsl(38 92% 50% / 0.1)', color: 'hsl(38 92% 50%)' }}
              >
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
                  Impersonate User
                </p>
                <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                  Action will be fully audit-logged
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
              style={{ color: 'var(--color-text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {result ? (
            /* Success state */
            <div className="p-6 space-y-4">
              <div
                className="rounded-xl p-4 flex items-start gap-3"
                style={{
                  background: 'hsl(142 71% 45% / 0.1)',
                  border: '1px solid hsl(142 71% 45% / 0.2)',
                }}
              >
                <Shield
                  className="w-5 h-5 mt-0.5 flex-shrink-0"
                  style={{ color: 'hsl(142 71% 45%)' }}
                />
                <div>
                  <p className="text-sm font-semibold" style={{ color: 'hsl(142 71% 35%)' }}>
                    Impersonation token generated
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: 'hsl(142 71% 35%)' }}>
                    Signed in as {result.targetEmail}. Expires in 15 minutes.
                  </p>
                </div>
              </div>

              <div>
                <label
                  className="text-xs font-medium block mb-1.5"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  Access Token (use to set Authorization header)
                </label>
                <textarea
                  readOnly
                  value={result.accessToken}
                  rows={3}
                  className="w-full rounded-lg px-3 py-2 text-xs font-mono resize-none"
                  style={{
                    background: 'var(--color-surface-2)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-text)',
                  }}
                />
              </div>

              <button
                onClick={onClose}
                className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-colors"
                style={{ background: 'var(--color-primary)' }}
              >
                Done
              </button>
            </div>
          ) : (
            /* Form state */
            <div className="p-6 space-y-5">
              {/* Warning banner */}
              <div
                className="rounded-xl p-4 flex items-start gap-3"
                style={{
                  background: 'hsl(38 92% 50% / 0.1)',
                  border: '1px solid hsl(38 92% 50% / 0.25)',
                }}
              >
                <AlertTriangle
                  className="w-5 h-5 mt-0.5 flex-shrink-0"
                  style={{ color: 'hsl(38 92% 50%)' }}
                />
                <div className="text-xs" style={{ color: 'hsl(38 60% 35%)' }}>
                  <p className="font-semibold mb-1">This action is fully audited.</p>
                  <p>
                    Your admin account, the target user, timestamp, and reason will be permanently
                    recorded. The session expires automatically after 15 minutes.
                  </p>
                </div>
              </div>

              {/* User selector (when no pre-selected user) */}
              {!initialUserId && (
                <div>
                  <label
                    className="text-xs font-semibold block mb-1.5"
                    style={{ color: 'var(--color-text)' }}
                  >
                    Select User
                  </label>
                  {usersLoading ? (
                    <div
                      className="h-10 rounded-lg animate-pulse"
                      style={{ background: 'var(--color-surface-2)' }}
                    />
                  ) : (
                    <select
                      value={selectedUserId}
                      onChange={(e) => setSelectedUserId(e.target.value)}
                      className="w-full rounded-lg px-3 py-2.5 text-sm"
                      style={{
                        background: 'var(--color-surface-2)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)',
                      }}
                    >
                      <option value="">Choose a user…</option>
                      {users?.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.email} — {u.role}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* Pre-selected user display */}
              {initialUserId && targetUserName && (
                <div
                  className="rounded-lg px-3 py-2.5 text-sm"
                  style={{
                    background: 'var(--color-surface-2)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-text)',
                  }}
                >
                  <span
                    className="text-xs font-medium"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    Target user:{' '}
                  </span>
                  {targetUserName}
                </div>
              )}

              {/* Reason */}
              <div>
                <label
                  className="text-xs font-semibold block mb-1.5"
                  style={{ color: 'var(--color-text)' }}
                >
                  Reason <span style={{ color: 'hsl(0 84% 60%)' }}>*</span>
                </label>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe why you are impersonating this user (min. 10 characters)…"
                  rows={3}
                  className="w-full rounded-lg px-3 py-2.5 text-sm resize-none"
                  style={{
                    background: 'var(--color-surface-2)',
                    border: `1px solid ${reason.length > 0 && reason.length < 10 ? 'hsl(0 84% 60%)' : 'var(--color-border)'}`,
                    color: 'var(--color-text)',
                  }}
                />
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
                  {reason.length}/10 minimum characters
                </p>
              </div>

              {/* Confirm checkbox */}
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded"
                  style={{ accentColor: 'var(--color-primary)' }}
                />
                <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                  I understand this session will be permanently logged and I have a valid business
                  reason to access this user&apos;s account.
                </span>
              </label>

              {/* Error */}
              {impersonateMutation.isError && (
                <p className="text-xs font-medium" style={{ color: 'hsl(0 84% 60%)' }}>
                  Failed to create impersonation session. Check the reason and try again.
                </p>
              )}

              {/* Actions */}
              <div className="flex gap-3 pt-1">
                <button
                  onClick={onClose}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold transition-colors"
                  style={{
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-surface)',
                    color: 'var(--color-text)',
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={!canSubmit || impersonateMutation.isPending}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  style={{ background: 'hsl(38 92% 50%)' }}
                >
                  {impersonateMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Starting session…
                    </>
                  ) : (
                    'Impersonate'
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
