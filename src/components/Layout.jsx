import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, homePathFor } from '../context/AuthContext';
import Icon from './Icon';
import { useTheme } from '../context/ThemeContext';
import './Layout.css';

const LINKS = {
  admin: [
    { to: '/admin', label: 'Dashboard', icon: 'dashboard', end: true },
    { to: '/admin/events', label: 'Events', icon: 'events' },
    { to: '/admin/users', label: 'Users', icon: 'users' },
    { to: '/admin/audit', label: 'Audit log', icon: 'audit' },
    { to: '/admin/settings', label: 'Settings', icon: 'settings' },
  ],
  judge: [
    { to: '/judge', label: 'My pitches', icon: 'star', end: true },
    { to: '/judge/completed', label: 'Completed', icon: 'checkCircle' },
  ],
  presenter: [{ to: '/presenter', label: 'My dashboard', icon: 'dashboard', end: true }],
  guest: [
    { to: '/', label: 'Home', icon: 'home', end: true },
    { to: '/login', label: 'Log in', icon: 'login' },
    { to: '/register', label: 'Sign up', icon: 'userPlus' },
    { to: '/privacy', label: 'Privacy', icon: 'shield' },
  ],
};

const ROLE_LABEL = { admin: 'Administrator', judge: 'Judge', presenter: 'Presenter' };

