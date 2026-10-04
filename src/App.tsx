import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  GraduationCap,
  LayoutDashboard,
  Users,
  UserRoundCheck,
  CalendarDays,
  ClipboardCheck,
  BookOpen,
  NotebookPen,
  Wallet,
  ReceiptText,
  Megaphone,
  BarChart3,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  ChevronRight,
  Bell,
  Search,
  ArrowRight,
  Check,
  KeyRound,
  X,
  CalendarRange,
} from 'lucide-react';
import { api, setCsrf, useData } from './api';
import { Context, type Bootstrap } from './context';
import { Avatar, Button, ErrorState, Loading, Modal, Spinner, FormDialog } from './components/ui';
import type { User } from '../shared/types';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const People = lazy(() => import('./pages/People'));
const Academics = lazy(() => import('./pages/Academics'));
const Teaching = lazy(() => import('./pages/Teaching'));
const Attendance = lazy(() => import('./pages/Attendance'));
const Timetable = lazy(() => import('./pages/Timetable'));
const Exams = lazy(() => import('./pages/Exams'));
const Fees = lazy(() => import('./pages/Fees'));
const Communication = lazy(() => import('./pages/Communication'));
const Reports = lazy(() => import('./pages/Reports'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const Accounts = lazy(() => import('./pages/Accounts'));
const Profile = lazy(() => import('./pages/Profile'));
const nav = [
  {
    path: 'dashboard',
    label: 'Overview',
    icon: LayoutDashboard,
    group: 'WORKSPACE',
    roles: ['PRINCIPAL', 'TEACHER', 'STUDENT'],
  },
  {
    path: 'students',
    label: 'Students',
    icon: Users,
    group: 'WORKSPACE',
    roles: ['PRINCIPAL', 'TEACHER'],
  },
  {
    path: 'admissions',
    label: 'Admissions',
    icon: UserRoundCheck,
    group: 'WORKSPACE',
    roles: ['PRINCIPAL'],
  },
  {
    path: 'teachers',
    label: 'Teachers',
    icon: GraduationCap,
    group: 'WORKSPACE',
    roles: ['PRINCIPAL'],
  },
  { path: 'profile', label: 'My profile', icon: Users, group: 'WORKSPACE', roles: ['STUDENT'] },
  {
    path: 'academics',
    label: 'Academic setup',
    icon: BookOpen,
    group: 'ACADEMICS',
    roles: ['PRINCIPAL'],
  },
  {
    path: 'teaching',
    label: 'My classes & subjects',
    icon: BookOpen,
    group: 'ACADEMICS',
    roles: ['TEACHER'],
  },
  {
    path: 'attendance',
    label: 'Attendance',
    icon: ClipboardCheck,
    group: 'ACADEMICS',
    roles: ['PRINCIPAL', 'TEACHER', 'STUDENT'],
  },
  {
    path: 'timetable',
    label: 'Timetable',
    icon: CalendarDays,
    group: 'ACADEMICS',
    roles: ['PRINCIPAL', 'TEACHER', 'STUDENT'],
  },
  {
    path: 'examinations',
    label: 'Exams & results',
    icon: NotebookPen,
    group: 'ACADEMICS',
    roles: ['PRINCIPAL', 'TEACHER', 'STUDENT'],
  },
  {
    path: 'homework',
    label: 'Homework',
    icon: BookOpen,
    group: 'ACADEMICS',
    roles: ['PRINCIPAL', 'TEACHER', 'STUDENT'],
  },
  {
    path: 'fees',
    label: 'Fees & payments',
    icon: Wallet,
    group: 'MANAGEMENT',
    roles: ['PRINCIPAL', 'STUDENT'],
  },
  {
    path: 'notices',
    label: 'Noticeboard',
    icon: Megaphone,
    group: 'MANAGEMENT',
    roles: ['PRINCIPAL', 'TEACHER', 'STUDENT'],
  },
  { path: 'reports', label: 'Reports', icon: BarChart3, group: 'MANAGEMENT', roles: ['PRINCIPAL'] },
  {
    path: 'users',
    label: 'User accounts',
    icon: ShieldCheck,
    group: 'SCHOOL',
    roles: ['PRINCIPAL'],
  },
  {
    path: 'audit',
    label: 'Audit history',
    icon: ReceiptText,
    group: 'SCHOOL',
    roles: ['PRINCIPAL'],
  },
  {
    path: 'settings',
    label: 'School settings',
    icon: Settings,
    group: 'SCHOOL',
    roles: ['PRINCIPAL'],
  },
];
function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await api('auth/login', { method: 'POST', body: { email, password } });
      setCsrf(r.csrf);
      onLogin(r.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="login">
      <aside className="login-story">
        <div className="brand">
          <span className="brand-symbol">
            <GraduationCap />
          </span>
          <span>
            scholar<span className="brand-dot">.</span>
          </span>
        </div>
        <div className="login-story-content">
          <span className="pill-light">A little more organized. A lot more possible.</span>
          <h1>
            Make room
            <br />
            for learning.
          </h1>
          <p>
            One thoughtful workspace for your school.
            <br />
            From the first roll call to the final report card.
          </p>
          <div className="login-art">
            <div className="art-orbit" />
            <div className="art-card">
              <span className="art-icon">
                <GraduationCap size={32} />
              </span>
              <div>
                <strong>Every student. Every possibility.</strong>
                <span>Connected by a better school day.</span>
              </div>
              <div className="art-check">
                <Check size={20} />
              </div>
            </div>
            <div className="art-mini">
              <span className="mini-dot" />
              Built around your school
            </div>
          </div>
        </div>
        <div className="login-foot">THE SCHOOL DAY, SIMPLIFIED.</div>
      </aside>
      <main className="login-main">
        <div className="login-form">
          <div className="mobile-brand">
            <GraduationCap /> scholar.
          </div>
          <div className="eyebrow">YOUR SCHOOL WORKSPACE</div>
          <h2>Welcome back</h2>
          <p>Sign in to start your school day.</p>
          <form onSubmit={submit}>
            <label className="field">
              <span>Email address</span>
              <input
                type="email"
                autoComplete="username"
                placeholder="you@school.edu"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && <ErrorState message={error} />}
            <Button type="submit" className="login-submit" disabled={busy}>
              {busy ? <Spinner /> : null}Sign in <ArrowRight size={18} />
            </Button>
          </form>
          <div className="login-help">
            <ShieldCheck size={18} />
            <span>
              Access is provided by your school.
              <br />
              For account help, contact your Principal.
            </span>
          </div>
        </div>
        <footer>Scholar School Management · Secure by design</footer>
      </main>
    </div>
  );
}
function PasswordForm({
  onDone,
  onClose,
  forced = false,
}: {
  onDone: () => void;
  onClose: () => void;
  forced?: boolean;
}) {
  return (
    <FormDialog
      title={forced ? 'Set your own password' : 'Change password'}
      description={
        forced
          ? 'Your account uses a temporary password. Set a private password to enter the workspace.'
          : 'Other sessions will be signed out after this change.'
      }
      fields={[
        { key: 'current', label: 'Current password', type: 'password', span: true },
        {
          key: 'password',
          label: 'New password',
          type: 'password',
          span: true,
          hint: 'Use at least 12 characters. Avoid names and common phrases.',
        },
      ]}
      onSave={async (v) => {
        await api('auth/password', { method: 'POST', body: v });
        onDone();
      }}
      onClose={onClose}
      submitLabel="Update password"
    />
  );
}
function Workspace({
  user,
  onUser,
  onLogout,
}: {
  user: User;
  onUser: (u: User) => void;
  onLogout: () => Promise<void>;
}) {
  const bootstrap = useData<Bootstrap>(user.must_change_password ? null : 'bootstrap', false),
    [path, setPath] = useState(location.pathname.slice(1) || 'dashboard'),
    [mobile, setMobile] = useState(false),
    [toast, setToast] = useState(''),
    [password, setPasswordOpen] = useState(false),
    [globalSearch, setGlobalSearch] = useState('');
  const [confirmation, setConfirmation] = useState<{
      title: string;
      message: string;
      action: () => Promise<unknown>;
    } | null>(null),
    [busy, setBusy] = useState(false),
    [confirmError, setConfirmError] = useState('');
  const navigate = useCallback((to: string) => {
    const target = '/' + to.replace(/^\//, '');
    history.pushState({}, '', target);
    setPath(target.slice(1).split('?')[0]);
    setMobile(false);
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    const fn = () => setPath(location.pathname.slice(1) || 'dashboard');
    window.addEventListener('popstate', fn);
    return () => window.removeEventListener('popstate', fn);
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(''), 5000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  const refreshUser = async () => {
    const r = await api('auth/me');
    setCsrf(r.csrf);
    onUser(r.user);
    bootstrap.refresh();
  };
  if (user.must_change_password)
    return (
      <div className="login-required">
        <PasswordForm forced onDone={refreshUser} onClose={() => void onLogout()} />
      </div>
    );
  if (bootstrap.error)
    return (
      <main className="fatal">
        <ErrorState message={bootstrap.error} retry={bootstrap.refresh} />
        <Button variant="secondary" onClick={() => void onLogout()}>
          Sign out
        </Button>
      </main>
    );
  if (!bootstrap.data)
    return (
      <main className="fatal">
        <div className="brand">
          <GraduationCap /> scholar.
        </div>
        <Loading />
      </main>
    );
  const data = bootstrap.data,
    allowed = nav.filter((n) => n.roles.includes(user.role)),
    active = allowed.find((n) => n.path === path),
    currentYear = data.years.find((y) => y.id === data.settings.current_year_id);
  const confirm = (title: string, message: string, action: () => Promise<unknown>) => {
    setConfirmation({ title, message, action });
    setConfirmError('');
  };
  return (
    <Context.Provider
      value={{ user, data, refresh: bootstrap.refresh, notify: setToast, confirm, navigate }}
    >
      <div className="app-shell">
        <div className={`sidebar-scrim ${mobile ? 'open' : ''}`} onClick={() => setMobile(false)} />
        <aside className={`sidebar ${mobile ? 'open' : ''}`}>
          <button className="brand" onClick={() => navigate('dashboard')}>
            <span className="brand-symbol">
              <GraduationCap size={24} />
            </span>
            <span>
              scholar<span className="brand-dot">.</span>
            </span>
          </button>
          <div className="workspace-label">SCHOOL WORKSPACE</div>
          <nav>
            {['WORKSPACE', 'ACADEMICS', 'MANAGEMENT', 'SCHOOL'].map((group) => {
              const links = allowed.filter((n) => n.group === group);
              return links.length ? (
                <div className="nav-group" key={group}>
                  <div className="nav-label">{group}</div>
                  {links.map((n) => (
                    <button
                      key={n.path}
                      className={`nav-link ${path === n.path ? 'active' : ''}`}
                      onClick={() => navigate(n.path)}
                      aria-current={path === n.path ? 'page' : undefined}
                    >
                      <n.icon size={18} />
                      <span>{n.label}</span>
                      {path === n.path && <span className="nav-dot" />}
                    </button>
                  ))}
                </div>
              ) : null;
            })}
          </nav>
          <div className="sidebar-bottom">
            <div className="school-mini">
              <div className="school-mini-icon">
                {data.settings.logo ? (
                  <img src={data.settings.logo} alt="School logo" />
                ) : (
                  <GraduationCap size={19} />
                )}
              </div>
              <div>
                <strong>{data.settings.name}</strong>
                <small>{currentYear?.name || 'Set up your academic year'}</small>
              </div>
            </div>
            <button className="signout" onClick={() => void onLogout()}>
              <LogOut size={17} />
              Sign out
            </button>
          </div>
        </aside>
        <div className="main-shell">
          <header className="topbar">
            <div className="breadcrumb">
              <button
                className="icon-btn mobile-menu"
                onClick={() => setMobile(true)}
                aria-label="Open navigation"
              >
                <Menu size={22} />
              </button>
              <span>Workspace</span>
              <ChevronRight size={14} />
              <strong>{active?.label || 'Page not found'}</strong>
            </div>
            <div className="topbar-right">
              {user.role === 'PRINCIPAL' && (
                <form
                  className="global-search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    navigate(`students?search=${encodeURIComponent(globalSearch)}`);
                  }}
                >
                  <Search size={16} />
                  <input
                    placeholder="Find a student…"
                    aria-label="Find a student"
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                  />
                  <kbd>↵</kbd>
                </form>
              )}
              <button
                className="icon-btn notice-bell"
                aria-label="Open noticeboard"
                onClick={() => navigate('notices')}
              >
                <Bell size={19} />
              </button>
              <span className="top-divider" />
              <button
                className="profile-button"
                onClick={() => setPasswordOpen(true)}
                title="Change your password"
              >
                <Avatar name={user.name} />
                <span>
                  <strong>{user.name}</strong>
                  <small>{user.role.charAt(0) + user.role.slice(1).toLowerCase()}</small>
                </span>
              </button>
            </div>
          </header>
          <main className="page-content">
            <div className="workspace-status">
              <span>
                <span className="status-dot" />
                {data.mode === 'cloud' ? 'Central school database' : 'Local development workspace'}
              </span>
              <span>
                <CalendarRange size={14} />
                {currentYear?.name || 'No current academic year'}
              </span>
            </div>
            <Suspense fallback={<Loading />}>
              {!active ? (
                <div className="card empty">
                  <h1>Page not available</h1>
                  <p>Your account does not have access to this page.</p>
                  <Button onClick={() => navigate('dashboard')}>Back to overview</Button>
                </div>
              ) : path === 'dashboard' ? (
                <Dashboard />
              ) : ['students', 'teachers', 'admissions'].includes(path) ? (
                <People key={path} mode={path as 'students' | 'teachers' | 'admissions'} />
              ) : path === 'academics' ? (
                <Academics />
              ) : path === 'teaching' ? (
                <Teaching />
              ) : path === 'attendance' ? (
                <Attendance />
              ) : path === 'timetable' ? (
                <Timetable />
              ) : path === 'examinations' ? (
                <Exams />
              ) : path === 'fees' ? (
                <Fees />
              ) : ['homework', 'notices'].includes(path) ? (
                <Communication key={path} mode={path as 'homework' | 'notices'} />
              ) : ['reports', 'audit'].includes(path) ? (
                <Reports key={path} mode={path as 'reports' | 'audit'} />
              ) : path === 'users' ? (
                <Accounts />
              ) : path === 'profile' ? (
                <Profile />
              ) : (
                <SettingsPage />
              )}
            </Suspense>
            <footer className="page-footer">
              <span>Scholar · A better school day</span>
              <span>Connected records. Clear decisions.</span>
            </footer>
          </main>
        </div>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={19} />
          {toast}
          <button onClick={() => setToast('')} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}
      {password && (
        <PasswordForm
          onDone={() => {
            setPasswordOpen(false);
            setToast('Password updated.');
            void refreshUser();
          }}
          onClose={() => setPasswordOpen(false)}
        />
      )}{' '}
      {confirmation && (
        <Modal
          title={confirmation.title}
          onClose={() => {
            if (!busy) setConfirmation(null);
          }}
        >
          <p className="confirm-description">{confirmation.message}</p>
          {confirmError && <ErrorState message={confirmError} />}
          <div className="modal-footer">
            <Button variant="secondary" disabled={busy} onClick={() => setConfirmation(null)}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await confirmation.action();
                  setConfirmation(null);
                } catch (e) {
                  setConfirmError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy && <Spinner />}Confirm
            </Button>
          </div>
        </Modal>
      )}
    </Context.Provider>
  );
}
export default function App() {
  const [user, setUser] = useState<User | null>(null),
    [checking, setChecking] = useState(true);
  useEffect(() => {
    api('auth/me')
      .then((r) => {
        setCsrf(r.csrf);
        setUser(r.user);
      })
      .catch(() => {})
      .finally(() => setChecking(false));
    const fn = () => {
      setUser(null);
      setCsrf('');
    };
    window.addEventListener('session-expired', fn);
    return () => window.removeEventListener('session-expired', fn);
  }, []);
  const logout = async () => {
    try {
      await api('auth/logout', { method: 'POST', body: {} });
    } finally {
      setUser(null);
      setCsrf('');
    }
  };
  if (checking)
    return (
      <div className="fatal">
        <Loading />
      </div>
    );
  return user ? (
    <Workspace user={user} onUser={setUser} onLogout={logout} />
  ) : (
    <Login onLogin={setUser} />
  );
}
