import React, { useEffect, useState } from 'react';
import { api } from '../api';
import {
  ArrowLeftIcon,
  BuildingIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CopyIcon,
  ExternalLinkIcon,
  MapPinIcon,
  NavigationIcon,
  PhoneIcon,
  PitchIcon,
  RefreshIcon,
  SearchIcon,
  ShieldIcon,
  StarIcon,
  TrashIcon,
  UsersIcon,
  WifiIcon,
  XIcon,
  ZapIcon,
} from './Icons';
import { Badge, EmptyState, SectionCard, SkeletonGrid } from './ui/Primitives';
import { useI18n } from '../i18n/I18nContext';

function addDaysIso(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function getCurrentMondayIso() {
  const now = new Date();
  const diff = (now.getDay() + 6) % 7;
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff);
  const y = mon.getFullYear();
  const m = String(mon.getMonth() + 1).padStart(2, '0');
  const d = String(mon.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTl(amount) {
  return `${Number(amount || 0).toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })} ₺`;
}

function toTrUpper(value) {
  return String(value ?? '').toLocaleUpperCase('tr-TR');
}

function isSlotInPast(slot) {
  if (!slot) return false;
  if (slot.isPast === true) return true;
  if (!slot.targetDate) return false;
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  if (slot.targetDate < todayIso) return true;
  if (slot.targetDate > todayIso) return false;
  const nowHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return String(slot.startTime || '') <= nowHm;
}

const FACILITY_FALLBACK_IMAGES = {
  1: '/bench-cafe.jpg',
  2: '/sahlanlar-sportland-hali-saha.jpg',
  3: '/cemil-seboy-halisaha.jpg',
  4: '/ortasaha-halisaha.jpg',
  5: '/korupark-halisaha.png',
};

function resolveFacilityImage(fac) {
  if (fac?.imageUrl) return fac.imageUrl;
  if (fac?.facilityId && FACILITY_FALLBACK_IMAGES[fac.facilityId]) {
    return FACILITY_FALLBACK_IMAGES[fac.facilityId];
  }
  const n = (fac?.facilityName || '').toLowerCase();
  if (n.includes('bench')) return '/bench-cafe.jpg';
  if (n.includes('ahlanlar')) return '/sahlanlar-sportland-hali-saha.jpg';
  if (n.includes('cemil') || n.includes('bucaspor')) return '/cemil-seboy-halisaha.jpg';
  if (n.includes('ortasaha')) return '/ortasaha-halisaha.jpg';
  if (n.includes('korupark')) return '/korupark-halisaha.png';
  return '/halisaha-bg.jpg';
}

function getFacilityAmenities(fac, t) {
  return [
    { key: 'hasParking', label: t('Ücretsiz Otopark', 'Free Parking'), active: fac.hasParking },
    { key: 'hasShowers', label: t('Sıcak Duş & Soyunma', 'Hot Showers & Lockers'), active: fac.hasShowers },
    { key: 'hasCafeteria', label: t('Kafeterya & Teras', 'Cafe & Lounge'), active: fac.hasCafeteria },
    { key: 'hasLighting', label: t('LED Projektör', 'LED Floodlights'), active: fac.hasLighting },
    { key: 'hasCameraSystem', label: t('HD Maç Kamerası', 'HD Match Camera'), active: fac.hasCameraSystem },
    { key: 'hasEquipmentRental', label: t('Yelek & Top', 'Bibs & Ball'), active: fac.hasEquipmentRental },
    { key: 'hasShoeRental', label: t('Krampon Kiralama', 'Boot Rental'), active: fac.hasShoeRental },
    { key: 'hasWifi', label: t('Ücretsiz Wi-Fi', 'Free Wi-Fi'), active: fac.hasWifi },
    { key: 'hasTribune', label: t('Seyirci Tribünü', 'Spectator Stands'), active: fac.hasTribune },
  ];
}

function localizeDayName(name, isEn) {
  if (!isEn) return name;
  const map = {
    Pazartesi: 'Monday',
    Salı: 'Tuesday',
    Çarşamba: 'Wednesday',
    Perşembe: 'Thursday',
    Cuma: 'Friday',
    Cumartesi: 'Saturday',
    Pazar: 'Sunday',
    Pzt: 'Mon',
    Sal: 'Tue',
    Çar: 'Wed',
    Per: 'Thu',
    Cum: 'Fri',
    Cmt: 'Sat',
    Paz: 'Sun',
  };
  return map[name] || name;
}

export default function PitchBookingTab({
  currentUser,
  selectedFacilityId,
  onSelectFacility,
  onRequireAuth,
  onOpenMatch,
  notify,
  onDataChanged,
}) {
  const { isEn, t } = useI18n();
  // List state
  const [facilities, setFacilities] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [indoorFilter, setIndoorFilter] = useState('');

  // Detail state
  const [detail, setDetail] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [selectedPitchId, setSelectedPitchId] = useState(null);
  const [weekStart, setWeekStart] = useState(getCurrentMondayIso);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Booking Modal state
  const [bookingSlot, setBookingSlot] = useState(null);
  const [teamAName, setTeamAName] = useState('');
  const [teamBName, setTeamBName] = useState('RAKİP TAKIM');
  const [reservationType, setReservationType] = useState('Single');
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [recentInvite, setRecentInvite] = useState(null);

  // Review form state
  const [reviewRating, setReviewRating] = useState(5);
  const [turfScore, setTurfScore] = useState(5);
  const [lightingScore, setLightingScore] = useState(5);
  const [cleanScore, setCleanScore] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadList = async () => {
    setLoadingList(true);
    try {
      const [facData, resData] = await Promise.all([
        api.getFacilities(),
        api.getReservations().catch(() => []),
      ]);
      setFacilities(facData);
      setReservations(resData);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoadingList(false);
    }
  };

  const loadFacilityView = async (fid, targetWeek) => {
    if (!fid) return;
    setLoadingDetail(true);
    try {
      const [detailData, weekData] = await Promise.all([
        api.getFacilityDetail(fid),
        api.getFacilityWeeklySchedule(fid, targetWeek),
      ]);
      setDetail(detailData);
      setSchedule(weekData);
      if (detailData.pitches.length > 0) {
        setSelectedPitchId((prev) =>
          detailData.pitches.some((p) => p.pitchId === prev)
            ? prev
            : detailData.pitches[0].pitchId
        );
      }
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  useEffect(() => {
    if (selectedFacilityId) {
      loadFacilityView(selectedFacilityId, weekStart);
    } else {
      setDetail(null);
      setSchedule(null);
      setBookingSlot(null);
    }
  }, [selectedFacilityId, weekStart]);

  useEffect(() => {
    if (currentUser?.fullName) {
      setTeamAName(toTrUpper(`${currentUser.fullName.split(' ')[0]} FC`));
    }
  }, [currentUser]);

  const openSlotBookingModal = (slot, dayMeta) => {
    if (isSlotInPast(slot)) {
      notify('error', t('Geçmiş tarih veya saate halı saha rezervasyonu yapılamaz.', 'Cannot book a pitch slot in the past.'));
      return;
    }
    if (!currentUser) {
      notify('error', t('Rezervasyon yapabilmek için önce giriş yapmalısınız.', 'Please sign in to make a reservation.'));
      onRequireAuth();
      return;
    }
    setBookingSlot({ ...slot, dayMeta });
  };

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (!bookingSlot || !currentUser) return;
    setSubmittingBooking(true);
    try {
      const res = await api.createReservation({
        pitchId: bookingSlot.pitchId,
        slotId: bookingSlot.slotId,
        organizerId: currentUser.userId,
        reservationDate: bookingSlot.targetDate,
        reservationType,
        depositPaid: Math.round(Number(bookingSlot.effectiveSlotPrice) * 0.25),
        teamAName: toTrUpper(teamAName.trim() || `${currentUser.fullName.split(' ')[0]} FC`),
        teamBName: toTrUpper(teamBName.trim() || 'RAKİP TAKIM'),
      });
      notify(
        'success',
        t(
          `Rezervasyon #${res.reservationId} onaylandı (${bookingSlot.dayMeta.dayName} ${bookingSlot.startTime}–${bookingSlot.endTime}).`,
          `Reservation #${res.reservationId} confirmed (${localizeDayName(bookingSlot.dayMeta.dayName, true)} ${bookingSlot.startTime}–${bookingSlot.endTime}).`
        )
      );
      if (res.matchId && res.inviteCode) {
        setRecentInvite({
          matchId: res.matchId,
          inviteCode: res.inviteCode,
          facilityName: detail?.facility?.facilityName || bookingSlot.facilityName || '',
          dateLabel: `${bookingSlot.dayMeta.dayName} ${bookingSlot.startTime}–${bookingSlot.endTime}`,
        });
      }
      setBookingSlot(null);
      await Promise.all([loadFacilityView(selectedFacilityId, weekStart), loadList()]);
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleCancelReservation = async (reservationId) => {
    if (
      !window.confirm(
        t(
          'Bu rezervasyonu iptal etmek istediğinize emin misiniz? İlgili maç ve açık oyuncu ilanları da iptal edilecektir.',
          'Are you sure you want to cancel this reservation? The linked match and open player listings will also be cancelled.'
        )
      )
    ) {
      return;
    }
    try {
      await api.cancelReservation(reservationId);
      notify('success', t(`Rezervasyon #${reservationId} iptal edildi.`, `Reservation #${reservationId} cancelled.`));
      if (selectedFacilityId) {
        await loadFacilityView(selectedFacilityId, weekStart);
      }
      await loadList();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleJoinWaitlist = async (slot) => {
    if (isSlotInPast(slot)) {
      notify('error', t('Geçmiş tarih veya saat dilimi için yedek sıraya katılamazsınız.', 'Cannot join the waitlist for a past slot.'));
      return;
    }
    if (!currentUser) {
      notify('error', t('Yedek sıraya katılmak için giriş yapmalısınız.', 'Please sign in to join the waitlist.'));
      onRequireAuth();
      return;
    }
    try {
      const res = await api.joinWaitlist({
        pitchId: slot.pitchId,
        slotId: slot.slotId,
        targetDate: slot.targetDate,
        captainId: currentUser.userId,
      });
      notify(
        'success',
        t(
          `Yedek listesine #${res.queuePosition}. sıradan eklendiniz.`,
          `Joined waitlist at position #${res.queuePosition}.`
        )
      );
      await loadFacilityView(selectedFacilityId, weekStart);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSubmittingReview(true);
    try {
      await api.upsertFacilityReview(selectedFacilityId, {
        rating: Number(reviewRating),
        turfQualityScore: Number(turfScore),
        lightingScore: Number(lightingScore),
        cleanlinessScore: Number(cleanScore),
        comment: reviewComment,
      });
      notify('success', t('Tesis değerlendirmeniz yayınlandı.', 'Your facility review has been published.'));
      setReviewComment('');
      await Promise.all([loadFacilityView(selectedFacilityId, weekStart), loadList()]);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    try {
      await api.deleteFacilityReview(selectedFacilityId, reviewId);
      notify('success', t('Yorum kaldırıldı.', 'Review deleted.'));
      await Promise.all([loadFacilityView(selectedFacilityId, weekStart), loadList()]);
    } catch (err) {
      notify('error', err.message);
    }
  };

  // =========================================================================
  // VIEW 2: FACILITY DETAIL, WEEKLY AVAILABILITY MATRIX, TOP 5 & REVIEWS
  // =========================================================================
  if (selectedFacilityId) {
    const fac = detail?.facility;
    const pitches = detail?.pitches || [];
    const topVisitors = detail?.topVisitors || [];
    const reviews = detail?.reviews || [];
    const days = schedule?.days || [];
    const allWeekSlots = schedule?.slots || [];

    const activePitch = pitches.find((p) => p.pitchId === selectedPitchId) || pitches[0];
    const pitchSlots = allWeekSlots.filter((s) => s.pitchId === activePitch?.pitchId);

    // Distinct time rows (16:00 .. 23:00)
    const timeRows = [];
    const seenStarts = new Set();
    pitchSlots.forEach((s) => {
      if (!seenStarts.has(s.startTime)) {
        seenStarts.add(s.startTime);
        timeRows.push({
          startTime: s.startTime,
          endTime: s.endTime,
          isPrimeTime: s.isPrimeTime,
        });
      }
    });

    const slotLookup = new Map();
    pitchSlots.forEach((s) => {
      slotLookup.set(`${s.targetDate}_${s.startTime}`, s);
    });

    const embedMapUrl =
      fac?.latitude != null && fac?.longitude != null
        ? `https://maps.google.com/maps?q=${fac.latitude},${fac.longitude}&z=16&output=embed`
        : null;

    const directionsUrl =
      fac?.latitude != null && fac?.longitude != null
        ? `https://www.google.com/maps/dir/?api=1&destination=${fac.latitude},${fac.longitude}`
        : fac?.googleMapsUrl || '#';

    return (
      <div>
        <div className="detail-topbar">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => onSelectFacility(null)}
          >
            <ArrowLeftIcon size={15} />
            <span>{t('Tüm Halı Sahalara Dön', 'Back to All Pitches')}</span>
          </button>
        </div>

        {recentInvite && (
          <div className="invite-share-banner">
            <div className="invite-share-info">
              <CheckCircleIcon size={18} />
              <div>
                <strong>
                  {t(
                    'Rezervasyon onaylandı! Arkadaşlarını kadro havuzuna çağırmak için davet linkini paylaş:',
                    'Reservation confirmed! Share the invite link to bring friends into your squad pool:'
                  )}
                </strong>
                <div className="section-subtitle">
                  {recentInvite.facilityName} • {recentInvite.dateLabel}
                </div>
              </div>
            </div>
            <div className="invite-share-actions">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={async () => {
                  const link = `${window.location.origin}/?tab=matches&match=${recentInvite.matchId}&invite=${encodeURIComponent(recentInvite.inviteCode)}`;
                  try {
                    await navigator.clipboard.writeText(link);
                    notify('success', t('Maç davet linki panoya kopyalandı!', 'Match invite link copied!'));
                  } catch {
                    notify('error', link);
                  }
                }}
              >
                <CopyIcon size={14} />
                <span>{t('Maç Linkini Kopyala', 'Copy Match Link')}</span>
              </button>
              {onOpenMatch && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onOpenMatch(recentInvite.matchId, recentInvite.inviteCode)}
                >
                  <PitchIcon size={14} />
                  <span>{t('Kadro Havuzuna Git', 'Open Squad Board')}</span>
                </button>
              )}
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setRecentInvite(null)}
              >
                <XIcon size={16} />
              </button>
            </div>
          </div>
        )}

        {loadingDetail && !fac ? (
          <SkeletonGrid count={3} />
        ) : fac ? (
          <>
            {/* Facility Hero & Contact/Location Split */}
            <div className="facility-detail-grid">
              <section className="section-card" style={{ marginBottom: 0 }}>
                <div className="facility-detail-cover-wrap">
                  <img
                    src={resolveFacilityImage(fac)}
                    alt={`${fac.facilityName}`}
                    className="facility-detail-cover-img"
                  />
                </div>
                <div className="facility-detail-head">
                  <div>
                    <div className="facility-kicker-row">
                      <Badge variant="brand" icon={<MapPinIcon size={12} />}>
                        {fac.neighborhood} • {fac.district}
                      </Badge>
                      <Badge variant="neutral" icon={<ClockIcon size={12} />} className="tabular-nums">
                        {fac.openingHours}
                      </Badge>
                    </div>
                    <h2 className="facility-detail-title">{fac.facilityName}</h2>
                  </div>

                  <div className="rating-pill-box">
                    <StarIcon size={18} filled />
                    <span className="rating-pill-score tabular-nums">
                      {fac.reviewCount > 0 ? Number(fac.avgRating).toFixed(1) : t('Yeni', 'New')}
                    </span>
                    <span className="rating-pill-count tabular-nums">
                      ({fac.reviewCount} {t('yorum', 'reviews')})
                    </span>
                  </div>
                </div>

                <p className="facility-detail-desc">{fac.description}</p>

                <div className="facility-subsection">
                  <h3 className="subsection-heading">{t('Tesis Özellikleri & Olanaklar', 'Facility Features & Amenities')}</h3>
                  <div className="amenities-feature-grid">
                    {getFacilityAmenities(fac, t).map((am) => (
                      <div
                        key={am.key}
                        className={`amenity-chip ${am.active ? 'amenity-chip--active' : 'amenity-chip--off'}`}
                      >
                        {am.active ? <CheckCircleIcon size={14} /> : <XIcon size={14} />}
                        <span>{am.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="facility-subsection">
                  <h3 className="subsection-heading">
                    {t('Tesisteki Sahalar', 'Pitches at This Venue')} ({pitches.length})
                  </h3>
                  <div className="pitch-mini-grid">
                    {pitches.map((p) => (
                      <div key={p.pitchId} className="pitch-mini-card">
                        <div className="pitch-mini-head">
                          <strong>{p.pitchName}</strong>
                          <Badge variant={p.isIndoor ? 'neutral' : 'neutral'}>
                            {p.isIndoor ? t('Kapalı Saha', 'Indoor Pitch') : t('Açık Saha', 'Outdoor Pitch')}
                          </Badge>
                        </div>
                        <div className="pitch-mini-meta tabular-nums">
                          <span>
                            {p.capacityFormat} ({p.maxPlayers} {t('Kişilik', 'Players')})
                          </span>
                          <span>•</span>
                          <span>{p.surfaceType}</span>
                        </div>
                        <div className="pitch-mini-price tabular-nums">
                          {p.hasPrimeTime ? (
                            <>
                              {t('Standart:', 'Standard:')} <strong>{formatTl(p.baseHourlyPrice)}</strong> • Prime (
                              {p.primeStartTime || '19:00'}+):{' '}
                              <strong>
                                {formatTl(p.primeHourlyPrice ?? Math.round(p.baseHourlyPrice * 1.25))}
                              </strong>
                            </>
                          ) : (
                            <>
                              {t('Sabit Tarife:', 'Flat Rate:')} <strong>{formatTl(p.baseHourlyPrice)}</strong> •{' '}
                              <span>{t('Prime Time Yok', 'No Prime Time')}</span>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <aside className="section-card" style={{ marginBottom: 0 }}>
                <h3 className="section-title" style={{ marginBottom: '12px' }}>
                  {t('İletişim & Konum Bilgileri', 'Contact & Location')}
                </h3>

                <div className="contact-info-list">
                  <div className="contact-row">
                    <MapPinIcon size={16} />
                    <div>
                      <span className="contact-label">{t('Adres', 'Address')}</span>
                      <div className="contact-val">{fac.address}</div>
                    </div>
                  </div>
                  <div className="contact-row">
                    <PhoneIcon size={16} />
                    <div>
                      <span className="contact-label">{t('Rezervasyon Telefonu', 'Booking Phone')}</span>
                      <a
                        href={`tel:${fac.contactPhone.replace(/\s+/g, '')}`}
                        className="contact-phone-link tabular-nums"
                      >
                        {fac.contactPhone}
                      </a>
                    </div>
                  </div>
                  <div className="contact-row">
                    <ClockIcon size={16} />
                    <div>
                      <span className="contact-label">{t('Çalışma Saatleri', 'Opening Hours')}</span>
                      <div className="contact-val tabular-nums">
                        {t('Her gün', 'Daily')} {fac.openingHours}
                      </div>
                    </div>
                  </div>
                </div>

                {embedMapUrl && (
                  <div className="map-frame-wrap">
                    <iframe
                      title={`${fac.facilityName} Map`}
                      src={embedMapUrl}
                      className="map-embed-frame"
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  </div>
                )}

                <div className="map-cta-stack">
                  <a
                    href={fac.googleMapsUrl || directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary btn-full"
                  >
                    <span>{t('Google Sayfasında Gör & Yorumları İncele', 'View on Google Maps & Reviews')}</span>
                    <ExternalLinkIcon size={15} />
                  </a>
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline btn-full"
                  >
                    <NavigationIcon size={15} />
                    <span>{t('Google Haritalar ile Yol Tarifi Al', 'Get Directions in Google Maps')}</span>
                  </a>
                </div>
              </aside>
            </div>

            {/* Weekly Availability Calendar & Slot Booking */}
            <SectionCard
              title={t('Haftalık Saha Doluluk Takvimi & Anında Rezervasyon', 'Weekly Pitch Availability & Instant Booking')}
              subtitle={t(
                'Hangi gün ve saatin müsait olduğunu inceleyin; yeşil saat dilimine tıklayarak rezervasyonunuzu tamamlayın.',
                'Browse real-time availability by day and hour; click any green slot to book immediately.'
              )}
              icon={<CalendarIcon size={18} />}
              actions={
                <div className="week-nav-group">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setWeekStart((w) => addDaysIso(w, -7))}
                  >
                    <ChevronLeftIcon size={15} />
                    <span>{t('Önceki Hafta', 'Prev Week')}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setWeekStart(getCurrentMondayIso())}
                  >
                    {t('Bu Hafta', 'This Week')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setWeekStart((w) => addDaysIso(w, 7))}
                  >
                    <span>{t('Sonraki Hafta', 'Next Week')}</span>
                    <ChevronRightIcon size={15} />
                  </button>
                </div>
              }
            >
              {/* Pitch Switcher Tabs */}
              <div className="pitch-selector-bar">
                <div className="pitch-tabs" role="tablist" aria-label={t('Saha seçimi', 'Select pitch')}>
                  {pitches.map((p) => (
                    <button
                      key={p.pitchId}
                      type="button"
                      role="tab"
                      aria-selected={activePitch?.pitchId === p.pitchId}
                      className={`pitch-tab-btn ${
                        activePitch?.pitchId === p.pitchId ? 'active' : ''
                      }`}
                      onClick={() => setSelectedPitchId(p.pitchId)}
                    >
                      <PitchIcon size={15} />
                      <span>{p.pitchName}</span>
                      <Badge variant="neutral">{p.capacityFormat}</Badge>
                    </button>
                  ))}
                </div>

                <div className="calendar-legend">
                  <span className="legend-item">
                    <span className="legend-dot legend-dot--open" /> {t('Müsait', 'Available')}
                  </span>
                  <span className="legend-item">
                    <span className="legend-dot legend-dot--booked" /> {t('Dolu', 'Booked')}
                  </span>
                  <span className="legend-item">
                    <span className="legend-dot legend-dot--mine" /> {t('Sizin Rezervasyonunuz', 'Your Booking')}
                  </span>
                  <span className="legend-item">
                    <span className="legend-dot legend-dot--past" /> {t('Geçmiş', 'Past')}
                  </span>
                </div>
              </div>

              {/* 7-Day Occupancy Summary Strip */}
              <div className="day-summary-strip">
                {days.map((d) => {
                  const daySlots = pitchSlots.filter((s) => s.targetDate === d.date);
                  const futureSlots = daySlots.filter((s) => !isSlotInPast(s));
                  const openNum = futureSlots.filter((s) => s.isAvailable).length;
                  const allPast = daySlots.length > 0 && futureSlots.length === 0;
                  const allFull = !allPast && futureSlots.length > 0 && openNum === 0;
                  return (
                    <div
                      key={d.date}
                      className={`day-summary-pill ${allFull ? 'day-summary-pill--full' : ''} ${
                        allPast ? 'day-summary-pill--past' : ''
                      }`}
                    >
                      <span className="day-summary-name">{localizeDayName(d.dayName, isEn)}</span>
                      <span className="day-summary-date tabular-nums">{d.displayDate}</span>
                      <Badge
                        variant={allPast ? 'neutral' : allFull ? 'danger' : 'brand'}
                        className="tabular-nums"
                      >
                        {allPast
                          ? t('Geçti', 'Past')
                          : `${openNum}/${futureSlots.length} ${t('Boş', 'Open')}`}
                      </Badge>
                    </div>
                  );
                })}
              </div>

              {/* 7-Column x 8-Hour Interactive Matrix */}
              <div className="weekly-matrix-wrap">
                <table className="weekly-matrix-table">
                  <thead>
                    <tr>
                      <th className="matrix-time-col">{t('Saat', 'Time')}</th>
                      {days.map((d) => (
                        <th key={d.date} className="matrix-day-col">
                          <div>{localizeDayName(d.dayShort, isEn)}</div>
                          <div className="matrix-day-sub tabular-nums">{d.displayDate}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {timeRows.map((row) => (
                      <tr key={row.startTime}>
                        <td className="matrix-time-cell tabular-nums">
                          <div>
                            {row.startTime} – {row.endTime}
                          </div>
                          {row.isPrimeTime && (
                            <span className="prime-mini-tag">{t('Akşam Tarifesi', 'Prime Time')}</span>
                          )}
                        </td>
                        {days.map((d) => {
                          const slot = slotLookup.get(`${d.date}_${row.startTime}`);
                          if (!slot) {
                            return (
                              <td key={d.date} className="matrix-cell-empty">
                                —
                              </td>
                            );
                          }

                          const isMine =
                            currentUser &&
                            (slot.organizerId === currentUser.userId ||
                              currentUser.role === 'Admin');
                          const pastSlot = isSlotInPast(slot);

                          if (pastSlot) {
                            const wasBooked = Boolean(slot.reservationId);
                            return (
                              <td key={d.date} className="matrix-cell">
                                <div
                                  className={`slot-cell ${
                                    wasBooked ? 'slot-cell--past-booked' : 'slot-cell--past'
                                  }`}
                                  aria-disabled="true"
                                  title={t('Geçmiş tarih veya saate rezervasyon yapılamaz.', 'Past time slots cannot be booked.')}
                                >
                                  <span className="slot-cell-status">
                                    {wasBooked
                                      ? isMine
                                        ? t('Geçti (Siz)', 'Past (You)')
                                        : t('Geçti (Dolu)', 'Past (Booked)')
                                      : t('Geçmiş', 'Past')}
                                  </span>
                                  <span className="slot-cell-owner">
                                    {wasBooked
                                      ? slot.organizerName || t('Tamamlandı', 'Completed')
                                      : t('Kiralanamaz', 'Closed')}
                                  </span>
                                </div>
                              </td>
                            );
                          }

                          if (slot.isAvailable) {
                            return (
                              <td key={d.date} className="matrix-cell">
                                <button
                                  type="button"
                                  className="slot-cell slot-cell--open"
                                  onClick={() => openSlotBookingModal(slot, d)}
                                >
                                  <span className="slot-cell-status">{t('Müsait', 'Open')}</span>
                                  <span className="slot-cell-price tabular-nums">
                                    {formatTl(slot.effectiveSlotPrice)}
                                  </span>
                                </button>
                              </td>
                            );
                          }

                          return (
                            <td key={d.date} className="matrix-cell">
                              <div
                                className={`slot-cell ${
                                  isMine ? 'slot-cell--mine' : 'slot-cell--booked'
                                }`}
                              >
                                <span className="slot-cell-status">
                                  {isMine ? t('Rezerve (Siz)', 'Booked (You)') : t('Dolu', 'Booked')}
                                </span>
                                <span className="slot-cell-owner" title={slot.organizerName || ''}>
                                  {slot.organizerName || t('Dolu', 'Booked')}
                                </span>
                                {isMine && slot.reservationId ? (
                                  <button
                                    type="button"
                                    className="slot-mini-action slot-mini-action--danger"
                                    onClick={() => handleCancelReservation(slot.reservationId)}
                                  >
                                    {t('İptal Et', 'Cancel')}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="slot-mini-action"
                                    onClick={() => handleJoinWaitlist(slot)}
                                  >
                                    {t('Yedek', 'Waitlist')} ({slot.waitlistCount})
                                  </button>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>

            {/* Bottom Bento Row: Top 5 Visitors + User Reviews */}
            <div className="facility-bottom-grid">
              {/* Top 5 Visitors */}
              <SectionCard
                title={t('En Çok Giden 5 Kişi', 'Top 5 Regular Players')}
                subtitle={t(
                  'Bu halı sahada en fazla maça çıkan ve rezervasyon oluşturan müdavim oyuncular.',
                  'Most frequent players and organizers at this turf facility.'
                )}
                icon={<UsersIcon size={18} />}
                actions={<Badge variant="brand">{t('Top 5 Liste', 'Top 5 List')}</Badge>}
              >
                {topVisitors.length === 0 ? (
                  <EmptyState
                    icon={<UsersIcon size={22} />}
                    title={t('Henüz müdavim kaydı oluşmadı', 'No regular players yet')}
                    description={t(
                      'Bu tesiste ilk rezervasyonu yaparak listenin 1. sırasına yerleşin.',
                      'Make the first booking here to claim #1 on the leaderboard.'
                    )}
                  />
                ) : (
                  <ol className="top-visitors-list">
                    {topVisitors.map((v, idx) => {
                      const initials = v.fullName
                        .split(' ')
                        .map((x) => x[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase();
                      return (
                        <li key={v.userId} className="visitor-rank-row">
                          <div className="visitor-left">
                            <span
                              className={`rank-badge tabular-nums ${
                                idx === 0
                                  ? 'rank-badge--gold'
                                  : idx === 1
                                  ? 'rank-badge--silver'
                                  : idx === 2
                                  ? 'rank-badge--bronze'
                                  : ''
                              }`}
                            >
                              #{idx + 1}
                            </span>
                            <div className="visitor-avatar" aria-hidden="true">
                              {initials}
                            </div>
                            <div>
                              <div className="visitor-name">{v.fullName}</div>
                              <div className="visitor-meta tabular-nums">
                                {v.preferredPosition} • {t('Son ziyaret:', 'Last visit:')} {v.lastVisitDate}
                              </div>
                            </div>
                          </div>
                          <Badge variant={idx === 0 ? 'warning' : 'brand'} className="tabular-nums">
                            {v.visitCount} {t('Kez Gitti', 'Visits')}
                          </Badge>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </SectionCard>

              {/* User Reviews & Ratings */}
              <SectionCard
                title={t('Kullanıcı Yorumları ve Değerlendirmeler', 'User Reviews & Ratings')}
                subtitle={t(
                  'Üyelerimizin saha zemini, aydınlatma ve temizlik hakkındaki gerçek değerlendirmeleri.',
                  'Verified player ratings on turf quality, lighting, and cleanliness.'
                )}
                icon={<StarIcon size={18} />}
                actions={
                  <Badge variant="warning" icon={<StarIcon size={12} filled />} className="tabular-nums">
                    {fac.reviewCount > 0
                      ? `${Number(fac.avgRating).toFixed(1)} / 5.0 (${fac.reviewCount})`
                      : t('Henüz Puan Yok', 'No Ratings Yet')}
                  </Badge>
                }
              >
                {fac.reviewCount > 0 && (
                  <div className="review-subscores">
                    {[
                      { label: t('Zemin Kalitesi', 'Turf Quality'), val: fac.avgTurf },
                      { label: t('Aydınlatma', 'Lighting'), val: fac.avgLighting },
                      { label: t('Temizlik & Tesis', 'Cleanliness'), val: fac.avgCleanliness },
                    ].map((sub) => (
                      <div key={sub.label} className="subscore-item">
                        <div className="subscore-head">
                          <span>{sub.label}</span>
                          <strong className="tabular-nums">{Number(sub.val).toFixed(1)} / 5</strong>
                        </div>
                        <div className="stat-bar-track">
                          <div
                            className="stat-bar-fill"
                            style={{ width: `${(Number(sub.val) / 5) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {currentUser ? (
                  <form onSubmit={handleSubmitReview} className="review-form-box">
                    <div className="review-form-top">
                      <span className="field-label">{t('Puanınız', 'Your Rating')}</span>
                      <div className="star-picker" role="group" aria-label={t('Yıldız puanı seçin', 'Choose star rating')}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            className={`star-btn ${star <= reviewRating ? 'active' : ''}`}
                            onClick={() => setReviewRating(star)}
                            aria-label={`${star} ${t('yıldız', 'stars')}`}
                          >
                            <StarIcon size={18} filled={star <= reviewRating} />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="form-grid" style={{ marginBottom: '12px' }}>
                      <div className="field-group col-4">
                        <label htmlFor="rev-turf" className="field-label">
                          {t('Zemin (1–5)', 'Turf (1–5)')}
                        </label>
                        <select
                          id="rev-turf"
                          className="select select-sm"
                          value={turfScore}
                          onChange={(e) => setTurfScore(e.target.value)}
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} {t('Yıldız', 'Stars')}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field-group col-4">
                        <label htmlFor="rev-light" className="field-label">
                          {t('Aydınlatma (1–5)', 'Lighting (1–5)')}
                        </label>
                        <select
                          id="rev-light"
                          className="select select-sm"
                          value={lightingScore}
                          onChange={(e) => setLightingScore(e.target.value)}
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} {t('Yıldız', 'Stars')}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field-group col-4">
                        <label htmlFor="rev-clean" className="field-label">
                          {t('Temizlik (1–5)', 'Cleanliness (1–5)')}
                        </label>
                        <select
                          id="rev-clean"
                          className="select select-sm"
                          value={cleanScore}
                          onChange={(e) => setCleanScore(e.target.value)}
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} {t('Yıldız', 'Stars')}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="field-group">
                      <label htmlFor="rev-comment" className="field-label">
                        {t(`Yorumunuz (${currentUser.fullName} olarak)`, `Your Review (as ${currentUser.fullName})`)}
                      </label>
                      <textarea
                        id="rev-comment"
                        className="input review-textarea"
                        rows={3}
                        placeholder={t(
                          'Zemin kalitesi, ulaşım, soyunma odaları ve personel ilgisi hakkındaki deneyiminizi yazın...',
                          'Share your experience with turf quality, lighting, locker rooms, and staff...'
                        )}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      style={{ marginTop: '10px' }}
                      disabled={submittingReview}
                    >
                      {submittingReview ? t('Kaydediliyor...', 'Saving...') : t('Yorumu Yayınla', 'Publish Review')}
                    </button>
                  </form>
                ) : (
                  <div className="review-login-prompt">
                    <span>
                      {t(
                        'Bu halı saha hakkında değerlendirme yazmak için giriş yapın.',
                        'Sign in to write a review for this facility.'
                      )}
                    </span>
                    <button type="button" className="btn btn-primary btn-sm" onClick={onRequireAuth}>
                      {t('Giriş Yap', 'Sign In')}
                    </button>
                  </div>
                )}

                {reviews.length === 0 ? (
                  <EmptyState
                    icon={<StarIcon size={22} />}
                    title={t('Henüz yorum yapılmamış', 'No reviews yet')}
                    description={t(
                      'Bu halı saha için ilk değerlendirmeyi siz paylaşabilirsiniz.',
                      'Be the first player to review this venue.'
                    )}
                  />
                ) : (
                  <div className="reviews-list">
                    {reviews.map((rev) => {
                      const canDelete =
                        currentUser &&
                        (currentUser.userId === rev.userId || currentUser.role === 'Admin');
                      return (
                        <article key={rev.reviewId} className="review-card">
                          <div className="review-card-head">
                            <div>
                              <strong>{rev.authorName}</strong>{' '}
                              <Badge variant="neutral">{rev.preferredPosition}</Badge>
                              <div className="review-date tabular-nums">{rev.createdAt}</div>
                            </div>
                            <div className="review-card-right">
                              <Badge variant="warning" icon={<StarIcon size={12} filled />} className="tabular-nums">
                                {rev.rating}.0
                              </Badge>
                              {canDelete && (
                                <button
                                  type="button"
                                  className="copy-btn"
                                  onClick={() => handleDeleteReview(rev.reviewId)}
                                  title={t('Yorumu Sil', 'Delete Review')}
                                  aria-label={t('Yorumu Sil', 'Delete Review')}
                                >
                                  <TrashIcon size={14} />
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="review-comment-text">{rev.comment}</p>
                          <div className="review-mini-scores tabular-nums">
                            <span>{t('Zemin:', 'Turf:')} {rev.turfQualityScore}/5</span>
                            <span>•</span>
                            <span>{t('Aydınlatma:', 'Lighting:')} {rev.lightingScore}/5</span>
                            <span>•</span>
                            <span>{t('Temizlik:', 'Cleanliness:')} {rev.cleanlinessScore}/5</span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </SectionCard>
            </div>
          </>
        ) : null}

        {/* Reservation Confirmation Modal */}
        {bookingSlot && (
          <div
            className="booking-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-modal-title"
          >
            <div className="booking-modal">
              <div className="booking-modal-head">
                <div>
                  <h3 id="booking-modal-title" className="section-title">
                    {t('Rezervasyonu Onayla', 'Confirm Reservation')}
                  </h3>
                  <span className="section-subtitle">
                    {fac?.facilityName} • {bookingSlot.pitchName}
                  </span>
                </div>
                <button
                  type="button"
                  className="banner-close"
                  onClick={() => setBookingSlot(null)}
                  aria-label={t('Kapat', 'Close')}
                >
                  <XIcon size={18} />
                </button>
              </div>

              <div className="booking-summary-box tabular-nums">
                <div>
                  <span className="contact-label">{t('Tarih & Gün', 'Date & Day')}</span>
                  <strong>
                    {bookingSlot.targetDate} ({localizeDayName(bookingSlot.dayMeta.dayName, isEn)})
                  </strong>
                </div>
                <div>
                  <span className="contact-label">{t('Saat Dilimi', 'Time Slot')}</span>
                  <strong>
                    {bookingSlot.startTime} – {bookingSlot.endTime}
                  </strong>
                </div>
                <div>
                  <span className="contact-label">{t('Toplam Saha Ücreti', 'Total Pitch Price')}</span>
                  <strong className="price-inline">{formatTl(bookingSlot.effectiveSlotPrice)}</strong>
                </div>
                <div>
                  <span className="contact-label">{t('Önerilen Kapora (%25)', 'Suggested Deposit (25%)')}</span>
                  <strong>{formatTl(Math.round(Number(bookingSlot.effectiveSlotPrice) * 0.25))}</strong>
                </div>
              </div>

              <form onSubmit={handleConfirmBooking} className="form-grid" style={{ marginBottom: 0 }}>
                <div className="field-group col-6">
                  <label htmlFor="modal-team-a" className="field-label">
                    {t('Ev Sahibi Takım', 'Home Team')}
                  </label>
                  <input
                    id="modal-team-a"
                    className="input input-uppercase"
                    value={teamAName}
                    onChange={(e) => setTeamAName(toTrUpper(e.target.value))}
                    required
                  />
                </div>
                <div className="field-group col-6">
                  <label htmlFor="modal-team-b" className="field-label">
                    {t('Rakip Takım', 'Away Team')}
                  </label>
                  <input
                    id="modal-team-b"
                    className="input input-uppercase"
                    value={teamBName}
                    onChange={(e) => setTeamBName(toTrUpper(e.target.value))}
                    required
                  />
                </div>
                <div className="field-group col-12">
                  <label htmlFor="modal-res-type" className="field-label">
                    {t('Rezervasyon Tipi', 'Reservation Type')}
                  </label>
                  <select
                    id="modal-res-type"
                    className="select"
                    value={reservationType}
                    onChange={(e) => setReservationType(e.target.value)}
                  >
                    <option value="Single">{t('Tek Maç Rezervasyonu', 'Single Match Booking')}</option>
                    <option value="Recurring_Abone">{t('Haftalık Abone Saati', 'Weekly Recurring Slot')}</option>
                  </select>
                </div>

                <div className="col-12 booking-modal-actions">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setBookingSlot(null)}
                  >
                    {t('Vazgeç', 'Cancel')}
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={submittingBooking}>
                    <CheckCircleIcon size={16} />
                    <span>
                      {submittingBooking
                        ? t('Onaylanıyor...', 'Confirming...')
                        : t('Rezervasyonu Tamamla', 'Complete Booking')}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 1: HALI SAHALAR VİTRİNİ (MAIN FACILITY-FIRST SELECTOR)
  // =========================================================================
  const q = searchQuery.trim().toLowerCase();
  const filteredFacilities = facilities.filter((f) => {
    const matchesQuery =
      !q ||
      f.facilityName.toLowerCase().includes(q) ||
      (f.neighborhood || '').toLowerCase().includes(q) ||
      f.address.toLowerCase().includes(q);
    const matchesFormat = !formatFilter || (f.formatsCsv || '').includes(formatFilter);
    const matchesIndoor =
      !indoorFilter ||
      (indoorFilter === 'indoor' ? f.hasIndoor : !f.hasIndoor || f.pitchCount > 1);
    return matchesQuery && matchesFormat && matchesIndoor;
  });

  const userReservations = currentUser
    ? reservations.filter(
        (r) => r.organizerId === currentUser.userId || currentUser.role === 'Admin'
      )
    : [];

  return (
    <div>
      <SectionCard
        title={t('Buca Halı Saha Tesisleri', 'Buca Turf Football Facilities')}
        subtitle={t(
          'Detayları, konumu, haftalık boş saatleri, müdavimleri ve yorumları görmek için bir halı saha seçin.',
          'Select a turf venue to inspect location, live weekly availability, regular players, and reviews.'
        )}
        icon={<BuildingIcon size={18} />}
        actions={
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadList}
            disabled={loadingList}
          >
            <RefreshIcon size={15} />
            <span>{loadingList ? t('Yenileniyor...', 'Refreshing...') : t('Yenile', 'Refresh')}</span>
          </button>
        }
      >
        <div className="form-grid">
          <div className="field-group col-6">
            <label htmlFor="fac-search" className="field-label">
              {t('Halı Saha veya Mahalle Ara', 'Search Facility or Neighborhood')}
            </label>
            <input
              id="fac-search"
              type="search"
              className="input"
              placeholder={t(
                'Ör: Bench Cafe, Şahlanlar, Kozağaç, Şirinyer...',
                'e.g. Bench Cafe, Şahlanlar, Kozağaç, Şirinyer...'
              )}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="field-group col-3">
            <label htmlFor="fac-format" className="field-label">
              {t('Saha Formatı', 'Pitch Format')}
            </label>
            <select
              id="fac-format"
              className="select"
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
            >
              <option value="">{t('Tüm Formatlar (6v6 / 7v7 / 8v8)', 'All Formats (6v6 / 7v7 / 8v8)')}</option>
              <option value="6v6">{t('6v6 (12 Kişilik)', '6v6 (12 Players)')}</option>
              <option value="7v7">{t('7v7 (14 Kişilik)', '7v7 (14 Players)')}</option>
              <option value="8v8">{t('8v8 (16 Kişilik)', '8v8 (16 Players)')}</option>
            </select>
          </div>
          <div className="field-group col-3">
            <label htmlFor="fac-indoor" className="field-label">
              {t('Saha Tipi', 'Pitch Type')}
            </label>
            <select
              id="fac-indoor"
              className="select"
              value={indoorFilter}
              onChange={(e) => setIndoorFilter(e.target.value)}
            >
              <option value="">{t('Açık & Kapalı Tümü', 'All Outdoor & Indoor')}</option>
              <option value="indoor">{t('Kapalı Sahası Olanlar', 'Indoor Pitches Available')}</option>
            </select>
          </div>
        </div>

        {loadingList ? (
          <SkeletonGrid count={5} />
        ) : filteredFacilities.length === 0 ? (
          <EmptyState
            icon={<SearchIcon size={22} />}
            title={t('Aramanıza uygun halı saha bulunamadı', 'No matching facilities found')}
            description={t(
              'Arama metnini veya filtreleri temizleyerek tüm Buca tesislerini görüntüleyebilirsiniz.',
              'Clear your search query or filters to view all Buca turf facilities.'
            )}
            actionLabel={t('Filtreleri Temizle', 'Clear Filters')}
            onAction={() => {
              setSearchQuery('');
              setFormatFilter('');
              setIndoorFilter('');
            }}
          />
        ) : (
          <div className="facility-showcase-grid">
            {filteredFacilities.map((f) => {
              const photoUrl = resolveFacilityImage(f);
              const isPortraitVenue = photoUrl.includes('ortasaha-halisaha');
              return (
                <article
                  key={f.facilityId}
                  role="button"
                  tabIndex={0}
                  aria-label={`${f.facilityName} ${t('takvim ve detaylarını aç', 'open schedule and details')}`}
                  className="facility-showcase-card facility-showcase-card--clickable"
                  onClick={() => {
                    onSelectFacility(f.facilityId);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectFacility(f.facilityId);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                >
                  <div
                    className="facility-card-banner"
                    style={{
                      backgroundImage: `url('${photoUrl}')`,
                      backgroundPosition: isPortraitVenue ? 'center 42%' : 'center center',
                    }}
                  >
                    <div className="facility-banner-top">
                      <Badge variant="neutral" className="tabular-nums">
                        {f.pitchCount} {t('Saha', 'Pitches')} • {f.formatsCsv}
                      </Badge>
                      <span className="facility-rating-chip tabular-nums">
                        <StarIcon size={13} filled />
                        {f.reviewCount > 0 ? Number(f.avgRating).toFixed(1) : t('Yeni', 'New')}
                      </span>
                    </div>
                    <div className="facility-banner-bottom">
                      <span className="facility-neighborhood-tag">{f.neighborhood}</span>
                      {f.hasIndoor && <Badge variant="neutral">{t('Kapalı Seçenek', 'Indoor Option')}</Badge>}
                    </div>
                  </div>

                <div className="facility-card-body">
                  <h3 className="facility-showcase-title">{f.facilityName}</h3>
                  <p className="facility-showcase-desc">{f.description}</p>

                  <div className="facility-contact-compact">
                    <div className="slot-card-meta">
                      <MapPinIcon size={14} />
                      <span>{f.address}</span>
                    </div>
                    <div className="slot-card-meta tabular-nums">
                      <PhoneIcon size={14} />
                      <span>{f.contactPhone}</span>
                      <span>•</span>
                      <ClockIcon size={14} />
                      <span>{f.openingHours}</span>
                    </div>
                  </div>

                  <div className="amenity-pills">
                    {f.hasCafeteria && <Badge variant="neutral">{t('Kafeterya', 'Cafe')}</Badge>}
                    {f.hasParking && <Badge variant="neutral">{t('Otopark', 'Parking')}</Badge>}
                    {f.hasShowers && <Badge variant="neutral">{t('Duş', 'Showers')}</Badge>}
                    {f.hasCameraSystem && <Badge variant="neutral">{t('HD Kamera', 'HD Cam')}</Badge>}
                    {f.hasWifi && (
                      <Badge variant="neutral" icon={<WifiIcon size={11} />}>
                        Wi-Fi
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="facility-card-footer">
                  <div className="price-stack">
                    <span className="price-display tabular-nums">
                      {formatTl(f.minBasePrice)}
                      <span className="price-unit">{t(' / saat', ' / hr')}</span>
                    </span>
                    <span className="price-caption tabular-nums">
                      {f.hasPrimeTime || Number(f.maxPrimePrice) > Number(f.maxBasePrice)
                        ? `Prime: ${formatTl(f.maxPrimePrice)}`
                        : t('Sabit Saatlik Tarife', 'Flat Hourly Rate')}
                    </span>
                  </div>

                  <span className="facility-card-enter-hint">
                    <CalendarIcon size={15} />
                    <span>{t('Takvim & Detay →', 'Schedule & Details →')}</span>
                  </span>
                </div>
              </article>
              );
            })}
          </div>
        )}
      </SectionCard>

      {currentUser && userReservations.length > 0 && (
        <SectionCard
          title={
            currentUser.role === 'Admin'
              ? t('Tüm Aktif Rezervasyonlar (Admin)', 'All Active Reservations (Admin)')
              : t('Rezervasyonlarım', 'My Reservations')
          }
          subtitle={t(
            'Yaklaşan ve geçmiş halı saha rezervasyonlarınızı buradan takip edebilirsiniz.',
            'Track your upcoming and past pitch reservations here.'
          )}
          icon={<PitchIcon size={18} />}
          actions={
            <Badge variant="neutral" className="tabular-nums">
              {userReservations.length} {t('Rezervasyon', 'Bookings')}
            </Badge>
          }
        >
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{t('Halı Saha & Saha', 'Facility & Pitch')}</th>
                  <th>{t('Tarih / Saat', 'Date / Time')}</th>
                  <th>{t('Organizatör', 'Organizer')}</th>
                  <th className="text-right">{t('Ücret', 'Price')}</th>
                  <th>{t('Durum', 'Status')}</th>
                  <th className="text-right">{t('İşlem', 'Action')}</th>
                </tr>
              </thead>
              <tbody>
                {userReservations.map((r) => (
                  <tr key={r.reservationId}>
                    <td className="font-mono tabular-nums">#{r.reservationId}</td>
                    <td>
                      <strong>{r.facilityName}</strong>
                      <div className="table-subtext">
                        {r.pitchName} ({r.capacityFormat})
                      </div>
                    </td>
                    <td className="tabular-nums">
                      {r.reservationDate} • {r.startTime}–{r.endTime}
                    </td>
                    <td>{r.organizerName}</td>
                    <td className="text-right tabular-nums">
                      <strong>{formatTl(r.totalPrice)}</strong>
                    </td>
                    <td>
                      <Badge
                        dot
                        variant={
                          r.status === 'Confirmed'
                            ? 'brand'
                            : r.status === 'Completed'
                            ? 'purple'
                            : r.status === 'Cancelled'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {r.status === 'Confirmed'
                          ? t('Onaylandı', 'Confirmed')
                          : r.status === 'Cancelled'
                          ? t('İptal Edildi', 'Cancelled')
                          : r.status === 'Completed'
                          ? t('Tamamlandı', 'Completed')
                          : r.status}
                      </Badge>
                    </td>
                    <td className="text-right">
                      {(r.status === 'Confirmed' || r.status === 'Pending') && (
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-sm"
                          onClick={() => handleCancelReservation(r.reservationId)}
                        >
                          {t('İptal Et', 'Cancel')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
