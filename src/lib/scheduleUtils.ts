import type { AppointmentRecord, ClinicRecord, WeekdayCode } from '../types/clinic';

export const WEEKDAYS_ORDER: WeekdayCode[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface ResolvedClinicSchedule {
  doctorName: string;
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
  slotDurationMins: 10 | 15 | 20 | 30;
  workingDays: WeekdayCode[];
  acceptingWalkIns: boolean;
}

export interface TimeSlotStatus {
  time24: string;
  label: string;
  shift: 'Morning' | 'Evening';
  booked: boolean;
  patientName?: string;
}

export interface DailyScheduleAvailability {
  weekdayCode: WeekdayCode;
  isOpenDay: boolean;
  morningSlots: TimeSlotStatus[];
  eveningSlots: TimeSlotStatus[];
  totalCount: number;
  availableCount: number;
}

export function resolveClinicSchedule(clinic: ClinicRecord): ResolvedClinicSchedule {
  return {
    doctorName: clinic.doctorName?.trim() || 'Attending Physician',
    morningStart: clinic.morningStart !== undefined ? clinic.morningStart : '09:00',
    morningEnd: clinic.morningEnd !== undefined ? clinic.morningEnd : '13:00',
    eveningStart: clinic.eveningStart !== undefined ? clinic.eveningStart : '17:00',
    eveningEnd: clinic.eveningEnd !== undefined ? clinic.eveningEnd : '20:30',
    slotDurationMins:
      clinic.slotDurationMins === 10 ||
      clinic.slotDurationMins === 15 ||
      clinic.slotDurationMins === 20 ||
      clinic.slotDurationMins === 30
        ? clinic.slotDurationMins
        : 15,
    workingDays:
      Array.isArray(clinic.workingDays) && clinic.workingDays.length > 0
        ? clinic.workingDays
        : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    acceptingWalkIns: clinic.acceptingWalkIns !== undefined ? clinic.acceptingWalkIns : true,
  };
}

export function parseTimeToMinutes(hhmm: string): number | null {
  const match = /^([0-2]\d):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

export function formatMinutes12h(totalMins: number): string {
  const h24 = Math.floor(totalMins / 60) % 24;
  const mins = totalMins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

export function formatTime12h(hhmm: string): string {
  const mins = parseTimeToMinutes(hhmm);
  if (mins === null) return '';
  return formatMinutes12h(mins);
}

export function getWeekdayCode(isoDate: string): WeekdayCode {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return 'Mon';
  }
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const map: WeekdayCode[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return map[dt.getDay()] || 'Mon';
}

function buildShiftSlots(
  startStr: string,
  endStr: string,
  durationMins: number,
  shift: 'Morning' | 'Evening',
  bookedMap: Map<string, string>,
): TimeSlotStatus[] {
  const start = parseTimeToMinutes(startStr);
  const end = parseTimeToMinutes(endStr);
  if (start === null || end === null || end <= start) return [];

  const result: TimeSlotStatus[] = [];
  for (let t = start; t + durationMins <= end; t += durationMins) {
    const label = formatMinutes12h(t);
    const hh = String(Math.floor(t / 60)).padStart(2, '0');
    const mm = String(t % 60).padStart(2, '0');
    const bookedPatient = bookedMap.get(label.toUpperCase());
    result.push({
      time24: `${hh}:${mm}`,
      label,
      shift,
      booked: Boolean(bookedPatient),
      patientName: bookedPatient,
    });
  }
  return result;
}

export function generateDailyAvailability(
  clinic: ClinicRecord,
  isoDate: string,
  appointmentsForDate: AppointmentRecord[],
): DailyScheduleAvailability {
  const schedule = resolveClinicSchedule(clinic);
  const weekdayCode = getWeekdayCode(isoDate);
  const isOpenDay = schedule.workingDays.includes(weekdayCode);

  if (!isOpenDay) {
    return {
      weekdayCode,
      isOpenDay: false,
      morningSlots: [],
      eveningSlots: [],
      totalCount: 0,
      availableCount: 0,
    };
  }

  const bookedMap = new Map<string, string>();
  for (const appt of appointmentsForDate) {
    if (appt.status === 'cancelled') continue;
    bookedMap.set(appt.slotTime.trim().toUpperCase(), appt.patientName);
  }

  const morningSlots = buildShiftSlots(
    schedule.morningStart,
    schedule.morningEnd,
    schedule.slotDurationMins,
    'Morning',
    bookedMap,
  );
  const eveningSlots = buildShiftSlots(
    schedule.eveningStart,
    schedule.eveningEnd,
    schedule.slotDurationMins,
    'Evening',
    bookedMap,
  );

  const allSlots = [...morningSlots, ...eveningSlots];
  const availableCount = allSlots.filter((s) => !s.booked).length;

  return {
    weekdayCode,
    isOpenDay: true,
    morningSlots,
    eveningSlots,
    totalCount: allSlots.length,
    availableCount,
  };
}

export function formatShiftTimingsLine(schedule: ResolvedClinicSchedule): string {
  const parts: string[] = [];
  const mStart = formatTime12h(schedule.morningStart);
  const mEnd = formatTime12h(schedule.morningEnd);
  if (mStart && mEnd) parts.push(`Morning ${mStart} – ${mEnd}`);

  const eStart = formatTime12h(schedule.eveningStart);
  const eEnd = formatTime12h(schedule.eveningEnd);
  if (eStart && eEnd) parts.push(`Evening ${eStart} – ${eEnd}`);

  return parts.length > 0 ? parts.join(' · ') : 'By appointment';
}
