'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  Plus,
  Clock,
  MapPin,
  User as UserIcon,
  CheckCircle2,
  XCircle,
  Video,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

// ─── Types ──────────────────────────────────────────────────────────────────

interface Appointment {
  id: string;
  title: string;
  type: string;
  status: 'scheduled' | 'completed' | 'cancelled' | 'no_show';
  startTime: string;
  endTime: string;
  timezone: string;
  location?: string;
  meetingUrl?: string;
  notes?: string;
  prospect?: { id: string; firstName: string; lastName: string; email: string };
  assignedTo?: { id: string; firstName: string; lastName: string };
  createdAt: string;
}

interface PaginatedResult<T> {
  data: T[];
  meta: { total: number; page: number; pageSize: number; totalPages: number };
}

// ─── API ────────────────────────────────────────────────────────────────────

async function fetchAppointments(
  params: Record<string, string>,
): Promise<PaginatedResult<Appointment>> {
  const { data } = await apiClient.get<PaginatedResult<Appointment>>('/calendar/appointments', {
    params: { pageSize: '100', ...params },
  });
  return data;
}

async function createAppointment(dto: Record<string, unknown>): Promise<Appointment> {
  const { data } = await apiClient.post<Appointment>('/calendar/appointments', dto);
  return data;
}

async function cancelAppointment(id: string, reason: string): Promise<void> {
  await apiClient.post(`/calendar/appointments/${id}/cancel`, { reason });
}

