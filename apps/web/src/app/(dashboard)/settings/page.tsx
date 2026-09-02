'use client';

import { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Settings,
  User as UserIcon,
  Lock,
  Building2,
  CreditCard,
  Key,
  Bell,
  Globe,
  Save,
  Eye,
  EyeOff,
  Copy,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth.store';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

// ─── Types ──────────────────────────────────────────────────────────────────

type SettingsTab = 'profile' | 'password' | 'team' | 'billing' | 'api' | 'notifications';

interface TabConfig {
  id: SettingsTab;
  label: string;
  icon: typeof UserIcon;
}

const TABS: TabConfig[] = [
  { id: 'profile', label: 'Profile', icon: UserIcon },
  { id: 'password', label: 'Password', icon: Lock },
  { id: 'team', label: 'Team & Company', icon: Building2 },
  { id: 'billing', label: 'Billing', icon: CreditCard },
  { id: 'api', label: 'API Keys', icon: Key },
  { id: 'notifications', label: 'Notifications', icon: Bell },
];

// ─── API ────────────────────────────────────────────────────────────────────

async function updateProfile(data: Record<string, unknown>): Promise<void> {
  await apiClient.patch('/auth/me', data);
}

async function changePassword(data: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await apiClient.post('/auth/change-password', data);
}

async function updateTenantSettings(data: Record<string, unknown>): Promise<void> {
  await apiClient.patch('/tenants/settings', data);
}

async function fetchApiKeys(): Promise<
  Array<{ id: string; name: string; prefix: string; lastUsedAt?: string; createdAt: string }>
> {
  const { data } = await apiClient.get('/api-keys');
  return data;
}

async function createApiKey(name: string): Promise<{ id: string; key: string; name: string }> {
  const { data } = await apiClient.post('/api-keys', { name });
  return data;
}

async function revokeApiKey(id: string): Promise<void> {
  await apiClient.delete(`/api-keys/${id}`);
}

async function updateNotificationPrefs(prefs: Record<string, boolean>): Promise<void> {
  await apiClient.patch('/notifications/preferences', prefs);
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const user = useAuthStore((s) => s.user);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center"
          style={{ background: 'hsl(var(--primary)/0.12)' }}
        >
          <Settings className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
        </div>
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text)]">Settings</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Manage your account, team, and workspace preferences.
          </p>
        </div>
      </div>

      <div className="flex gap-6 min-h-[600px]">
        {/* Sidebar tabs */}
        <nav className="w-48 shrink-0 space-y-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                  isActive
                    ? 'bg-[hsl(var(--primary)/0.1)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-text)]',
                )}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Content */}
        <div className="flex-1 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          {activeTab === 'profile' && <ProfileTab user={user} />}
          {activeTab === 'password' && <PasswordTab />}
          {activeTab === 'team' && <TeamTab />}
          {activeTab === 'billing' && <BillingTab />}
          {activeTab === 'api' && <ApiKeysTab />}
          {activeTab === 'notifications' && <NotificationsTab />}
        </div>
      </div>
    </div>
  );
}

// ─── Profile Tab ────────────────────────────────────────────────────────────

