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

const ROLE_LABELS = {
  Admin: 'Sistem Yöneticisi',
  Facility_Owner: 'Tesis Sahibi',
  Player: 'Oyuncu',
};

const ROLE_BADGE_TONE = {
  Admin: 'purple',
  Facility_Owner: 'warning',
  Player: 'neutral',
};

export default function AdminPortalTab({ view = 'admin-overview', currentUser, notify }) {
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
            label="Toplam Kullanıcı"
            value={kpis.totalUsers}
            meta={`${kpis.activePlayers} aktif oyuncu`}
            icon={<UsersIcon size={20} />}
            tone="brand"
          />
          <KpiCard
            label="Tesis Sahibi"
            value={kpis.ownerCount}
            meta="Yetkili işletme hesapları"
            icon={<ShieldIcon size={20} />}
            tone="warning"
          />
          <KpiCard
            label="Doğrulanmış Tesis"
            value={`${kpis.verifiedFacilities} / ${kpis.totalFacilities}`}
            meta="Yayında olan halı sahalar"
            icon={<BuildingIcon size={20} />}
            tone="info"
          />
          <KpiCard
            label="Aktif Turnuva"
            value={kpis.ongoingTournaments}
            meta={`${kpis.totalTournaments} toplam turnuva`}
            icon={<TrophyIcon size={20} />}
            tone="purple"
          />
        </div>

        {/* Facility Governance */}
        <SectionCard
          title="Tesis Sahipliği & Onay Yönetimi"
          subtitle="Platformdaki halı sahaların sahip atamalarını ve vitrin yayın onaylarını yönetin."
          icon={<BuildingIcon size={18} />}
          actions={
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={loadOverview}
              disabled={loading}
            >
              <RefreshIcon size={14} />
              <span>Yenile</span>
            </button>
          }
        >
          {facilities.length === 0 ? (
            <EmptyState
              icon={<BuildingIcon size={22} />}
              title="Kayıtlı tesis bulunamadı"
              description="Sistemde yönetilecek halı saha tesisi görünmüyor."
            />
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tesis</th>
                    <th>Konum</th>
                    <th className="text-right">Aktif Saha</th>
                    <th className="text-right">Turnuva</th>
                    <th>Yetkili Sahip</th>
                    <th>Yayın Durumu</th>
                    <th className="text-right">İşlem</th>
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
                            aria-label={`${fac.facilityName} sahibi`}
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
                            <span>{draft.isVerified ? 'Onaylı (Yayında)' : 'Taslak / Gizli'}</span>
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
                              {busyKey === `fac-${fac.facilityId}` ? 'Kaydediliyor...' : 'Kaydet'}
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
          title="Kullanıcı & Hesap Yönetimi"
          subtitle="Tüm hesapları rolüne göre filtreleyin, aktiflik durumunu yönetin."
          icon={<UsersIcon size={18} />}
        >
          <div className="filter-bar" style={{ marginBottom: '14px' }}>
            <div className="filter-field filter-grow">
              <label htmlFor="admin-user-search" className="field-label">
                Kullanıcı Ara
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
                  placeholder="Ad, @kullanıcı veya e-posta..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="filter-field">
              <label htmlFor="admin-role-filter" className="field-label">
                Rol Filtresi
              </label>
              <select
                id="admin-role-filter"
                className="select"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="ALL">Tüm Roller ({users.length})</option>
                <option value="Player">Oyuncu</option>
                <option value="Facility_Owner">Tesis Sahibi</option>
                <option value="Admin">Yönetici</option>
              </select>
            </div>
          </div>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ad Soyad / Kullanıcı Adı</th>
                  <th>E-Posta & Telefon</th>
                  <th>Rol</th>
                  <th>Kayıt Tarihi</th>
                  <th>Durum</th>
                  <th className="text-right">İşlem</th>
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
                          {u.isActive ? 'Aktif' : 'Askıda'}
                        </Badge>
                      </td>
                      <td className="text-right">
                        {isSelf ? (
                          <span className="section-subtitle">Aktif Oturum</span>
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
                              ? 'İşleniyor...'
                              : u.isActive
                              ? 'Askıya Al'
                              : 'Aktifleştir'}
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
          label="Toplam Kullanıcı"
          value={kpis.totalUsers}
          meta={`${kpis.activePlayers} aktif oyuncu`}
          icon={<UsersIcon size={20} />}
          tone="brand"
        />
        <KpiCard
          label="Aktif Rezervasyon"
          value={kpis.activeReservations}
          meta="Onaylı & bekleyen maçlar"
          icon={<CalendarIcon size={20} />}
          tone="info"
        />
        <KpiCard
          label="Doğrulanmış Tesis"
          value={`${kpis.verifiedFacilities} / ${kpis.totalFacilities}`}
          meta={`${kpis.ownerCount} tesis yöneticisi`}
          icon={<DatabaseIcon size={20} />}
          tone="warning"
        />
        <KpiCard
          label="Aktif Turnuva"
          value={kpis.ongoingTournaments}
          meta={`${kpis.totalTournaments} toplam organizasyon`}
          icon={<TerminalIcon size={20} />}
          tone="purple"
        />
      </div>

      <QueryLogsTab notify={notify} />
    </div>
  );
}
