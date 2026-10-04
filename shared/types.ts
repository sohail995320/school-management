export type Role = 'PRINCIPAL' | 'TEACHER' | 'STUDENT';
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  must_change_password: boolean;
  student_id?: string;
  teacher_id?: string;
}
export type Row = Record<string, any>;
export interface Page<T = Row> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
export interface GradeRule {
  min: number;
  grade: string;
}
export function gradeFor(percentage: number, rules: GradeRule[]) {
  return [...rules].sort((a, b) => b.min - a.min).find((r) => percentage >= r.min)?.grade ?? 'F';
}
export function attendanceSummary(rows: { status: string; count?: number }[]) {
  const count = (s: string) =>
    rows.filter((r) => r.status === s).reduce((n, r) => n + Number(r.count ?? 1), 0);
  const present = count('Present'),
    late = count('Late'),
    absent = count('Absent'),
    leave = count('Leave');
  const denominator = present + late + absent;
  return {
    present,
    late,
    absent,
    leave,
    percentage: denominator ? Math.round(((present + late) / denominator) * 1000) / 10 : null,
  };
}
export function moneyToCents(value: string | number) {
  const s = String(value).trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s))
    throw new Error('Enter a valid amount with up to two decimal places.');
  const [whole, fraction = ''] = s.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}
export function formatMoney(cents: number, currency = 'PKR') {
  return new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(cents) / 100);
}