function ProfileTab({ user }: { user: ReturnType<typeof useAuthStore>['user'] }) {
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [timezone, setTimezone] = useState('');
  const [saved, setSaved] = useState(false);

  const mutation = useMutation({
    mutationFn: () => updateProfile({ name, email, timezone }),
    onSuccess: () => {
      setSaved(true);
      // Update local store
      if (user) {
        useAuthStore.getState().setUser({ ...user, name, email });
      }
      setTimeout(() => setSaved(false), 3000);
    },
  });

  return (
    <div className="space-y-6 max-w-lg">
      <div>
        <h2 className="text-lg font-semibold text-[var(--color-text)]">Profile</h2>
        <p className="text-sm text-[var(--color-text-muted)]">Update your personal information.</p>
      </div>
      <div className="flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-[hsl(var(--primary)/0.12)] flex items-center justify-center text-[var(--color-primary)] text-xl font-bold">
          {user?.name
            ?.split(' ')
            .map((n) => n[0])
            .join('') ?? '?'}
        </div>
        <div>
          <p className="text-sm font-medium text-[var(--color-text)]">{user?.name}</p>
          <p className="text-xs text-[var(--color-text-muted)]">
            {user?.role} · {user?.email}
          </p>
        </div>
      </div>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <Input label="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <div>
          <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
            Timezone
          </label>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] text-[var(--color-text)] px-3 py-2 text-sm"
          >
            <option value="">Auto-detect</option>
            <option value="UTC">UTC</option>
            <option value="America/New_York">Eastern (ET)</option>
            <option value="America/Chicago">Central (CT)</option>
            <option value="America/Los_Angeles">Pacific (PT)</option>
            <option value="Europe/London">London (GMT)</option>
            <option value="Europe/Paris">Paris (CET)</option>
            <option value="Africa/Casablanca">Casablanca (WET)</option>
          </select>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="primary" type="submit" isLoading={mutation.isPending}>
            <Save className="w-4 h-4 mr-1.5" />
            Save Changes
          </Button>
          {saved && (
            <span className="flex items-center gap-1 text-sm text-emerald-500">
              <CheckCircle2 className="w-4 h-4" /> Saved
            </span>
          )}
        </div>
      </form>
    </div>
  );
}

// ─── Password Tab ───────────────────────────────────────────────────────────

function PasswordTab() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () => changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      setSaved(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setError('');
      setTimeout(() => setSaved(false), 3000);
    },
    onError: () => setError('Failed to change password. Check your current password.'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    setError('');
    mutation.mutate();
  };

  return (
    <div className="space-y-6 max-w-lg">
      <div>
        <h2 className="text-lg font-semibold text-[var(--color-text)]">Change Password</h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          Update your password to keep your account secure.
        </p>
      </div>
      {error && (
        <div
          className="rounded-lg border px-4 py-3 text-sm"
          style={{
            background: 'hsl(0 84% 60% / 0.08)',
            borderColor: 'hsl(0 84% 60% / 0.3)',
            color: 'var(--color-error)',
          }}
        >
          {error}
        </div>
      )}
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Input
          label="Current Password"
          type={showCurrent ? 'text' : 'password'}
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          required
          rightIcon={
            <button
              type="button"
              onClick={() => setShowCurrent(!showCurrent)}
              className="p-0 bg-transparent border-none cursor-pointer"
            >
              {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
        />
        <Input
          label="New Password"
          type={showNew ? 'text' : 'password'}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
          rightIcon={
            <button
              type="button"
              onClick={() => setShowNew(!showNew)}
              className="p-0 bg-transparent border-none cursor-pointer"
            >
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
        />
        <Input
          label="Confirm New Password"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
        <div className="flex items-center gap-3">
          <Button variant="primary" type="submit" isLoading={mutation.isPending}>
            Update Password
          </Button>
          {saved && (
            <span className="flex items-center gap-1 text-sm text-emerald-500">
              <CheckCircle2 className="w-4 h-4" /> Updated
            </span>
          )}
        </div>
      </form>
    </div>
  );
}

// ─── Team Tab ───────────────────────────────────────────────────────────────

function TeamTab() {
  const [companyName, setCompanyName] = useState('');
  const [domain, setDomain] = useState('');
  const [language, setLanguage] = useState('en');
  const [currency, setCurrency] = useState('USD');
  const [saved, setSaved] = useState(false);

  const mutation = useMutation({
    mutationFn: () =>
      updateTenantSettings({
        name: companyName,
        domain,
        defaultLanguage: language,
        defaultCurrency: currency,
      }),
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  return (
    <div className="space-y-6 max-w-lg">
      <div>
        <h2 className="text-lg font-semibold text-[var(--color-text)]">Team & Company</h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          Manage your workspace and company settings.
        </p>
      </div>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <Input
          label="Company Name"
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          placeholder="Acme Inc."
        />
        <Input
          label="Domain"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="acme.com"
          leftIcon={<Globe className="w-4 h-4" />}
        />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
              Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] text-[var(--color-text)] px-3 py-2 text-sm"
            >
              <option value="en">English</option>
              <option value="fr">Français</option>
              <option value="es">Español</option>
              <option value="ar">العربية</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
              Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] text-[var(--color-text)] px-3 py-2 text-sm"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="MAD">MAD (د.م.)</option>
            </select>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="primary" type="submit" isLoading={mutation.isPending}>
            <Save className="w-4 h-4 mr-1.5" />
            Save
          </Button>
          {saved && (
            <span className="flex items-center gap-1 text-sm text-emerald-500">
              <CheckCircle2 className="w-4 h-4" /> Saved
            </span>
          )}
        </div>
      </form>
    </div>
  );
}

// ─── Billing Tab ────────────────────────────────────────────────────────────

function BillingTab() {
  const [plan, setPlan] = useState<{ name: string; price: number; interval: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get('/payments/subscription/current')
      .then(({ data }) => setPlan(data))
      .catch(() => setPlan(null))
      .finally(() => setLoading(false));
  }, []);

  const portalMutation = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post<{ url: string }>('/payments/portal');
      window.location.href = data.url;
    },
  });

  return (
    <div className="space-y-6 max-w-lg">
      <div>
        <h2 className="text-lg font-semibold text-[var(--color-text)]">Billing & Subscription</h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          Manage your subscription plan and payment methods.
        </p>
      </div>
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[var(--color-text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading subscription…
        </div>
      ) : plan ? (
        <div className="rounded-xl border border-[var(--color-border)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-[var(--color-text-muted)]">Current Plan</p>
              <p className="text-lg font-bold text-[var(--color-text)]">{plan.name}</p>
            </div>
            <Badge variant="primary">{plan.interval}ly</Badge>
          </div>
          <p className="text-2xl font-bold text-[var(--color-text)]">
            ${plan.price}
            <span className="text-sm font-normal text-[var(--color-text-muted)]">
              /{plan.interval}
            </span>
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => portalMutation.mutate()}
            isLoading={portalMutation.isPending}
          >
            Manage Subscription
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] p-8 text-center">
          <CreditCard className="w-8 h-8 text-[var(--color-text-muted)] mx-auto mb-2 opacity-40" />
          <p className="text-sm text-[var(--color-text-muted)]">No active subscription</p>
          <p className="text-xs text-[var(--color-text-muted)] mt-1">
            Contact support or visit the pricing page to get started.
          </p>
        </div>
      )}
    </div>
  );
}