async function completeAppointment(id: string): Promise<void> {
  await apiClient.post(`/calendar/appointments/${id}/complete`);
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const statusColors: Record<string, string> = {
  scheduled: 'bg-blue-500',
  completed: 'bg-emerald-500',
  cancelled: 'bg-gray-400',
  no_show: 'bg-red-500',
};

function getDaysInMonth(year: number, month: number): Date[] {
  const days: Date[] = [];
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  // Pad start of week
  const startDay = firstDay.getDay();
  for (let i = startDay - 1; i >= 0; i--) {
    days.push(new Date(year, month, -i));
  }
  // Days of month
  for (let d = 1; d <= lastDay.getDate(); d++) {
    days.push(new Date(year, month, d));
  }
  // Pad end of week
  const remaining = 7 - (days.length % 7);
  if (remaining < 7) {
    for (let i = 1; i <= remaining; i++) {
      days.push(new Date(year, month + 1, i));
    }
  }
  return days;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ─── Component ──────────────────────────────────────────────────────────────

export default function CalendarPage() {
  const queryClient = useQueryClient();
  const today = new Date();
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    type: 'call',
    startTime: '',
    endTime: '',
    location: '',
    notes: '',
    prospectId: '',
  });

  const firstOfMonth = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-01`;
  const lastOfMonth = new Date(currentYear, currentMonth + 1, 0);
  const endOfMonth = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(lastOfMonth.getDate()).padStart(2, '0')}`;

  const { data: appointmentsData, isLoading } = useQuery({
    queryKey: ['appointments', currentYear, currentMonth],
    queryFn: () =>
      fetchAppointments({
        from: firstOfMonth,
        to: endOfMonth,
      }),
  });

  const appointments = appointmentsData?.data ?? [];
  const days = useMemo(
    () => getDaysInMonth(currentYear, currentMonth),
    [currentYear, currentMonth],
  );

  // Group appointments by date
  const appointmentsByDate = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    appointments.forEach((a) => {
      const dateStr = a.startTime.split('T')[0];
      if (!map.has(dateStr)) map.set(dateStr, []);
      map.get(dateStr)!.push(a);
    });
    return map;
  }, [appointments]);

  // Get appointments for selected date
  const selectedAppointments = selectedDate ? (appointmentsByDate.get(selectedDate) ?? []) : [];

  const createMutation = useMutation({
    mutationFn: () => createAppointment(formData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      setShowCreateDialog(false);
      setFormData({
        title: '',
        type: 'call',
        startTime: '',
        endTime: '',
        location: '',
        notes: '',
        prospectId: '',
      });
    },
  });

  const completeMutation = useMutation({
    mutationFn: completeAppointment,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['appointments'] }),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelAppointment(id, 'Cancelled by user'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['appointments'] }),
  });

  const prevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const todayStr = today.toISOString().split('T')[0];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: 'hsl(var(--primary)/0.12)' }}
          >
            <CalendarDays className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--color-text)]">Calendar</h1>
            <p className="text-sm text-[var(--color-text-muted)]">
              Manage appointments and scheduled activities.
            </p>
          </div>
        </div>
        <Button variant="primary" size="sm" onClick={() => setShowCreateDialog(true)}>
          <Plus className="w-4 h-4 mr-1.5" />
          New Appointment
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar Grid */}
        <div className="lg:col-span-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
          {/* Month navigation */}
          <div className="flex items-center justify-between mb-5">
            <Button variant="ghost" size="icon-sm" onClick={prevMonth}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <h2 className="text-lg font-semibold text-[var(--color-text)]">
              {MONTHS[currentMonth]} {currentYear}
            </h2>
            <Button variant="ghost" size="icon-sm" onClick={nextMonth}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS.map((d) => (
              <div
                key={d}
                className="text-center text-xs font-semibold text-[var(--color-text-muted)] py-2"
              >
                {d}
              </div>
            ))}
          </div>

          {/* Day cells */}
          {isLoading ? (
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 35 }).map((_, i) => (
                <Skeleton key={i} className="h-20 rounded-lg" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1">
              {days.map((day, idx) => {
                const dateStr = day.toISOString().split('T')[0];
                const isCurrentMonth = day.getMonth() === currentMonth;
                const isToday = dateStr === todayStr;
                const isSelected = dateStr === selectedDate;
                const dayAppointments = appointmentsByDate.get(dateStr) ?? [];

                return (
                  <button
                    key={idx}
                    onClick={() => setSelectedDate(dateStr)}
                    className={cn(
                      'h-20 p-1.5 rounded-lg text-left transition-all duration-150 relative',
                      'border border-transparent',
                      !isCurrentMonth && 'opacity-30',
                      isToday && 'ring-2 ring-[var(--color-primary)]',
                      isSelected && 'bg-[hsl(var(--primary)/0.08)] border-[var(--color-primary)]',
                      !isSelected && 'hover:bg-[var(--color-surface-2)]',
                    )}
                  >
                    <span
                      className={cn(
                        'text-xs font-medium',
                        isToday
                          ? 'text-[var(--color-primary)] font-bold'
                          : 'text-[var(--color-text)]',
                      )}
                    >
                      {day.getDate()}
                    </span>
                    <div className="mt-0.5 space-y-0.5">
                      {dayAppointments.slice(0, 2).map((a) => (
                        <div
                          key={a.id}
                          className="flex items-center gap-1 text-[9px] leading-tight truncate"
                        >
                          <span
                            className={cn(
                              'w-1.5 h-1.5 rounded-full shrink-0',
                              statusColors[a.status],
                            )}
                          />
                          <span className="text-[var(--color-text-muted)] truncate">{a.title}</span>
                        </div>
                      ))}
                      {dayAppointments.length > 2 && (
                        <span className="text-[9px] text-[var(--color-primary)] font-medium">
                          +{dayAppointments.length - 2} more
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right panel: Selected date details */}
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
          <h3 className="text-sm font-semibold text-[var(--color-text)] mb-4">
            {selectedDate
              ? new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })
              : 'Select a date'}
          </h3>

          {selectedDate ? (
            selectedAppointments.length === 0 ? (
              <div className="text-center py-8">
                <CalendarDays className="w-8 h-8 text-[var(--color-text-muted)] mx-auto mb-2 opacity-40" />
                <p className="text-sm text-[var(--color-text-muted)]">No appointments this day</p>
              </div>
            ) : (
              <div className="space-y-3">
                {selectedAppointments.map((a) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-[var(--color-text)]">{a.title}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="secondary" className="text-[10px]">
                            {a.type}
                          </Badge>
                          <span className={cn('w-2 h-2 rounded-full', statusColors[a.status])} />
                          <span className="text-[10px] text-[var(--color-text-muted)] capitalize">
                            {a.status}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                      <Clock className="w-3 h-3" />
                      {new Date(a.startTime).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      —{' '}
                      {new Date(a.endTime).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                    {a.location && (
                      <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                        <MapPin className="w-3 h-3" />
                        {a.location}
                      </div>
                    )}
                    {a.meetingUrl && (
                      <div className="flex items-center gap-1.5 text-xs">
                        <Video className="w-3 h-3 text-[var(--color-primary)]" />
                        <a
                          href={a.meetingUrl}
                          target="_blank"
                          rel="noopener"
                          className="text-[var(--color-primary)] hover:underline"
                        >
                          Join Meeting
                        </a>
                      </div>
                    )}
                    {a.prospect && (
                      <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                        <UserIcon className="w-3 h-3" />
                        {a.prospect.firstName} {a.prospect.lastName}
                      </div>
                    )}
                    {a.status === 'scheduled' && (
                      <div className="flex gap-2 mt-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => completeMutation.mutate(a.id)}
                          disabled={completeMutation.isPending}
                          className="text-xs"
                        >
                          <CheckCircle2 className="w-3 h-3 mr-1" /> Complete
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => cancelMutation.mutate(a.id)}
                          disabled={cancelMutation.isPending}
                          className="text-xs text-[var(--color-error)]"
                        >
                          <XCircle className="w-3 h-3 mr-1" /> Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="text-center py-8">
              <p className="text-sm text-[var(--color-text-muted)]">
                Click a date to see appointments
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Create Dialog */}
      <Dialog
        open={showCreateDialog}
        onClose={() => setShowCreateDialog(false)}
        title="New Appointment"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
        >
          <Input
            label="Title"
            value={formData.title}
            onChange={(e) => setFormData((f) => ({ ...f, title: e.target.value }))}
            placeholder="Sales demo with prospect"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Start Time"
              type="datetime-local"
              value={formData.startTime}
              onChange={(e) => setFormData((f) => ({ ...f, startTime: e.target.value }))}
              required
            />
            <Input
              label="End Time"
              type="datetime-local"
              value={formData.endTime}
              onChange={(e) => setFormData((f) => ({ ...f, endTime: e.target.value }))}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                Type
              </label>
              <select
                value={formData.type}
                onChange={(e) => setFormData((f) => ({ ...f, type: e.target.value }))}
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] text-[var(--color-text)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              >
                <option value="call">Call</option>
                <option value="meeting">Meeting</option>
                <option value="demo">Demo</option>
                <option value="follow_up">Follow Up</option>
              </select>
            </div>
            <Input
              label="Location"
              value={formData.location}
              onChange={(e) => setFormData((f) => ({ ...f, location: e.target.value }))}
              placeholder="Zoom / Office"
            />
          </div>
          <Input
            label="Notes"
            value={formData.notes}
            onChange={(e) => setFormData((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Agenda or preparation notes…"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" type="button" onClick={() => setShowCreateDialog(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={createMutation.isPending}>
              Create Appointment
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
