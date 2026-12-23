import React, { useEffect, useState } from 'react';
import { api } from '../api';
import QueryLogsTab from './QueryLogsTab';
import {
  BuildingIcon,
  CalendarIcon,
  CheckCircleIcon,
  DatabaseIcon,
  RefreshIcon,
  SearchIcon,
  ShieldIcon,
  TerminalIcon,
  TrophyIcon,
  UsersIcon,
} from './Icons';
import { Badge, EmptyState, KpiCard, SectionCard } from './ui/Primitives';
import { useI18n } from '../i18n/I18nContext';

const ROLE_BADGE_TONE = {
  Admin: 'purple',
  Facility_Owner: 'warning',
  Player: 'neutral',
};

export default function AdminPortalTab({ view = 'admin-overview', currentUser, notify }) {
  const { t } = useI18n();
  const ROLE_LABELS = {
    Admin: t('Sistem Yöneticisi', 'System Admin'),
    Facility_Owner: t('Tesis Sahibi', 'Facility Owner'),
    Player: t('Oyuncu', 'Player'),
  };
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [busyKey, setBusyKey] = useState(null);
  const [facilityDrafts, setFacilityDrafts] = useState({});

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await api.getSystemOverview();
      setOverview(res);
      const nextDrafts = {};
      (res?.facilities || []).forEach((f) => {
        nextDrafts[f.facilityId] = {
          ownerId: f.ownerId,
          isVerified: Boolean(f.isVerified),
        };
      });
      setFacilityDrafts(nextDrafts);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser?.role === 'Admin') {
      loadOverview();
    }
  }, [currentUser?.userId]);

  const handleToggleUserStatus = async (targetUser) => {
    setBusyKey(`usr-${targetUser.userId}`);
    try {
      const nextActive = !targetUser.isActive;
      await api.updateAdminUserStatus(targetUser.userId, nextActive);
      notify(
        'success',
        `${targetUser.fullName} hesabı ${nextActive ? 'aktifleştirildi' : 'askıya alındı'}.`
      );
      await loadOverview();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveFacilityManage = async (facility) => {
    const draft = facilityDrafts[facility.facilityId];
    if (!draft) return;
    setBusyKey(`fac-${facility.facilityId}`);
    try {
      await api.updateAdminFacilityManage(facility.facilityId, {
        ownerId: Number(draft.ownerId),
        isVerified: Boolean(draft.isVerified),
      });
      notify('success', `${facility.facilityName} yönetim ayarları kaydedildi.`);
      await loadOverview();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const kpis = overview?.kpis || {
    totalUsers: 0,
    activePlayers: 0,
    ownerCount: 0,
    totalFacilities: 0,
    verifiedFacilities: 0,
    activeReservations: 0,
    totalTournaments: 0,
    ongoingTournaments: 0,
  };
  const users = overview?.users || [];
  const facilities = overview?.facilities || [];

  const eligibleOwners = users.filter(
    (u) => u.isActive && (u.role === 'Facility_Owner' || u.role === 'Admin')
  );

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.fullName || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
    );
  });

  if (view === 'admin-manage') {
    return (
      <div>
        <div className="kpi-grid">
          <KpiCard
            label={t('Toplam Kullanıcı', 'Total Users')}
            value={kpis.totalUsers}
            meta={t(`${kpis.activePlayers} aktif oyuncu`, `${kpis.activePlayers} active players`)}
            icon={<UsersIcon size={20} />}
            tone="brand"
          />
          <KpiCard
            label={t('Tesis Sahibi', 'Facility Owners')}
            value={kpis.ownerCount}
            meta={t('Yetkili işletme hesapları', 'Authorized venue managers')}
            icon={<ShieldIcon size={20} />}
            tone="warning"
          />
          <KpiCard
            label={t('Doğrulanmış Tesis', 'Verified Facilities')}
            value={`${kpis.verifiedFacilities} / ${kpis.totalFacilities}`}
            meta={t('Yayında olan halı sahalar', 'Published turf venues')}
            icon={<BuildingIcon size={20} />}
            tone="info"
          />
          <KpiCard
            label={t('Aktif Turnuva', 'Active Tournaments')}
            value={kpis.ongoingTournaments}
            meta={t(`${kpis.totalTournaments} toplam turnuva`, `${kpis.totalTournaments} total tournaments`)}
            icon={<TrophyIcon size={20} />}
            tone="purple"
          />
        </div>

        {/* Facility Governance */}
        <SectionCard
          title={t('Tesis Sahipliği & Onay Yönetimi', 'Facility Ownership & Approval')}
          subtitle={t(
            'Platformdaki halı sahaların sahip atamalarını ve vitrin yayın onaylarını yönetin.',
            'Manage facility owner assignments and public listing approvals across the platform.'
          )}
          icon={<BuildingIcon size={18} />}
          actions={
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={loadOverview}
              disabled={loading}
            >
              <RefreshIcon size={14} />
              <span>{t('Yenile', 'Refresh')}</span>
            </button>
          }
        >
          {facilities.length === 0 ? (
            <EmptyState
              icon={<BuildingIcon size={22} />}
              title={t('Kayıtlı tesis bulunamadı', 'No facilities found')}
              description={t(
                'Sistemde yönetilecek halı saha tesisi görünmüyor.',
                'There are currently no registered turf facilities to manage.'
              )}
            />
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t('Tesis', 'Facility')}</th>
                    <th>{t('Konum', 'Location')}</th>
                    <th className="text-right">{t('Aktif Saha', 'Active Pitches')}</th>
                    <th className="text-right">{t('Turnuva', 'Tournaments')}</th>
                    <th>{t('Yetkili Sahip', 'Assigned Owner')}</th>
                    <th>{t('Yayın Durumu', 'Publish Status')}</th>
                    <th className="text-right">{t('İşlem', 'Action')}</th>
                  </tr>
                </thead>
                <tbody>
                  {facilities.map((fac) => {
                    const draft = facilityDrafts[fac.facilityId] || {
                      ownerId: fac.ownerId,
                      isVerified: Boolean(fac.isVerified),
                    };
                    return (
                      <tr key={fac.facilityId}>
                        <td>
                          <strong>{fac.facilityName}</strong>
                          <div className="section-subtitle tabular-nums">{fac.contactPhone}</div>
                        </td>
                        <td>
                          {fac.district}, {fac.city}
                        </td>
                        <td className="text-right tabular-nums">{fac.activePitches}</td>
                        <td className="text-right tabular-nums">{fac.tournamentCount}</td>
                        <td>
                          <select
                            aria-label={`${fac.facilityName} ${t('sahibi', 'owner')}`}
                            className="select select-sm"
                            value={draft.ownerId}
                            onChange={(e) =>
                              setFacilityDrafts((prev) => ({
                                ...prev,
                                [fac.facilityId]: {
                                  ...draft,
                                  ownerId: Number(e.target.value),
                                },
                              }))
                            }
                          >
                            {eligibleOwners.map((o) => (
                              <option key={o.userId} value={o.userId}>
                                {o.fullName} (@{o.username})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <label className="owner-amenity-toggle">
                            <input
                              type="checkbox"
                              checked={Boolean(draft.isVerified)}
                              onChange={(e) =>
                                setFacilityDrafts((prev) => ({
                                  ...prev,
                                  [fac.facilityId]: {
                                    ...draft,
                                    isVerified: e.target.checked,
                                  },
                                }))
                              }
                            />
                            <span>
                              {draft.isVerified
                                ? t('Onaylı (Yayında)', 'Verified (Live)')
                                : t('Taslak / Gizli', 'Draft / Hidden')}
                            </span>
                          </label>
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busyKey === `fac-${fac.facilityId}`}
                            onClick={() => handleSaveFacilityManage(fac)}
                          >
                            <CheckCircleIcon size={13} />
                            <span>
                              {busyKey === `fac-${fac.facilityId}`
                                ? t('Kaydediliyor...', 'Saving...')
                                : t('Kaydet', 'Save')}
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        {/* User Account Management */}
        <SectionCard
          title={t('Kullanıcı & Hesap Yönetimi', 'User & Account Management')}
          subtitle={t(
            'Tüm hesapları rolüne göre filtreleyin, aktiflik durumunu yönetin.',
            'Filter accounts by role and manage active/suspended account status.'
          )}
          icon={<UsersIcon size={18} />}
        >
          <div className="filter-bar" style={{ marginBottom: '14px' }}>
            <div className="filter-field filter-grow">
              <label htmlFor="admin-user-search" className="field-label">
                {t('Kullanıcı Ara', 'Search Users')}
              </label>
              <div style={{ position: 'relative' }}>
                <SearchIcon
                  size={15}
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  id="admin-user-search"
                  type="text"
                  className="input"
                  style={{ paddingLeft: '36px' }}
                  placeholder={t('Ad, @kullanıcı veya e-posta...', 'Name, @username, or email...')}
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="filter-field">
              <label htmlFor="admin-role-filter" className="field-label">
                {t('Rol Filtresi', 'Role Filter')}
              </label>
              <select
                id="admin-role-filter"
                className="select"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="ALL">
                  {t(`Tüm Roller (${users.length})`, `All Roles (${users.length})`)}
                </option>
                <option value="Player">{t('Oyuncu', 'Player')}</option>
                <option value="Facility_Owner">{t('Tesis Sahibi', 'Facility Owner')}</option>
                <option value="Admin">{t('Yönetici', 'Admin')}</option>
              </select>
            </div>
          </div>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('Ad Soyad / Kullanıcı Adı', 'Name / Username')}</th>
                  <th>{t('E-Posta & Telefon', 'Email & Phone')}</th>
                  <th>{t('Rol', 'Role')}</th>
                  <th>{t('Kayıt Tarihi', 'Joined')}</th>
                  <th>{t('Durum', 'Status')}</th>
                  <th className="text-right">{t('İşlem', 'Action')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => {
                  const isSelf = currentUser && currentUser.userId === u.userId;
                  return (
                    <tr key={u.userId}>
                      <td>
                        <strong>{u.fullName}</strong>{' '}
                        <span className="username-handle">@{u.username}</span>
                      </td>
                      <td>
                        <div>{u.email}</div>
                        <div className="section-subtitle tabular-nums">{u.phoneNumber}</div>
                      </td>
                      <td>
                        <Badge variant={ROLE_BADGE_TONE[u.role] || 'neutral'}>
                          {ROLE_LABELS[u.role] || u.role}
                        </Badge>
                      </td>
                      <td className="tabular-nums">{u.createdAt}</td>
                      <td>
                        <Badge variant={u.isActive ? 'brand' : 'danger'}>
                          {u.isActive ? t('Aktif', 'Active') : t('Askıda', 'Suspended')}
                        </Badge>
                      </td>
                      <td className="text-right">
                        {isSelf ? (
                          <span className="section-subtitle">{t('Aktif Oturum', 'Current Session')}</span>
                        ) : (
                          <button
                            type="button"
                            className={`btn btn-sm ${
                              u.isActive ? 'btn-danger-ghost' : 'btn-outline'
                            }`}
                            disabled={busyKey === `usr-${u.userId}`}
                            onClick={() => handleToggleUserStatus(u)}
                          >
                            {busyKey === `usr-${u.userId}`
                              ? t('İşleniyor...', 'Processing...')
                              : u.isActive
                              ? t('Askıya Al', 'Suspend')
                              : t('Aktifleştir', 'Activate')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    );
  }

  // Default view: 'admin-overview' (KPIs + Embedded Database Telemetry & Audit Logs)
  return (
    <div>
      <div className="kpi-grid">
        <KpiCard
          label={t('Toplam Kullanıcı', 'Total Users')}
          value={kpis.totalUsers}
          meta={t(`${kpis.activePlayers} aktif oyuncu`, `${kpis.activePlayers} active players`)}
          icon={<UsersIcon size={20} />}
          tone="brand"
        />
        <KpiCard
          label={t('Aktif Rezervasyon', 'Active Reservations')}
          value={kpis.activeReservations}
          meta={t('Onaylı & bekleyen maçlar', 'Confirmed & pending bookings')}
          icon={<CalendarIcon size={20} />}
          tone="info"
        />
        <KpiCard
          label={t('Doğrulanmış Tesis', 'Verified Facilities')}
          value={`${kpis.verifiedFacilities} / ${kpis.totalFacilities}`}
          meta={t(`${kpis.ownerCount} tesis yöneticisi`, `${kpis.ownerCount} venue managers`)}
          icon={<DatabaseIcon size={20} />}
          tone="warning"
        />
        <KpiCard
          label={t('Aktif Turnuva', 'Active Tournaments')}
          value={kpis.ongoingTournaments}
          meta={t(`${kpis.totalTournaments} toplam organizasyon`, `${kpis.totalTournaments} total tournaments`)}
          icon={<TerminalIcon size={20} />}
          tone="purple"
        />
      </div>

      <QueryLogsTab notify={notify} />
    </div>
  );
}