// ─── API Keys Tab ───────────────────────────────────────────────────────────

function ApiKeysTab() {
  const [keys, setKeys] = useState<
    Array<{ id: string; name: string; prefix: string; lastUsedAt?: string; createdAt: string }>
  >([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchApiKeys()
      .then(setKeys)
      .catch(() => setKeys([]))
      .finally(() => setLoading(false));
  }, []);

  const createMutation = useMutation({
    mutationFn: () => createApiKey(newKeyName),
    onSuccess: (data) => {
      setCreatedKey(data.key);
      setNewKeyName('');
      fetchApiKeys().then(setKeys);
    },
  });

  const revokeMutation = useMutation({
    mutationFn: revokeApiKey,
    onSuccess: () => fetchApiKeys().then(setKeys),
  });

  const copyKey = () => {
    if (createdKey) {
      navigator.clipboard.writeText(createdKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-[var(--color-text)]">API Keys</h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          Manage API keys for programmatic access.
        </p>
      </div>

      {/* Create */}
      <div className="flex gap-2">
        <Input
          placeholder="Key name (e.g. Production)"
          value={newKeyName}
          onChange={(e) => setNewKeyName(e.target.value)}
          className="max-w-xs"
        />
        <Button
          variant="primary"
          size="sm"
          onClick={() => createMutation.mutate()}
          disabled={!newKeyName.trim()}
          isLoading={createMutation.isPending}
        >
          <Key className="w-4 h-4 mr-1" /> Generate
        </Button>
      </div>

      {createdKey && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
          <p className="text-xs font-medium text-emerald-600 mb-1">
            🔑 Copy your API key — it won't be shown again!
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-sm font-mono bg-[var(--color-surface-2)] px-3 py-1.5 rounded border border-[var(--color-border)] text-[var(--color-text)]">
              {createdKey}
            </code>
            <Button variant="ghost" size="icon-sm" onClick={copyKey}>
              {copied ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </Button>
          </div>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[var(--color-text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading keys…
        </div>
      ) : keys.length === 0 ? (
        <p className="text-sm text-[var(--color-text-muted)]">No API keys yet.</p>
      ) : (
        <div className="space-y-2">
          {keys.map((k) => (
            <div
              key={k.id}
              className="flex items-center justify-between p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)]"
            >
              <div>
                <p className="text-sm font-medium text-[var(--color-text)]">{k.name}</p>
                <p className="text-xs text-[var(--color-text-muted)] font-mono">{k.prefix}…</p>
              </div>
              <div className="flex items-center gap-3">
                {k.lastUsedAt && (
                  <span className="text-[10px] text-[var(--color-text-muted)]">
                    Last used: {new Date(k.lastUsedAt).toLocaleDateString()}
                  </span>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (confirm('Revoke this API key?')) revokeMutation.mutate(k.id);
                  }}
                  className="text-xs text-[var(--color-error)]"
                >
                  Revoke
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Notifications Tab ──────────────────────────────────────────────────────

function NotificationsTab() {
  const [prefs, setPrefs] = useState({
    emailNewConversation: true,
    emailProspectCapture: true,
    emailQuoteAccepted: true,
    emailWeeklyDigest: true,
    pushNewMessage: true,
    pushAppointmentReminder: true,
  });
  const [saved, setSaved] = useState(false);

  const mutation = useMutation({
    mutationFn: () => updateNotificationPrefs(prefs),
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const togglePref = (key: keyof typeof prefs) => {
    setPrefs((p) => ({ ...p, [key]: !p[key] }));
  };

  const PREF_ITEMS: Array<{
    key: keyof typeof prefs;
    label: string;
    description: string;
    group: string;
  }> = [
    {
      key: 'emailNewConversation',
      label: 'New conversations',
      description: 'Email when a new conversation starts',
      group: 'Email Notifications',
    },
    {
      key: 'emailProspectCapture',
      label: 'Prospect captured',
      description: 'Email when a new prospect is captured',
      group: 'Email Notifications',
    },
    {
      key: 'emailQuoteAccepted',
      label: 'Quote accepted',
      description: 'Email when a prospect accepts a quote',
      group: 'Email Notifications',
    },
    {
      key: 'emailWeeklyDigest',
      label: 'Weekly digest',
      description: 'Weekly summary of activity',
      group: 'Email Notifications',
    },
    {
      key: 'pushNewMessage',
      label: 'New messages',
      description: 'Push notification for new messages',
      group: 'Push Notifications',
    },
    {
      key: 'pushAppointmentReminder',
      label: 'Appointment reminders',
      description: 'Reminder before scheduled appointments',
      group: 'Push Notifications',
    },
  ];

  const groups = Array.from(new Set(PREF_ITEMS.map((p) => p.group)));

  return (
    <div className="space-y-6 max-w-lg">
      <div>
        <h2 className="text-lg font-semibold text-[var(--color-text)]">Notifications</h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          Choose what notifications you receive.
        </p>
      </div>
      {groups.map((group) => (
        <div key={group}>
          <h3 className="text-sm font-semibold text-[var(--color-text)] mb-3">{group}</h3>
          <div className="space-y-2">
            {PREF_ITEMS.filter((p) => p.group === group).map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] cursor-pointer hover:bg-[var(--color-surface)] transition-colors"
              >
                <div>
                  <p className="text-sm font-medium text-[var(--color-text)]">{item.label}</p>
                  <p className="text-xs text-[var(--color-text-muted)]">{item.description}</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  onChange={() => togglePref(item.key)}
                  className="w-5 h-5 rounded border-[var(--color-border)] text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
                />
              </label>
            ))}
          </div>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <Button variant="primary" onClick={() => mutation.mutate()} isLoading={mutation.isPending}>
          <Save className="w-4 h-4 mr-1.5" /> Save Preferences
        </Button>
        {saved && (
          <span className="flex items-center gap-1 text-sm text-emerald-500">
            <CheckCircle2 className="w-4 h-4" /> Saved
          </span>
        )}
      </div>
    </div>
  );
}
