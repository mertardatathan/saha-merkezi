import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import FutPlayerCard from './FutPlayerCard';
import {
  CheckCircleIcon,
  ClockIcon,
  MapPinIcon,
  ShieldIcon,
  SparklesIcon,
  TrashIcon,
  UserIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from './Icons';
import { Badge, EmptyState, KpiCard, OvrFormDelta, SectionCard } from './ui/Primitives';

const POSITION_OPTIONS = [
  { value: 'GK', label: 'Kaleci (GK)' },
  { value: 'DEF', label: 'Defans (DEF)' },
  { value: 'MID', label: 'Orta Saha (MID)' },
  { value: 'FWD', label: 'Forvet (FWD)' },
];

const POSITION_FILTERS = [
  { value: '', label: 'Tümü' },
  { value: 'GK', label: 'GK' },
  { value: 'DEF', label: 'DEF' },
  { value: 'MID', label: 'MID' },
  { value: 'FWD', label: 'FWD' },
];

function normalizePositionRole(badgeOrPos) {
  const upper = String(badgeOrPos || 'MID').trim().toUpperCase();
  if (upper === 'GK') return 'GK';
  if (['DEF', 'CB', 'LCB', 'RCB', 'LB', 'RB', 'LWB', 'RWB'].includes(upper)) return 'DEF';
  if (['FWD', 'ST', 'CF', 'LW', 'RW'].includes(upper)) return 'FWD';
  return 'MID';
}

function getStatusVariant(status) {
  if (status === 'Open' || status === 'Accepted') return 'brand';
  if (status === 'Filled' || status === 'Pending') return 'warning';
  return 'neutral';
}

function getStatusLabel(status) {
  if (status === 'Open') return 'Açık';
  if (status === 'Filled') return 'Doldu';
  if (status === 'Cancelled') return 'İptal';
  if (status === 'Pending') return 'Beklemede';
  if (status === 'Accepted') return 'Kabul Edildi';
  if (status === 'Rejected') return 'Reddedildi';
  return status;
}

function toTrUpper(value) {
  return String(value ?? '').toLocaleUpperCase('tr-TR');
}

export default function MercenaryTab({
  currentUser,
  initialDraft,
  onClearDraft,
  onRequireAuth,
  notify,
  onDataChanged,
}) {
  const [data, setData] = useState({ listings: [], applications: [] });
  const [matches, setMatches] = useState([]);
  const [includeAll, setIncludeAll] = useState(true);
  const [positionFilter, setPositionFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [matchId, setMatchId] = useState('');
  const [neededPosition, setNeededPosition] = useState('GK');
  const [targetTeamSide, setTargetTeamSide] = useState('A');
  const [targetSlotKey, setTargetSlotKey] = useState('');
  const [minRating, setMinRating] = useState(70);
  const [minReliability, setMinReliability] = useState(80);
  const [quotaNeeded, setQuotaNeeded] = useState(1);
  const [isFree, setIsFree] = useState(true);
  const [note, setNote] = useState('Maçımıza uygun mevki için güvenilir oyuncu arıyoruz.');
  const [publishing, setPublishing] = useState(false);

  const [applyNotes, setApplyNotes] = useState({});
  const [busyActionId, setBusyActionId] = useState(null);
  const [previewApplicant, setPreviewApplicant] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [mercData, matchList] = await Promise.all([
        api.getMercenaryListings(includeAll),
        api.getMatches(),
      ]);
      setData(mercData || { listings: [], applications: [] });
      setMatches(Array.isArray(matchList) ? matchList : []);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [includeAll]);

  useEffect(() => {
    if (!previewApplicant) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setPreviewApplicant(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [previewApplicant]);

  const myActiveMatches = useMemo(() => {
    if (!currentUser) return [];
    const now = new Date();
    return matches.filter((m) => {
      if (m.organizerId !== currentUser.userId) return false;
      if (m.isPast || m.matchStatus === 'Completed' || m.matchStatus === 'Cancelled') return false;
      if (m.reservationDate && m.startTime) {
        const dt = new Date(`${m.reservationDate}T${m.startTime}:00`);
        if (!Number.isNaN(dt.getTime()) && dt <= now) return false;
      }
      return true;
    });
  }, [matches, currentUser]);

  // Pre-fill form when coming from TacticalMatchTab slot picker or pick first owned match
  useEffect(() => {
    if (initialDraft?.matchId) {
      const stillValid = myActiveMatches.some(
        (m) => String(m.matchId) === String(initialDraft.matchId)
      );
      if (stillValid) {
        setMatchId(String(initialDraft.matchId));
        setTargetTeamSide(initialDraft.teamSide === 'B' ? 'B' : 'A');
        setNeededPosition(normalizePositionRole(initialDraft.badge));
        setTargetSlotKey(initialDraft.targetSlotKey || '');
        setNote(
          `${initialDraft.badge || ''} pozisyonu için güvenilir oyuncu arıyoruz.`.trim()
        );
        return;
      }
      if (onClearDraft) onClearDraft();
    }

    if (
      myActiveMatches.length > 0 &&
      (!matchId || !myActiveMatches.some((m) => String(m.matchId) === String(matchId)))
    ) {
      setMatchId(String(myActiveMatches[0].matchId));
    } else if (myActiveMatches.length === 0) {
      setMatchId('');
    }
  }, [initialDraft, myActiveMatches]);

  const selectedMatch = useMemo(
    () => myActiveMatches.find((m) => String(m.matchId) === String(matchId)) || null,
    [myActiveMatches, matchId]
  );

  const filteredListings = useMemo(() => {
    const list = data.listings || [];
    if (!positionFilter) return list;
    return list.filter((l) => l.neededPosition === positionFilter);
  }, [data.listings, positionFilter]);

  const openCount = (data.listings || []).filter((l) => l.listingStatus === 'Open').length;
  const pendingAppCount = (data.applications || []).filter((a) => a.status === 'Pending').length;
  const freeCount = (data.listings || []).filter(
    (l) => l.listingStatus === 'Open' && l.isFreeForMercenary
  ).length;
  const myListingsCount = currentUser
    ? (data.listings || []).filter((l) => l.captainId === currentUser.userId).length
    : 0;

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!currentUser) {
      notify('error', 'Oyuncu ilanı yayınlamak için giriş yapmalısınız.');
      onRequireAuth();
      return;
    }
    if (!matchId) {
      notify('error', 'İlan açmak için organizatörü olduğunuz aktif bir maç seçmelisiniz.');
      return;
    }

    setPublishing(true);
    try {
      await api.createMercenaryListing({
        matchId: Number(matchId),
        captainId: currentUser.userId,
        neededPosition,
        targetTeamSide,
        targetSlotKey: targetSlotKey || null,
        minRatingRequired: Number(minRating),
        minReliabilityRequired: Number(minReliability),
        quotaNeeded: Number(quotaNeeded),
        isFreeForMercenary: isFree,
        descriptionNote: note,
      });
      notify('success', 'Eksik oyuncu ilanınız yayınlandı.');
      if (targetSlotKey) setTargetSlotKey('');
      if (onClearDraft) onClearDraft();
      await loadData();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setPublishing(false);
    }
  };

  const handleApply = async (listingId) => {
    if (!currentUser) {
      notify('error', 'İlanlara başvurmak için giriş yapmalısınız.');
      onRequireAuth();
      return;
    }
    setBusyActionId(`apply-${listingId}`);
    try {
      await api.applyMercenary({
        listingId,
        applicantId: currentUser.userId,
        applicationNote:
          applyNotes[listingId] ||
          `${currentUser.preferredPosition || 'MID'} mevkisinde hazırım, maça katılabilirim.`,
      });
      notify('success', 'Başvurunuz kaptana iletildi.');
      await loadData();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleApprove = async (applicationId, listing) => {
    if (!currentUser) return;
    setBusyActionId(`approve-${applicationId}`);
    try {
      await api.approveMercenary({
        applicationId,
        captainId: currentUser.userId,
        tacticalPosition:
          listing.targetSlotKey || `${listing.targetTeamSide}_${listing.neededPosition}`,
      });
      notify('success', 'Başvuru onaylandı; oyuncu kadroya eklendi ve ücretler güncellendi.');
      setPreviewApplicant(null);
      await loadData();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleReject = async (applicationId) => {
    if (!currentUser) return;
    setBusyActionId(`reject-${applicationId}`);
    try {
      await api.rejectMercenaryApplication(applicationId);
      notify('success', 'Başvuru reddedildi.');
      setPreviewApplicant(null);
      await loadData();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCancelListing = async (listingId) => {
    if (!currentUser) return;
    setBusyActionId(`cancel-${listingId}`);
    try {
      await api.cancelMercenaryListing(listingId);
      notify('success', 'İlan kapatıldı.');
      await loadData();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyActionId(null);
    }
  };

  return (
    <div>
      <div className="kpi-grid">
        <KpiCard
          label="Açık İlan"
          value={openCount}
          hint="Aktif oyuncu arayan maç"
          icon={<UserPlusIcon size={16} />}
        />
        <KpiCard
          label="Bekleyen Başvuru"
          value={pendingAppCount}
          hint="Kaptan onayı bekliyor"
          icon={<UsersIcon size={16} />}
        />
        <KpiCard
          label="Ücretsiz Davet"
          value={freeCount}
          hint="Saha payı muaf ilan"
          icon={<SparklesIcon size={16} />}
        />
        <KpiCard
          label="Benim İlanlarım"
          value={myListingsCount}
          hint={currentUser ? currentUser.fullName : 'Giriş gereklidir'}
          icon={<ShieldIcon size={16} />}
        />
      </div>

      <div className="mercenary-layout">
        <SectionCard
          title="Eksik Oyuncu İlanı Yayınla"
          subtitle="Rezerve ettiğiniz aktif maçlarda boş kalan taktik slotlar için oyuncu arayın."
          icon={<UserPlusIcon size={18} />}
        >
          {!currentUser ? (
            <EmptyState
              icon={<ShieldIcon size={22} />}
              title="İlan açmak için giriş yapın"
              description="Yalnızca maçı rezerve eden organizatör kendi maçı için dışarıdan oyuncu ilanı açabilir."
              actionLabel="Giriş Yap"
              onAction={onRequireAuth}
            />
          ) : myActiveMatches.length === 0 ? (
            <EmptyState
              icon={<UsersIcon size={22} />}
              title="Aktif organizatör maçınız bulunmuyor"
              description="Önce Halı Sahalar sekmesinden rezervasyon yaparak bir maç oluşturun; ardından eksik mevkiler için buradan ilan açabilirsiniz."
            />
          ) : (
            <form onSubmit={handlePublish} className="stack-form">
              {targetSlotKey && (
                <div className="mercenary-draft-pill">
                  <span>
                    Tahtadan Seçilen Slot: <strong>{targetSlotKey}</strong>
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setTargetSlotKey('');
                      if (onClearDraft) onClearDraft();
                    }}
                  >
                    Slot Bağını Kaldır
                  </button>
                </div>
              )}

              <div className="field-group">
                <label htmlFor="merc-match" className="field-label">
                  Organizatörü Olduğunuz Maç
                </label>
                <select
                  id="merc-match"
                  className="select"
                  value={matchId}
                  onChange={(e) => {
                    setMatchId(e.target.value);
                    setTargetSlotKey('');
                    if (onClearDraft) onClearDraft();
                  }}
                >
                  {myActiveMatches.map((m) => (
                    <option key={m.matchId} value={m.matchId}>
                      {toTrUpper(m.teamAName)} vs {toTrUpper(m.teamBName)} ({m.reservationDate} •{' '}
                      {m.startTime})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="merc-pos" className="field-label">
                    Aranan Mevki
                  </label>
                  <select
                    id="merc-pos"
                    className="select"
                    value={neededPosition}
                    onChange={(e) => setNeededPosition(e.target.value)}
                  >
                    {POSITION_OPTIONS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="merc-side" className="field-label">
                    Takım Tarafı
                  </label>
                  <select
                    id="merc-side"
                    className="select"
                    value={targetTeamSide}
                    onChange={(e) => {
                      setTargetTeamSide(e.target.value);
                      setTargetSlotKey('');
                    }}
                  >
                    <option value="A">
                      {selectedMatch ? `${toTrUpper(selectedMatch.teamAName)} (A)` : 'A TAKIMI'}
                    </option>
                    <option value="B">
                      {selectedMatch ? `${toTrUpper(selectedMatch.teamBName)} (B)` : 'B TAKIMI'}
                    </option>
                  </select>
                </div>
              </div>

              <div className="form-grid-3">
                <div className="field-group">
                  <label htmlFor="merc-ovr" className="field-label">
                    Min. OVR
                  </label>
                  <input
                    id="merc-ovr"
                    type="number"
                    min="40"
                    max="99"
                    className="input"
                    value={minRating}
                    onChange={(e) => setMinRating(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="merc-rel" className="field-label">
                    Min. Güven (%)
                  </label>
                  <input
                    id="merc-rel"
                    type="number"
                    min="60"
                    max="100"
                    className="input"
                    value={minReliability}
                    onChange={(e) => setMinReliability(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="merc-quota" className="field-label">
                    Kontenjan
                  </label>
                  <input
                    id="merc-quota"
                    type="number"
                    min="1"
                    max="10"
                    className="input"
                    value={quotaNeeded}
                    onChange={(e) => setQuotaNeeded(e.target.value)}
                  />
                </div>
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={isFree}
                  onChange={(e) => setIsFree(e.target.checked)}
                />
                <span>Ücretsiz Katılım (Ekstra saha payı ödemez)</span>
              </label>

              <div className="field-group">
                <label htmlFor="merc-note" className="field-label">
                  İlan Açıklaması
                </label>
                <input
                  id="merc-note"
                  type="text"
                  maxLength={220}
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Saat, saha seviyesi veya mevki notu ekleyin..."
                />
              </div>

              <button type="submit" className="btn btn-primary btn-full" disabled={publishing}>
                <UserPlusIcon size={16} />
                <span>{publishing ? 'Yayınlanıyor...' : 'Eksik Oyuncu İlanını Yayınla'}</span>
              </button>
            </form>
          )}
        </SectionCard>

        <SectionCard
          title="Açık Oyuncu İlanları & Başvurular"
          subtitle="Mevkiye göre filtreleyin, başvuruların FIFA oyuncu kartını inceleyip onaylayın."
          icon={<UsersIcon size={18} />}
          actions={
            <div className="mercenary-filter-bar">
              <div className="pos-filter-pills" role="group" aria-label="Mevki filtresi">
                {POSITION_FILTERS.map((f) => (
                  <button
                    key={f.value || 'all'}
                    type="button"
                    className={`btn btn-sm ${
                      positionFilter === f.value ? 'btn-primary' : 'btn-outline'
                    }`}
                    onClick={() => setPositionFilter(f.value)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setIncludeAll((v) => !v)}
              >
                {includeAll ? 'Sadece Açıklar' : 'Tüm İlanları Göster'}
              </button>
            </div>
          }
        >
          {loading ? (
            <div className="skeleton-card" style={{ height: '180px' }} />
          ) : filteredListings.length === 0 ? (
            <EmptyState
              icon={<UserPlusIcon size={22} />}
              title="Filtreye uygun açık ilan yok"
              description="Soldaki formdan yeni bir eksik oyuncu ilanı açabilir veya diğer mevkileri görüntüleyebilirsiniz."
            />
          ) : (
            <div className="listing-cards-stack">
              {filteredListings.map((listing) => {
                const listingApps = (data.applications || []).filter(
                  (a) => a.listingId === listing.listingId
                );
                const isCaptain = Boolean(currentUser && currentUser.userId === listing.captainId);
                const myApp = currentUser
                  ? listingApps.find((a) => a.applicantId === currentUser.userId)
                  : null;
                const sideLabel =
                  listing.targetTeamSide === 'A'
                    ? toTrUpper(listing.teamAName || 'A TAKIMI')
                    : toTrUpper(listing.teamBName || 'B TAKIMI');

                return (
                  <article key={listing.listingId} className="merc-listing-card">
                    <div className="merc-listing-head">
                      <div className="merc-listing-badges">
                        <Badge variant="brand">{listing.neededPosition}</Badge>
                        {listing.targetSlotKey && (
                          <Badge variant="neutral">Slot: {listing.targetSlotKey}</Badge>
                        )}
                        <Badge variant={listing.isFreeForMercenary ? 'brand' : 'warning'}>
                          {listing.isFreeForMercenary ? 'Ücretsiz Davet' : 'Saha Paylı'}
                        </Badge>
                        <Badge variant={getStatusVariant(listing.listingStatus)}>
                          {getStatusLabel(listing.listingStatus)}
                        </Badge>
                      </div>

                      <div className="merc-listing-head-right">
                        <span className="tabular-nums merc-quota-chip">
                          {listing.quotaFilled} / {listing.quotaNeeded} Doldu
                        </span>
                        {isCaptain && listing.listingStatus === 'Open' && (
                          <button
                            type="button"
                            className="btn btn-danger-ghost btn-sm"
                            disabled={busyActionId === `cancel-${listing.listingId}`}
                            onClick={() => handleCancelListing(listing.listingId)}
                          >
                            <TrashIcon size={13} />
                            <span>İlanı Kapat</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="merc-listing-title-row">
                      <strong>
                        {toTrUpper(listing.teamAName)} vs {toTrUpper(listing.teamBName)}
                      </strong>
                      <span className="merc-side-tag">Aranan Takım: {sideLabel}</span>
                    </div>

                    <div className="merc-meta-row tabular-nums">
                      <span>
                        <MapPinIcon size={13} /> {listing.facilityName} • {listing.pitchName}
                      </span>
                      <span>
                        <ClockIcon size={13} /> {listing.reservationDate} • {listing.startTime}
                      </span>
                      <span>
                        <ShieldIcon size={13} /> Kaptan: {listing.captainName}
                      </span>
                    </div>

                    <div className="merc-req-row tabular-nums">
                      <span>Min. OVR: {listing.minRatingRequired}+</span>
                      <span>Min. Güvenilirlik: %{listing.minReliabilityRequired}+</span>
                      <span>Format: {listing.capacityFormat}</span>
                    </div>

                    {listing.descriptionNote && (
                      <p className="merc-note-text">{listing.descriptionNote}</p>
                    )}

                    {/* Apply row for non-captain viewers */}
                    {listing.listingStatus === 'Open' && !listing.isPast && !isCaptain && (
                      <div className="merc-apply-bar">
                        {myApp ? (
                          <div className="merc-my-app-status">
                            <CheckCircleIcon size={15} />
                            <span>
                              Başvuru Durumunuz:{' '}
                              <strong>{getStatusLabel(myApp.status)}</strong>
                            </span>
                          </div>
                        ) : (
                          <>
                            <input
                              type="text"
                              className="input"
                              placeholder="Kaptana kısa başvuru notu (örn. 7 numara orta sahayım)..."
                              value={applyNotes[listing.listingId] || ''}
                              onChange={(e) =>
                                setApplyNotes((prev) => ({
                                  ...prev,
                                  [listing.listingId]: e.target.value,
                                }))
                              }
                            />
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={busyActionId === `apply-${listing.listingId}`}
                              onClick={() => handleApply(listing.listingId)}
                            >
                              {currentUser
                                ? busyActionId === `apply-${listing.listingId}`
                                  ? 'Gönderiliyor...'
                                  : 'İlana Başvur'
                                : 'Giriş Yap & Başvur'}
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    {/* Applications list */}
                    {listingApps.length > 0 && (
                      <div className="merc-apps-section">
                        <div className="merc-apps-heading">
                          Başvuran Oyuncular ({listingApps.length})
                        </div>
                        <div className="merc-apps-list">
                          {listingApps.map((app) => (
                            <div key={app.applicationId} className="merc-app-row">
                              <div className="merc-app-player">
                                <div className="friend-avatar-box">
                                  {app.avatarUrl ? (
                                    <img src={app.avatarUrl} alt={app.applicantName} />
                                  ) : (
                                    <span>{app.overallRating}</span>
                                  )}
                                </div>
                                <div>
                                  <div className="merc-app-name">
                                    <strong>{app.applicantName}</strong>
                                    {app.username && (
                                      <span className="username-handle">@{app.username}</span>
                                    )}
                                    <Badge variant="neutral">
                                      {app.cardPosition || app.preferredPosition}
                                    </Badge>
                                    <span className="tabular-nums merc-ovr-chip ovr-with-delta">
                                      {app.overallRating} OVR
                                      <OvrFormDelta player={app} />
                                    </span>
                                    <span className="tabular-nums merc-rel-chip">
                                      %{app.reliabilityScore} Güven
                                    </span>
                                  </div>
                                  {app.applicationNote && (
                                    <div className="merc-app-note">“{app.applicationNote}”</div>
                                  )}
                                </div>
                              </div>

                              <div className="merc-app-actions">
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  onClick={() =>
                                    setPreviewApplicant({ app, listing, isCaptain })
                                  }
                                >
                                  <UserIcon size={13} />
                                  <span>Kartı Gör</span>
                                </button>

                                {app.status === 'Pending' &&
                                isCaptain &&
                                listing.listingStatus === 'Open' ? (
                                  <>
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      disabled={busyActionId === `approve-${app.applicationId}`}
                                      onClick={() => handleApprove(app.applicationId, listing)}
                                    >
                                      {busyActionId === `approve-${app.applicationId}`
                                        ? '...'
                                        : 'Onayla'}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-danger-ghost btn-sm"
                                      disabled={busyActionId === `reject-${app.applicationId}`}
                                      onClick={() => handleReject(app.applicationId)}
                                    >
                                      Reddet
                                    </button>
                                  </>
                                ) : (
                                  <Badge variant={getStatusVariant(app.status)}>
                                    {getStatusLabel(app.status)}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Applicant FIFA Card Preview Modal */}
      {previewApplicant && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Başvuran Oyuncu Kartı"
          onClick={() => setPreviewApplicant(null)}
        >
          <div
            className="booking-modal fut-preview-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">{previewApplicant.app.applicantName}</h3>
                <span className="section-subtitle">
                  {previewApplicant.app.district} • {previewApplicant.app.preferredFoot} Ayak •{' '}
                  Güvenilirlik %{previewApplicant.app.reliabilityScore}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label="Kapat"
                onClick={() => setPreviewApplicant(null)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <div className="fut-preview-body">
              <FutPlayerCard player={previewApplicant.app} maxWidth={290} />

              <div className="fut-preview-stats tabular-nums">
                <div className="player-mini-stats">
                  <div>
                    <small>MAÇ</small>
                    <strong>{previewApplicant.app.matchesPlayed}</strong>
                  </div>
                  <div>
                    <small>GOL</small>
                    <strong>{previewApplicant.app.totalGoals}</strong>
                  </div>
                  <div>
                    <small>ASİST</small>
                    <strong>{previewApplicant.app.totalAssists}</strong>
                  </div>
                  <div>
                    <small>MVP</small>
                    <strong>{previewApplicant.app.mvpCount}</strong>
                  </div>
                </div>

                {previewApplicant.app.applicationNote && (
                  <div className="merc-preview-note">
                    <strong>Başvuru Notu:</strong> {previewApplicant.app.applicationNote}
                  </div>
                )}

                {previewApplicant.isCaptain &&
                  previewApplicant.app.status === 'Pending' &&
                  previewApplicant.listing.listingStatus === 'Open' && (
                    <div className="fut-preview-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={
                          busyActionId === `approve-${previewApplicant.app.applicationId}`
                        }
                        onClick={() =>
                          handleApprove(
                            previewApplicant.app.applicationId,
                            previewApplicant.listing
                          )
                        }
                      >
                        <CheckCircleIcon size={15} />
                        <span>Kadromuza Onayla</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-ghost"
                        disabled={
                          busyActionId === `reject-${previewApplicant.app.applicationId}`
                        }
                        onClick={() => handleReject(previewApplicant.app.applicationId)}
                      >
                        Reddet
                      </button>
                    </div>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