function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export default function Layout() {
  const { profile, settings, unread, logout, offline } = useAuth();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pe-sidebar') === 'mini');
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const links = LINKS[profile?.role] || LINKS.guest;
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  useEffect(() => setDrawer(false), [location.pathname]);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem('pe-sidebar', c ? 'full' : 'mini');
      return !c;
    });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const brand = (
    <Link to={profile ? homePathFor(profile) : '/'} className="brand">
      {settings?.logoUrl ? (
        <img src={settings.logoUrl} alt="" className="brand-logo" />
      ) : (
        <span className="brand-mark">
          <Icon name="star" size={18} stroke={2.4} />
        </span>
      )}
      <span className="brand-text">
        <strong>Pitching Evaluator</strong>
        <small>{settings?.orgName || 'Pitch competitions'}</small>
      </span>
    </Link>
  );

  const themeButton = (
    <button
      type="button"
      className="icon-btn theme-btn"
      onClick={toggleTheme}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  );

  // ---------- Logged-out pages: simple top navigation, no sidebar ----------
  if (!profile) {
    return (
      <div className="public-shell">
        <header className="public-nav">
          <div className="public-nav-inner">
            {brand}
            <nav className={`public-links ${drawer ? 'open' : ''}`}>
              {LINKS.guest.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} className="public-link">
                  {l.label}
                </NavLink>
              ))}
            </nav>
            <div className="public-actions">
              {themeButton}
              <Link to="/register" className="btn btn-primary btn-sm hide-mobile">
                Sign up
              </Link>
              <button
                type="button"
                className="icon-btn only-mobile"
                aria-label={drawer ? 'Close menu' : 'Open menu'}
                onClick={() => setDrawer((d) => !d)}
              >
                <Icon name={drawer ? 'close' : 'menu'} />
              </button>
            </div>
          </div>
        </header>

        <main className="main public-main">
          {offline && (
            <div className="alert alert-warning">
              ⚠️ Cannot reach the database. Check your internet connection and the Firebase settings, then refresh the page.
            </div>
          )}
          <Outlet />
        </main>

        <footer className="footer public-footer">
          Pitching Evaluator — academic prototype for pitch evaluation in a KASITDA-related programme context. Not an official KASITDA system.{' '}
          <Link to="/privacy">Privacy notice</Link>
        </footer>
      </div>
    );
  }

  return (
    <div className={`shell ${collapsed ? 'shell-mini' : ''}`}>
      {/* ---------- Sidebar (desktop) / drawer (mobile) ---------- */}
      <div className={`drawer-overlay ${drawer ? 'show' : ''}`} onClick={() => setDrawer(false)} />
      <aside className={`sidebar ${drawer ? 'open' : ''}`}>
        <div className="sidebar-head">
          {brand}
          <button type="button" className="icon-btn only-mobile" aria-label="Close menu" onClick={() => setDrawer(false)}>
            <Icon name="close" />
          </button>
        </div>

        <p className="sidebar-label">Menu</p>
        <nav className="side-nav">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className="side-link" title={l.label}>
              <Icon name={l.icon} />
              <span>{l.label}</span>
            </NavLink>
          ))}
          {profile && (
            <NavLink to="/notifications" className="side-link" title="Notifications">
              <Icon name="bell" />
              <span>Notifications</span>
              {unread > 0 && <em className="side-count">{unread}</em>}
            </NavLink>
          )}
        </nav>

        {profile ? (
          <div className="sidebar-foot">
            <NavLink to="/profile" className="side-user" title="My profile">
              <span className="avatar">{initials(profile.name)}</span>
              <span className="side-user-text">
                <strong>{profile.name}</strong>
                <small>{ROLE_LABEL[profile.role]}</small>
              </span>
            </NavLink>
            <button type="button" className="side-link side-logout" onClick={handleLogout} title="Log out">
              <Icon name="logout" />
              <span>Log out</span>
            </button>
          </div>
        ) : (
          <div className="sidebar-foot">
            <div className="side-promo">
              <strong>Running a pitch competition?</strong>
              <span>Score fairly, rank automatically and publish results in minutes.</span>
            </div>
          </div>
        )}

        <button type="button" className="collapse-btn" onClick={toggleCollapsed} aria-label="Collapse sidebar">
          <Icon name={collapsed ? 'expand' : 'collapse'} size={16} />
        </button>
      </aside>

      {/* ---------- Main area ---------- */}
      <div className="workspace">
        <header className="topbar">
          <button type="button" className="icon-btn only-mobile" aria-label="Open menu" onClick={() => setDrawer(true)}>
            <Icon name="menu" />
          </button>
          <div className="topbar-mobile-brand only-mobile">{brand}</div>

          <div className="topbar-chips hide-mobile">
            <span className="chip-pill">
              <span className="dot-live" /> {today}
            </span>
            {settings?.orgName && <span className="chip-pill">{settings.orgName}</span>}
          </div>

          <div className="topbar-actions">
            {themeButton}
            {profile ? (
              <>
                <Link to="/notifications" className="icon-btn bell" aria-label="Notifications">
                  <Icon name="bell" />
                  {unread > 0 && <span className="bell-dot">{unread}</span>}
                </Link>
                <Link to="/profile" className="top-user hide-mobile">
                  <span className="avatar">{initials(profile.name)}</span>
                  <span>
                    <strong>{profile.name}</strong>
                    <small>{ROLE_LABEL[profile.role]}</small>
                  </span>
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-light btn-sm hide-mobile">
                  Log in
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm hide-mobile">
                  Sign up
                </Link>
              </>
            )}
          </div>
        </header>

        <main className="main">
          {offline && (
            <div className="alert alert-warning">
              ⚠️ Cannot reach the database. Check your internet connection and the Firebase settings, then refresh the page.
            </div>
          )}
          <Outlet />
        </main>

        <footer className="footer">
          Pitching Evaluator — academic prototype for pitch evaluation in a KASITDA-related programme context. Not an official KASITDA system.{' '}
          <Link to="/privacy">Privacy notice</Link>
        </footer>
      </div>

      {/* ---------- Bottom tab bar (mobile) ---------- */}
      <nav className="bottom-nav">
        {links.slice(0, 4).map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end}>
            <Icon name={l.icon} size={22} />
            <span>{l.label.replace('My ', '')}</span>
          </NavLink>
        ))}
        {profile && (
          <NavLink to="/notifications">
            <span className="bn-icon">
              <Icon name="bell" size={22} />
              {unread > 0 && <span className="bell-dot">{unread}</span>}
            </span>
            <span>Alerts</span>
          </NavLink>
        )}
      </nav>
    </div>
  );
}
