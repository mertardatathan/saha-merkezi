import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, getStoredToken, setStoredToken } from './api';
import AuthPages from './components/AuthPages';
import PitchBookingTab from './components/PitchBookingTab';
import TacticalMatchTab from './components/TacticalMatchTab';
import MercenaryTab from './components/MercenaryTab';
import TournamentsAndPlayersTab from './components/TournamentsAndPlayersTab';
import FriendsTab from './components/FriendsTab';
import ProfileTab from './components/ProfileTab';
import StaffAccountTab from './components/StaffAccountTab';
import AdminPortalTab from './components/AdminPortalTab';
import OwnerDashboardTab from './components/OwnerDashboardTab';
import {
  AlertCircleIcon,
  BuildingIcon,
  CalendarIcon,
  CheckCircleIcon,
  DatabaseIcon,
  LogInIcon,
  LogOutIcon,
  MoonIcon,
  PitchIcon,
  ShieldIcon,
  SunIcon,
  TerminalIcon,
  TrophyIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from './components/Icons';
import { Badge } from './components/ui/Primitives';
import { useI18n } from './i18n/I18nContext';

const PUBLIC_TABS = [
  { id: 'pitches', labelTr: 'Halı Sahalar', labelEn: 'Pitches', icon: CalendarIcon },
  { id: 'matches', labelTr: 'Maç Kadroları', labelEn: 'Match Squads', icon: PitchIcon },
  { id: 'mercenary', labelTr: 'Oyuncu Bul', labelEn: 'Find Player', icon: UserPlusIcon },
  { id: 'tournaments', labelTr: 'Turnuvalar', labelEn: 'Tournaments', icon: TrophyIcon },
  { id: 'friends', labelTr: 'Arkadaşlarım', labelEn: 'Friends', icon: UsersIcon },
];

const OWNER_TABS = [
  { id: 'owner-reservations', labelTr: 'Rezervasyonlar', labelEn: 'Reservations', icon: CalendarIcon },
  { id: 'owner-facility', labelTr: 'Tesis & Sahalar', labelEn: 'Facility & Pitches', icon: BuildingIcon },
  { id: 'owner-tournaments', labelTr: 'Turnuvalar', labelEn: 'Tournaments', icon: TrophyIcon },
];

const ADMIN_TABS = [
  { id: 'admin-overview', labelTr: 'Sistem & Loglar', labelEn: 'System & Logs', icon: TerminalIcon },
  { id: 'admin-manage', labelTr: 'Kullanıcı & Tesisler', labelEn: 'Users & Facilities', icon: DatabaseIcon },
];

const VALID_TABS = [
  'pitches',
  'matches',
  'mercenary',
  'tournaments',
  'friends',
  'profile',
  'staff-account',
  'owner-reservations',
  'owner-facility',
  'owner-tournaments',
  'admin-overview',
  'admin-manage',
];

function getDefaultTabForRole(role) {
  if (role === 'Admin') return 'admin-overview';
  if (role === 'Facility_Owner') return 'owner-reservations';
  return 'pitches';
}

function parseNavigationFromSearch(search) {
  const p = new URLSearchParams(search || '');
  const fid = Number(p.get('facility'));
  const mid = Number(p.get('match'));
  const auth = p.get('auth');
  const rawTab = p.get('tab');
  const matchId = Number.isFinite(mid) && mid > 0 ? mid : null;
  const tabCandidate = rawTab || (matchId ? 'matches' : 'pitches');
  return {
    activeTab: VALID_TABS.includes(tabCandidate) ? tabCandidate : 'pitches',
    authMode: auth === 'login' || auth === 'register' || auth === 'forgot' ? auth : null,
    selectedFacilityId: Number.isFinite(fid) && fid > 0 ? fid : null,
    selectedMatchId: matchId,
    matchScope: p.get('scope') === 'mine' ? 'mine' : 'all',
  };
}

function buildNavigationUrl({ activeTab, authMode, selectedFacilityId, selectedMatchId, matchScope }) {
  const q = new URLSearchParams();
  if (authMode) {
    q.set('auth', authMode);
  } else {
    if (activeTab && activeTab !== 'pitches') {
      q.set('tab', activeTab);
    }
    if (activeTab === 'pitches' && selectedFacilityId) {
      q.set('facility', String(selectedFacilityId));
    }
    if (activeTab === 'matches') {
      if (matchScope === 'mine') q.set('scope', 'mine');
      if (selectedMatchId) q.set('match', String(selectedMatchId));
    }
  }
  const qs = q.toString();
  return qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
}

export default function App() {
  const { lang, isEn, toggleLang, t, translateMessage } = useI18n();
  const params = new URLSearchParams(window.location.search);
  const initialMatchParam = Number(params.get('match'));
  const hasMatchDeepLink = Number.isFinite(initialMatchParam) && initialMatchParam > 0;
  const initialTab = params.get('tab') || (hasMatchDeepLink ? 'matches' : 'pitches');
  const initialAuth = params.get('auth');

  const [activeTab, setActiveTab] = useState(
    VALID_TABS.includes(initialTab) ? initialTab : 'pitches'
  );
  const [deepLinkMatch, setDeepLinkMatch] = useState(() =>
    hasMatchDeepLink
      ? { matchId: initialMatchParam, inviteCode: (params.get('invite') || '').trim(), seq: 1 }
      : { matchId: null, inviteCode: '', seq: 0 }
  );
  const [authMode, setAuthMode] = useState(
    initialAuth === 'login' || initialAuth === 'register' ? initialAuth : null
  );
  const [selectedFacilityId, setSelectedFacilityId] = useState(() => {
    const fid = Number(params.get('facility'));
    return Number.isFinite(fid) && fid > 0 ? fid : null;
  });
  const [selectedMatchId, setSelectedMatchId] = useState(
    hasMatchDeepLink ? initialMatchParam : null
  );
  const [matchScope, setMatchScope] = useState(params.get('scope') === 'mine' ? 'mine' : 'all');
  const [matchResetSeq, setMatchResetSeq] = useState(0);
  const isRestoringHistoryRef = useRef(false);
  const lastPushedUrlRef = useRef(null);
  const [matchesNavOpen, setMatchesNavOpen] = useState(false);
  const [matchesMenuPos, setMatchesMenuPos] = useState({ top: 0, left: 12 });
  const matchesNavRef = useRef(null);
  const matchesMenuRef = useRef(null);

  const [theme, setTheme] = useState(() => {
    const urlTheme = params.get('theme');
    if (urlTheme === 'dark' || urlTheme === 'light') return urlTheme;
    try {
      return localStorage.getItem('sm-theme-pref') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [currentUser, setCurrentUser] = useState(null);
  const [players, setPlayers] = useState([]);
  const [mercenaryDraft, setMercenaryDraft] = useState(null);
  const [toasts, setToasts] = useState([]);
  const toastSeqRef = useRef(0);
  const toastTimersRef = useRef(new Map());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('sm-theme-pref', theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  // Synchronize SPA navigation state with browser Back/Forward buttons
  useEffect(() => {
    const initialState = {
      activeTab,
      authMode,
      selectedFacilityId,
      selectedMatchId,
      matchScope,
    };
    const initialUrl = buildNavigationUrl(initialState);
    window.history.replaceState(initialState, '', initialUrl);
    lastPushedUrlRef.current = initialUrl;

    const handlePopState = (e) => {
      const next = e.state && typeof e.state === 'object'
        ? e.state
        : parseNavigationFromSearch(window.location.search);
      isRestoringHistoryRef.current = true;
      setAuthMode(next.authMode || null);
      setActiveTab(VALID_TABS.includes(next.activeTab) ? next.activeTab : 'pitches');
      setSelectedFacilityId(next.selectedFacilityId || null);
      setSelectedMatchId(next.selectedMatchId || null);
      setMatchScope(next.matchScope === 'mine' ? 'mine' : 'all');
      lastPushedUrlRef.current = `${window.location.pathname}${window.location.search}`;
      setTimeout(() => {
        isRestoringHistoryRef.current = false;
      }, 0);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (lastPushedUrlRef.current === null) return;
    if (isRestoringHistoryRef.current) return;
    const navState = {
      activeTab,
      authMode,
      selectedFacilityId,
      selectedMatchId,
      matchScope,
    };
    const nextUrl = buildNavigationUrl(navState);
    if (nextUrl !== lastPushedUrlRef.current) {
      window.history.pushState(navState, '', nextUrl);
      lastPushedUrlRef.current = nextUrl;
    }
  }, [activeTab, authMode, selectedFacilityId, selectedMatchId, matchScope]);

  const loadPlayers = async () => {
    try {
      const playerList = await api.getPlayers();
      setPlayers(playerList);
    } catch {
      // Non-blocking background player directory fetch
    }
  };

  useEffect(() => {
    loadPlayers();
    if (getStoredToken()) {
      api
        .getMe()
        .then((res) => {
          if (res?.user) {
            setCurrentUser(res.user);
            const r = res.user.role;
            if (r === 'Admin') {
              setActiveTab((prev) =>
                ['admin-overview', 'admin-manage', 'staff-account'].includes(prev)
                  ? prev
                  : 'admin-overview'
              );
            } else if (r === 'Facility_Owner') {
              setActiveTab((prev) =>
                ['owner-reservations', 'owner-facility', 'owner-tournaments', 'staff-account'].includes(prev)
                  ? prev
                  : 'owner-reservations'
              );
            }
          }
        })
        .catch(() => {
          setStoredToken('');
          setCurrentUser(null);
        });
    }
  }, []);

  const toggleMatchesNav = () => {
    if (matchesNavOpen) {
      setMatchesNavOpen(false);
      return;
    }
    const rect = matchesNavRef.current?.getBoundingClientRect();
    if (rect) {
      const menuW = 230;
      const clampedLeft = Math.max(12, Math.min(Math.round(rect.left), window.innerWidth - menuW - 12));
      setMatchesMenuPos({
        top: Math.round(rect.bottom + 6),
        left: clampedLeft,
      });
    }
    setMatchesNavOpen(true);
  };

  useEffect(() => {
    const onDocPointer = (e) => {
      if (matchesNavRef.current?.contains(e.target)) return;
      if (matchesMenuRef.current?.contains(e.target)) return;
      setMatchesNavOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setMatchesNavOpen(false);
    };
    const onViewportChange = (e) => {
      if (matchesMenuRef.current?.contains(e.target)) return;
      setMatchesNavOpen(false);
    };
    document.addEventListener('pointerdown', onDocPointer);
    document.addEventListener('keydown', onKey);
    if (matchesNavOpen) {
      window.addEventListener('resize', onViewportChange);
      window.addEventListener('scroll', onViewportChange, true);
    }
    return () => {
      document.removeEventListener('pointerdown', onDocPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [matchesNavOpen]);

  const dismissToast = (id) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((timer) => clearTimeout(timer));
      toastTimersRef.current.clear();
    };
  }, []);

  const notify = (type, text) => {
    const id = ++toastSeqRef.current;
    const durationMs = type === 'error' ? 5000 : 3600;
    const localizedText = translateMessage(text);
    setToasts((prev) => [...prev.slice(-2), { id, type, text: localizedText, durationMs }]);
    const timer = setTimeout(() => {
      toastTimersRef.current.delete(id);
      setToasts((prev) => prev.filter((tItem) => tItem.id !== id));
    }, durationMs);
    toastTimersRef.current.set(id, timer);
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleLogout = () => {
    setStoredToken('');
    setCurrentUser(null);
    setActiveTab('pitches');
    notify('success', 'Oturumunuz kapatıldı.');
  };

  const openAuth = (mode) => {
    setAuthMode(mode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthSuccess = (user, isNewRegistration = false) => {
    setCurrentUser(user);
    setAuthMode(null);
    if (user?.role === 'Admin') {
      setActiveTab('admin-overview');
    } else if (user?.role === 'Facility_Owner') {
      setActiveTab('owner-reservations');
    } else if (deepLinkMatch?.matchId) {
      setActiveTab('matches');
    } else if (isNewRegistration) {
      setActiveTab('profile');
    } else {
      setActiveTab('pitches');
    }
    loadPlayers();
  };

  const handleOpenMatchLink = (matchId, inviteCode = '') => {
    if (!matchId) return;
    const numId = Number(matchId);
    setAuthMode(null);
    setMatchScope('all');
    setSelectedMatchId(numId);
    setDeepLinkMatch((prev) => ({
      matchId: numId,
      inviteCode: inviteCode || prev?.inviteCode || '',
      seq: (prev?.seq || 0) + 1,
    }));
    setActiveTab('matches');
  };

  const handleProfileSaved = (updatedProfile) => {
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            fullName: updatedProfile.fullName,
            username: updatedProfile.username ?? prev.username,
            phoneNumber: updatedProfile.phoneNumber,
            preferredPosition: updatedProfile.preferredPosition,
            preferredFoot: updatedProfile.preferredFoot,
            district: updatedProfile.district,
            overallRating: updatedProfile.overallRating,
            selfBaseOvr: updatedProfile.selfBaseOvr ?? prev.selfBaseOvr,
            ovrDelta: updatedProfile.ovrDelta ?? prev.ovrDelta,
            reliabilityScore: updatedProfile.reliabilityScore,
            avatarUrl: updatedProfile.avatarUrl,
            cardPosition: updatedProfile.cardPosition,
          }
        : prev
    );
    loadPlayers();
  };

  const visibleTabs =
    currentUser?.role === 'Admin'
      ? ADMIN_TABS
      : currentUser?.role === 'Facility_Owner'
      ? OWNER_TABS
      : PUBLIC_TABS;

  const userInitials = currentUser?.fullName
    ? currentUser.fullName
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : '';

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <button
            type="button"
            className="brand-wrap brand-btn-reset"
            onClick={() => {
              setAuthMode(null);
              setActiveTab(getDefaultTabForRole(currentUser?.role));
              setSelectedFacilityId(null);
            }}
          >
            <span className="brand-mark" aria-hidden="true">
              <PitchIcon size={20} />
            </span>
            <div className="brand-text-group">
              <h1 className="brand-title">Saha Merkezi</h1>
            </div>
          </button>

          <nav className="nav-tabs" role="tablist" aria-label={t('Ana menü', 'Main menu')}>
            {visibleTabs.map((tabItem) => {
              const Icon = tabItem.icon;
              const tabLabel = isEn ? tabItem.labelEn : tabItem.labelTr;
              const isSelected = !authMode && activeTab === tabItem.id;

              if (tabItem.id === 'matches') {
                return (
                  <div key={tabItem.id} className="nav-dd-wrap" ref={matchesNavRef}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      aria-expanded={matchesNavOpen}
                      className={`tab-btn ${isSelected ? 'active' : ''}`}
                      onClick={toggleMatchesNav}
                    >
                      <Icon size={16} />
                      <span>{tabLabel}</span>
                      <span className="nav-dd-caret" aria-hidden="true">▾</span>
                    </button>

                    {matchesNavOpen &&
                      createPortal(
                        <div
                          ref={matchesMenuRef}
                          className="nav-dd-menu nav-dd-menu--portal"
                          role="menu"
                          aria-label={t('Maç Kadroları seçenekleri', 'Match Squads options')}
                          style={{ top: `${matchesMenuPos.top}px`, left: `${matchesMenuPos.left}px` }}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            className={`nav-dd-item ${
                              isSelected && matchScope === 'all' ? 'active' : ''
                            }`}
                            onClick={() => {
                              setAuthMode(null);
                              setActiveTab('matches');
                              setMatchScope('all');
                              setSelectedMatchId(null);
                              setMatchResetSeq((s) => s + 1);
                              setMatchesNavOpen(false);
                            }}
                          >
                            <span>{t('Tüm Maçlar', 'All Matches')}</span>
                            <span className="nav-dd-sub">
                              {t('Platformdaki tüm maçlar', 'All matches on the platform')}
                            </span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className={`nav-dd-item ${
                              isSelected && matchScope === 'mine' ? 'active' : ''
                            }`}
                            onClick={() => {
                              setAuthMode(null);
                              setActiveTab('matches');
                              setMatchScope('mine');
                              setSelectedMatchId(null);
                              setMatchResetSeq((s) => s + 1);
                              setMatchesNavOpen(false);
                            }}
                          >
                            <span>{t('Maçlarım', 'My Matches')}</span>
                            <span className="nav-dd-sub">
                              {t('Aktif & geçmiş maçlarım', 'Active & past matches')}
                            </span>
                          </button>
                        </div>,
                        document.body
                      )}
                  </div>
                );
              }

              return (
                <button
                  key={tabItem.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`tab-btn ${isSelected ? 'active' : ''}`}
                  onClick={() => {
                    setAuthMode(null);
                    setActiveTab(tabItem.id);
                    setMatchesNavOpen(false);
                    if (tabItem.id === 'pitches') {
                      setSelectedFacilityId(null);
                    }
                  }}
                >
                  <Icon size={16} />
                  <span>{tabLabel}</span>
                </button>
              );
            })}
          </nav>

          <div className="header-controls">
            {currentUser ? (
              <div className="user-session-bar">
                <button
                  type="button"
                  className={`user-session-profile-btn ${
                    !authMode && (activeTab === 'profile' || activeTab === 'staff-account')
                      ? 'active'
                      : ''
                  }`}
                  onClick={() => {
                    setAuthMode(null);
                    setActiveTab(
                      currentUser.role === 'Admin' || currentUser.role === 'Facility_Owner'
                        ? 'staff-account'
                        : 'profile'
                    );
                  }}
                  title={
                    currentUser.role === 'Admin' || currentUser.role === 'Facility_Owner'
                      ? t('Hesap Ayarları', 'Account Settings')
                      : t('Profilim ve Oyuncu Kartı', 'My Profile & Player Card')
                  }
                >
                  <div className="user-avatar-chip" aria-hidden="true">
                    {currentUser.avatarUrl ? (
                      <img src={currentUser.avatarUrl} alt="" />
                    ) : (
                      userInitials
                    )}
                  </div>
                  <div className="user-session-meta">
                    <span className="user-session-name">{currentUser.fullName}</span>
                    {currentUser.role === 'Admin' ? (
                      <Badge variant="warning" icon={<ShieldIcon size={11} />}>
                        Admin
                      </Badge>
                    ) : currentUser.role === 'Facility_Owner' ? (
                      <Badge variant="brand" icon={<BuildingIcon size={11} />}>
                        {t('Tesis Sahibi', 'Facility Owner')}
                      </Badge>
                    ) : (
                      <span className="actor-meta-chip tabular-nums">
                        {currentUser.cardPosition || currentUser.preferredPosition}
                      </span>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  className="header-ghost-btn"
                  onClick={handleLogout}
                  title={t('Çıkış Yap', 'Sign Out')}
                  aria-label={t('Çıkış Yap', 'Sign Out')}
                >
                  <LogOutIcon size={16} />
                  <span className="hide-sm">{t('Çıkış', 'Sign Out')}</span>
                </button>
              </div>
            ) : (
              <div className="auth-header-actions">
                <button
                  type="button"
                  className={`header-ghost-btn ${authMode === 'login' ? 'active' : ''}`}
                  onClick={() => openAuth('login')}
                >
                  <LogInIcon size={15} />
                  <span>{t('Giriş Yap', 'Sign In')}</span>
                </button>
                <button
                  type="button"
                  className={`btn btn-primary btn-sm ${authMode === 'register' ? 'is-selected' : ''}`}
                  onClick={() => openAuth('register')}
                >
                  <UserPlusIcon size={15} />
                  <span>{t('Kayıt Ol', 'Sign Up')}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              className="lang-toggle-btn"
              onClick={toggleLang}
              aria-label={isEn ? 'Türkçeye geç' : 'Switch to English'}
              title={isEn ? 'Türkçeye geç (TR)' : 'Switch to English (EN)'}
            >
              <span className={`lang-toggle-code ${lang === 'tr' ? 'active' : ''}`}>TR</span>
              <span className="lang-toggle-sep" aria-hidden="true">/</span>
              <span className={`lang-toggle-code ${lang === 'en' ? 'active' : ''}`}>EN</span>
            </button>

            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark'
                  ? t('Açık temaya geç', 'Switch to light theme')
                  : t('Koyu temaya geç', 'Switch to dark theme')
              }
              title={
                theme === 'dark'
                  ? t('Açık temaya geç', 'Switch to light theme')
                  : t('Koyu temaya geç', 'Switch to dark theme')
              }
            >
              {theme === 'dark' ? <SunIcon size={18} /> : <MoonIcon size={18} />}
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        <div
          key={authMode ? `auth-${authMode}` : activeTab}
          className="view-transition-stage"
        >
          {authMode ? (
            <AuthPages
              mode={authMode}
              onModeChange={setAuthMode}
              onAuthSuccess={handleAuthSuccess}
              onBack={() => setAuthMode(null)}
              notify={notify}
            />
          ) : currentUser?.role === 'Admin' ? (
            <>
              {activeTab === 'staff-account' ? (
                <StaffAccountTab
                  currentUser={currentUser}
                  onUserUpdated={(u) => setCurrentUser((prev) => ({ ...(prev || {}), ...u }))}
                  notify={notify}
                />
              ) : (
                <AdminPortalTab
                  view={activeTab === 'admin-manage' ? 'admin-manage' : 'admin-overview'}
                  currentUser={currentUser}
                  notify={notify}
                />
              )}
            </>
          ) : currentUser?.role === 'Facility_Owner' ? (
            <>
              {activeTab === 'staff-account' ? (
                <StaffAccountTab
                  currentUser={currentUser}
                  onUserUpdated={(u) => setCurrentUser((prev) => ({ ...(prev || {}), ...u }))}
                  notify={notify}
                />
              ) : (
                <OwnerDashboardTab
                  activeSection={
                    ['owner-facility', 'owner-tournaments'].includes(activeTab)
                      ? activeTab
                      : 'owner-reservations'
                  }
                  currentUser={currentUser}
                  notify={notify}
                  onDataChanged={loadPlayers}
                />
              )}
            </>
          ) : (
            <>
              {activeTab === 'pitches' && (
                <PitchBookingTab
                  currentUser={currentUser}
                  selectedFacilityId={selectedFacilityId}
                  onSelectFacility={setSelectedFacilityId}
                  onRequireAuth={() => openAuth('login')}
                  onOpenMatch={handleOpenMatchLink}
                  notify={notify}
                  onDataChanged={loadPlayers}
                />
              )}
              {activeTab === 'matches' && (
                <TacticalMatchTab
                  players={players}
                  currentUser={currentUser}
                  matchScope={matchScope}
                  onScopeChange={setMatchScope}
                  selectedMatchId={selectedMatchId}
                  onSelectMatchId={setSelectedMatchId}
                  resetSeq={matchResetSeq}
                  deepLinkMatch={deepLinkMatch}
                  onOpenAuth={openAuth}
                  onGoFriends={() => setActiveTab('friends')}
                  onOpenMercenaryForSlot={(draft) => {
                    setMercenaryDraft(draft);
                    setActiveTab('mercenary');
                  }}
                  notify={notify}
                  onDataChanged={loadPlayers}
                />
              )}
              {activeTab === 'mercenary' && (
                <MercenaryTab
                  currentUser={currentUser}
                  initialDraft={mercenaryDraft}
                  onClearDraft={() => setMercenaryDraft(null)}
                  onRequireAuth={() => openAuth('login')}
                  notify={notify}
                  onDataChanged={loadPlayers}
                />
              )}
              {activeTab === 'tournaments' && (
                <TournamentsAndPlayersTab
                  players={players}
                  currentUser={currentUser}
                  onOpenAuth={openAuth}
                  notify={notify}
                  onDataChanged={loadPlayers}
                />
              )}
              {activeTab === 'friends' && (
                <FriendsTab
                  currentUser={currentUser}
                  onOpenAuth={openAuth}
                  onGoProfile={() => setActiveTab('profile')}
                  notify={notify}
                />
              )}
              {activeTab === 'profile' && (
                <ProfileTab
                  currentUser={currentUser}
                  onOpenAuth={openAuth}
                  onProfileSaved={handleProfileSaved}
                  notify={notify}
                />
              )}
            </>
          )}
        </div>
      </main>

      <footer className="site-footer" role="contentinfo">
        <div className="site-footer-inner">
          <div className="site-footer-brand">
            <div className="site-footer-logo">
              <span className="brand-mark" aria-hidden="true">
                <PitchIcon size={18} />
              </span>
              <strong>Saha Merkezi</strong>
            </div>
            <p className="site-footer-desc">
              {t(
                "İzmir'de halı saha rezervasyonu, kadro kurma, oyuncu kartı ve turnuva yönetimi için modern dijital futbol platformu.",
                'Modern digital football platform for turf pitch booking, tactical squad building, player cards, and tournament management in Izmir.'
              )}
            </p>
          </div>

          <div className="site-footer-col">
            <h4 className="site-footer-heading">{t('Hızlı Menü', 'Quick Links')}</h4>
            <ul className="site-footer-links">
              {visibleTabs.map((tabItem) => (
                <li key={`ft-${tabItem.id}`}>
                  <button
                    type="button"
                    className="site-footer-link"
                    onClick={() => {
                      setAuthMode(null);
                      setActiveTab(tabItem.id);
                      if (tabItem.id === 'pitches') setSelectedFacilityId(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    {isEn ? tabItem.labelEn : tabItem.labelTr}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="site-footer-col">
            <h4 className="site-footer-heading">{t('İletişim & Konum', 'Contact & Location')}</h4>
            <ul className="site-footer-links site-footer-meta">
              <li>{t('Buca, İzmir / Türkiye', 'Buca, Izmir / Turkey')}</li>
              <li>sahamerkezi.destek@gmail.com</li>
              <li>{t('7/24 Online Rezervasyon', '24/7 Online Booking')}</li>
            </ul>
          </div>
        </div>

        <div className="site-footer-bottom">
          <span>
            © {new Date().getFullYear()} Saha Merkezi. {t('Tüm hakları saklıdır.', 'All rights reserved.')}
          </span>
          <span>sahamerkezi.doasp.net</span>
        </div>
      </footer>

      {toasts.length > 0 && (
        <div className="toast-viewport" aria-live="polite" aria-label={t('Bildirimler', 'Notifications')}>
          {toasts.map((toastItem) => (
            <div
              key={toastItem.id}
              role="status"
              className={`toast-popup ${
                toastItem.type === 'error' ? 'toast-popup--error' : 'toast-popup--success'
              }`}
            >
              <div className="toast-body">
                <span className="toast-icon" aria-hidden="true">
                  {toastItem.type === 'error' ? (
                    <AlertCircleIcon size={18} />
                  ) : (
                    <CheckCircleIcon size={18} />
                  )}
                </span>
                <span className="toast-text">{toastItem.text}</span>
                <button
                  type="button"
                  className="banner-close"
                  onClick={() => dismissToast(toastItem.id)}
                  aria-label={t('Bildirimi kapat', 'Dismiss notification')}
                >
                  <XIcon size={15} />
                </button>
              </div>
              <div
                className="toast-progress"
                style={{ animationDuration: `${toastItem.durationMs}ms` }}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
