import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from './firebase';

const SESSION_KEY = 'umr_view_session_logged_v2';
const VISITOR_ALL_KEY = 'umr_visitor_all_v1';
const VISITOR_DAY_KEY = 'umr_visitor_day_v1';
const OWNER_EXCLUDE_KEY = 'umr_exclude_owner_views_v1';
const OWNER_EMAILS = ['umarkhaskheli776@gmail.com', 'umarkhaskheli74@gmail.com'];

let inFlightTrack: Promise<boolean> | null = null;
let trackedInPageLoad = false;

export function isOwnerAccountEmail(email?: string | null): boolean {
  if (!email) return false;
  return OWNER_EMAILS.includes(email.trim().toLowerCase());
}

export function isOwnerDeviceExcluded(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(OWNER_EXCLUDE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setOwnerDeviceExcluded(excluded: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (excluded) {
      window.localStorage.setItem(OWNER_EXCLUDE_KEY, '1');
    } else {
      window.localStorage.removeItem(OWNER_EXCLUDE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function isDevPreviewHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.startsWith('ais-dev-') || host === 'localhost' || host === '127.0.0.1';
}

export interface DailyViewStat {
  date: string;
  views: number;
  uniqueVisitors: number;
}

export interface AppViewStats {
  totalViews: number;
  uniqueVisitors: number;
  todayViews: number;
  todayVisitors: number;
  recentDays: DailyViewStat[];
}

export function getPakistanDateKey(): string {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // fallback below
  }
  return new Date().toISOString().slice(0, 10);
}

async function incrementOrCreate(
  ref: ReturnType<typeof doc>,
  updatePayload: Record<string, unknown>,
  createPayload: Record<string, unknown>
): Promise<void> {
  try {
    await updateDoc(ref, updatePayload);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    const msg = String(err);
    // When allow get is restricted (admin-only), updateDoc on a non-existent doc returns permission-denied instead of not-found
    if (
      code === 'not-found' ||
      code === 'permission-denied' ||
      msg.includes('No document to update') ||
      msg.includes('PERMISSION_DENIED')
    ) {
      try {
        await setDoc(ref, createPayload);
      } catch (setErr: unknown) {
        const setCode = (setErr as { code?: string })?.code;
        if (setCode === 'permission-denied' || setCode === 'already-exists') {
          await updateDoc(ref, updatePayload);
        } else {
          throw setErr;
        }
      }
    } else {
      throw err;
    }
  }
}

export async function trackAppView(options?: {
  userEmail?: string | null;
  isFounder?: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('owner') === '1' || params.get('founder') === '1') {
      setOwnerDeviceExcluded(true);
      return false;
    }
  } catch {
    // ignore URL search parsing errors
  }

  if (options?.isFounder || isOwnerAccountEmail(options?.userEmail)) {
    setOwnerDeviceExcluded(true);
    return false;
  }

  if (isOwnerDeviceExcluded() || isDevPreviewHost()) {
    return false;
  }

  if (trackedInPageLoad) return false;

  try {
    if (window.sessionStorage.getItem(SESSION_KEY) === '1') {
      return false;
    }
  } catch {
    // continue if sessionStorage is unavailable
  }

  if (inFlightTrack) {
    return inFlightTrack;
  }

  inFlightTrack = (async () => {
    const todayKey = getPakistanDateKey();
    let isNewAllTime = true;
    let isNewToday = true;

    try {
      isNewAllTime = window.localStorage.getItem(VISITOR_ALL_KEY) !== '1';
      isNewToday = window.localStorage.getItem(VISITOR_DAY_KEY) !== todayKey;
    } catch {
      // proceed cleanly if localStorage is blocked
    }

    const summaryRef = doc(db, 'store_metrics', 'summary');
    const summaryUpdate: Record<string, unknown> = {
      totalViews: increment(1),
      updatedAt: serverTimestamp(),
    };
    if (isNewAllTime) {
      summaryUpdate.uniqueVisitors = increment(1);
    }

    const dailyRef = doc(db, 'daily_views', todayKey);
    const dailyUpdate: Record<string, unknown> = {
      views: increment(1),
      updatedAt: serverTimestamp(),
    };
    if (isNewToday) {
      dailyUpdate.uniqueVisitors = increment(1);
    }

    const results = await Promise.allSettled([
      incrementOrCreate(summaryRef, summaryUpdate, {
        totalViews: 1,
        uniqueVisitors: isNewAllTime ? 1 : 0,
        updatedAt: serverTimestamp(),
      }),
      incrementOrCreate(dailyRef, dailyUpdate, {
        date: todayKey,
        views: 1,
        uniqueVisitors: isNewToday ? 1 : 0,
        updatedAt: serverTimestamp(),
      }),
    ]);

    const anySucceeded = results.some((r) => r.status === 'fulfilled');
    if (anySucceeded) {
      trackedInPageLoad = true;
      try {
        window.sessionStorage.setItem(SESSION_KEY, '1');
      } catch {
        // ignore
      }
      try {
        window.localStorage.setItem(VISITOR_ALL_KEY, '1');
        window.localStorage.setItem(VISITOR_DAY_KEY, todayKey);
      } catch {
        // ignore
      }
    }

    return anySucceeded;
  })();

  try {
    return await inFlightTrack;
  } finally {
    inFlightTrack = null;
  }
}

export async function fetchAppViewStats(): Promise<AppViewStats> {
  const todayKey = getPakistanDateKey();
  const [summaryRes, dailyRes] = await Promise.allSettled([
    getDoc(doc(db, 'store_metrics', 'summary')),
    getDocs(query(collection(db, 'daily_views'), limit(60))),
  ]);

  if (summaryRes.status === 'rejected' && dailyRes.status === 'rejected') {
    throw summaryRes.reason;
  }

  const summaryData =
    summaryRes.status === 'fulfilled' && summaryRes.value.exists()
      ? (summaryRes.value.data() as { totalViews?: number; uniqueVisitors?: number })
      : {};

  const allDays: DailyViewStat[] =
    dailyRes.status === 'fulfilled'
      ? dailyRes.value.docs
          .map((d) => {
            const raw = d.data() as { date?: string; views?: number; uniqueVisitors?: number };
            return {
              date: raw.date || d.id,
              views: Number(raw.views || 0),
              uniqueVisitors: Number(raw.uniqueVisitors || 0),
            };
          })
          .sort((a, b) => b.date.localeCompare(a.date))
      : [];

  const recentDays = allDays.slice(0, 7);
  const todayEntry = allDays.find((d) => d.date === todayKey);
  const dailyViewsSum = allDays.reduce((s, d) => s + d.views, 0);
  const dailyVisitorsSum = allDays.reduce((s, d) => s + d.uniqueVisitors, 0);

  return {
    totalViews: Math.max(Number(summaryData.totalViews || 0), dailyViewsSum),
    uniqueVisitors: Math.max(
      Number(summaryData.uniqueVisitors || 0),
      Math.min(dailyVisitorsSum, dailyViewsSum)
    ),
    todayViews: todayEntry?.views || 0,
    todayVisitors: todayEntry?.uniqueVisitors || 0,
    recentDays,
  };
}
