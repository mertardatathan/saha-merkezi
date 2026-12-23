import React, { useEffect, useState } from 'react';
import { api } from '../api';
import {
  BuildingIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  MapPinIcon,
  PitchIcon,
  PlusIcon,
  RefreshIcon,
  ShieldIcon,
  TrashIcon,
  TrophyIcon,
  UsersIcon,
  WalletIcon,
  XIcon,
} from './Icons';
import { Badge, EmptyState, KpiCard, SectionCard } from './ui/Primitives';
import { useI18n } from '../i18n/I18nContext';

const AMENITY_FLAGS = [
  { key: 'hasParking', label: 'Ücretsiz Otopark' },
  { key: 'hasShowers', label: 'Sıcak Duş & Soyunma' },
  { key: 'hasCafeteria', label: 'Kafeterya & Teras' },
  { key: 'hasLighting', label: 'LED Projektör' },
  { key: 'hasCameraSystem', label: 'HD Maç Kamerası' },
  { key: 'hasEquipmentRental', label: 'Yelek & Top' },
  { key: 'hasShoeRental', label: 'Krampon Kiralama' },
  { key: 'hasWifi', label: 'Ücretsiz Wi-Fi' },
  { key: 'hasTribune', label: 'Seyirci Tribünü' },
];

const TOUR_STATUS_LABELS = {
  Registration_Open: 'Kayıtlar Açık',
  Ongoing: 'Devam Ediyor',
  Completed: 'Tamamlandı',
  Cancelled: 'İptal Edildi',
};

const HOUR_SLOTS = ['16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00'];

const PRIME_MULTIPLIER_OPTIONS = [
  { value: 1.1, label: '+%10' },
  { value: 1.15, label: '+%15' },
  { value: 1.2, label: '+%20' },
  { value: 1.25, label: '+%25' },
  { value: 1.3, label: '+%30' },
  { value: 1.4, label: '+%40' },
  { value: 1.5, label: '+%50' },
];

function getPrimeMultiplierOptions(currentVal) {
  const num = Number(currentVal || 1.25);
  if (PRIME_MULTIPLIER_OPTIONS.some((opt) => Math.abs(opt.value - num) < 0.005)) {
    return PRIME_MULTIPLIER_OPTIONS;
  }
  return [
    ...PRIME_MULTIPLIER_OPTIONS,
    { value: num, label: `+%${Math.round((num - 1) * 100)}` },
  ].sort((a, b) => a.value - b.value);
}

function getDefaultDateString(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function getResStatusBadge(status, isEn) {
  if (status === 'Confirmed') return <Badge variant="brand">{isEn ? 'Confirmed' : 'Onaylı'}</Badge>;
  if (status === 'Completed') return <Badge variant="info">{isEn ? 'Completed' : 'Tamamlandı'}</Badge>;
  if (status === 'Cancelled') return <Badge variant="neutral">{isEn ? 'Cancelled' : 'İptal'}</Badge>;
  return <Badge variant="warning">{isEn ? 'Pending' : 'Beklemede'}</Badge>;
}

function getTourStatusBadge(status, isEn) {
  if (status === 'Ongoing') return <Badge variant="brand">{isEn ? 'Ongoing' : 'Devam Ediyor'}</Badge>;
  if (status === 'Completed') return <Badge variant="info">{isEn ? 'Completed' : 'Tamamlandı'}</Badge>;
  if (status === 'Cancelled') return <Badge variant="danger">{isEn ? 'Cancelled' : 'İptal Edildi'}</Badge>;
  return <Badge variant="warning">{isEn ? 'Registration Open' : 'Kayıtlar Açık'}</Badge>;
}

function buildClientDraftPairings(teams, formatType, defaultPitchId, startDate) {
  if (!teams || teams.length < 2) return [];

  if (formatType === 'Knockout') {
    const pairCount = Math.floor(teams.length / 2);
    const stageName =
      pairCount === 1
        ? 'Final'
        : pairCount === 2
        ? 'Yarı Final'
        : pairCount <= 4
        ? 'Çeyrek Final'
        : '1. Tur';
    const pairs = [];
    for (let i = 0; i + 1 < teams.length; i += 2) {
      pairs.push({
        teamAId: String(teams[i].teamId),
        teamBId: String(teams[i + 1].teamId),
        fixtureRound: 1,
        fixtureStage: stageName,
        pitchId: defaultPitchId ? String(defaultPitchId) : '',
        reservationDate: '',
        startTime: '',
      });
    }
    return pairs;
  }

  const buildRoundRobin = (list, groupPrefix) => {
    const rot = [...list];
    if (rot.length % 2 === 1) rot.push(null);
    const n = rot.length;
    const totalRounds = Math.max(1, n - 1);
    const half = n / 2;
    const rows = [];

    for (let round = 1; round <= totalRounds; round += 1) {
      const stage = groupPrefix
        ? `${groupPrefix} Grubu • ${round}. Hafta`
        : `${round}. Hafta`;
      for (let i = 0; i < half; i += 1) {
        const home = rot[i];
        const away = rot[n - 1 - i];
        if (home && away) {
          const swap = round % 2 === 0 && i === 0;
          rows.push({
            teamAId: String(swap ? away.teamId : home.teamId),
            teamBId: String(swap ? home.teamId : away.teamId),
            fixtureRound: round,
            fixtureStage: stage,
            pitchId: defaultPitchId ? String(defaultPitchId) : '',
            reservationDate: '',
            startTime: '',
          });
        }
      }
      const last = rot.pop();
      rot.splice(1, 0, last);
    }
    return rows;
  };

  if (formatType === 'Group_Knockout') {
    const groupsMap = {};
    teams.forEach((t) => {
      const gc = t.groupCode || 'A';
      if (!groupsMap[gc]) groupsMap[gc] = [];
      groupsMap[gc].push(t);
    });
    const groupKeys = Object.keys(groupsMap).sort();
    if (groupKeys.length > 1 && groupKeys.every((k) => groupsMap[k].length >= 2)) {
      return groupKeys.flatMap((k) => buildRoundRobin(groupsMap[k], k));
    }
  }

  return buildRoundRobin(teams, null);
}

export default function OwnerDashboardTab({
  currentUser,
  activeSection = 'owner-reservations',
  notify,
  onDataChanged,
}) {
  const { isEn, t } = useI18n();
  const amenityFlags = [
    { key: 'hasParking', label: t('Ücretsiz Otopark', 'Free Parking') },
    { key: 'hasShowers', label: t('Sıcak Duş & Soyunma', 'Hot Showers & Lockers') },
    { key: 'hasCafeteria', label: t('Kafeterya & Teras', 'Cafe & Lounge') },
    { key: 'hasLighting', label: t('LED Projektör', 'LED Floodlights') },
    { key: 'hasCameraSystem', label: t('HD Maç Kamerası', 'HD Match Camera') },
    { key: 'hasEquipmentRental', label: t('Yelek & Top', 'Bibs & Match Ball') },
    { key: 'hasShoeRental', label: t('Krampon Kiralama', 'Boot Rental') },
    { key: 'hasWifi', label: t('Ücretsiz Wi-Fi', 'Free Wi-Fi') },
    { key: 'hasTribune', label: t('Seyirci Tribünü', 'Spectator Stands') },
  ];
  const tourStatusLabels = {
    Registration_Open: t('Kayıtlar Açık', 'Registration Open'),
    Ongoing: t('Devam Ediyor', 'Ongoing'),
    Completed: t('Tamamlandı', 'Completed'),
    Cancelled: t('İptal Edildi', 'Cancelled'),
  };
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedFacilityId, setSelectedFacilityId] = useState(null);

  const [facForm, setFacForm] = useState(null);
  const [savingFac, setSavingFac] = useState(false);

  const [pitchEdits, setPitchEdits] = useState({});
  const [savingPitchId, setSavingPitchId] = useState(null);

  const [newPitchOpen, setNewPitchOpen] = useState(false);
  const [newPitch, setNewPitch] = useState({
    pitchName: '',
    capacityFormat: '7v7',
    surfaceType: 'FIFA_Pro_Artificial',
    isIndoor: false,
    baseHourlyPrice: 1800,
    isActive: true,
    hasPrimeTime: false,
    primeStartTime: '20:00',
    primeMultiplier: 1.25,
  });
  const [creatingPitch, setCreatingPitch] = useState(false);

  const [tourModalOpen, setTourModalOpen] = useState(false);
  const [creatingTour, setCreatingTour] = useState(false);
  const [tourForm, setTourForm] = useState({
    facilityId: '',
    tournamentName: '',
    formatType: 'Group_Knockout',
    matchFormat: '7v7',
    maxTeams: 8,
    minRosterSize: 7,
    maxRosterSize: 14,
    entryFee: 0,
    startDate: getDefaultDateString(3),
    endDate: getDefaultDateString(24),
  });

  const [selectedTourId, setSelectedTourId] = useState(null);

  // Modal: Turnuvayı Başlat & Fikstürleri Belirle
  const [startTourModal, setStartTourModal] = useState(null); // tournament object
  const [fixtureStartDate, setFixtureStartDate] = useState(getDefaultDateString(1));
  const [fixtureDefaultPitchId, setFixtureDefaultPitchId] = useState('');
  const [fixtureDrafts, setFixtureDrafts] = useState([]);
  const [submittingFixtures, setSubmittingFixtures] = useState(false);

  // Modal: + Yeni Tur / Maç Ekle
  const [addFixtureModal, setAddFixtureModal] = useState(null);
  const [addFixtureForm, setAddFixtureForm] = useState({
    teamAId: '',
    teamBId: '',
    fixtureRound: 2,
    fixtureStage: 'Yarı Final',
    pitchId: '',
    reservationDate: getDefaultDateString(5),
    startTime: '20:00',
  });
  const [addingSingleFixture, setAddingSingleFixture] = useState(false);

  // Modal: Skor Gir / Fikstür Düzenle
  const [editFixtureModal, setEditFixtureModal] = useState(null);
  const [editFixtureForm, setEditFixtureForm] = useState({
    teamAScore: '',
    teamBScore: '',
    completeMatch: true,
    fixtureStage: '',
    pitchId: '',
    reservationDate: '',
    startTime: '',
  });
  const [savingFixtureEdit, setSavingFixtureEdit] = useState(false);

  const [resFilter, setResFilter] = useState('active');
  const [busyKey, setBusyKey] = useState(null);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await api.getOwnerDashboard();
      setData(res);

      const facs = res?.facilities || [];
      if (facs.length > 0) {
        const chosenId =
          selectedFacilityId && facs.some((f) => f.facilityId === selectedFacilityId)
            ? selectedFacilityId
            : facs[0].facilityId;
        setSelectedFacilityId(chosenId);
        const chosenFac = facs.find((f) => f.facilityId === chosenId) || facs[0];
        setFacForm({ ...chosenFac });
        setTourForm((prev) => ({
          ...prev,
          facilityId: prev.facilityId || String(chosenFac.facilityId),
        }));

        const facTours = (res?.tournaments || []).filter((t) => t.facilityId === chosenId);
        if (facTours.length > 0) {
          setSelectedTourId((prev) =>
            prev && facTours.some((t) => t.tournamentId === prev)
              ? prev
              : facTours[0].tournamentId
          );
        } else {
          setSelectedTourId(null);
        }
      }

      const nextPitchEdits = {};
      (res?.pitches || []).forEach((p) => {
        nextPitchEdits[p.pitchId] = {
          pitchName: p.pitchName,
          capacityFormat: p.capacityFormat,
          surfaceType: p.surfaceType,
          isIndoor: Boolean(p.isIndoor),
          baseHourlyPrice: Number(p.baseHourlyPrice),
          isActive: Boolean(p.isActive),
          hasPrimeTime: Boolean(p.hasPrimeTime),
          primeStartTime: p.primeStartTime || '20:00',
          primeMultiplier: Number(p.primeMultiplier || 1.25),
        };
      });
      setPitchEdits(nextPitchEdits);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [currentUser?.userId]);

  const handleSelectFacility = (fid) => {
    setSelectedFacilityId(fid);
    const chosen = (data?.facilities || []).find((f) => f.facilityId === fid);
    if (chosen) {
      setFacForm({ ...chosen });
      setTourForm((prev) => ({ ...prev, facilityId: String(chosen.facilityId) }));
    }
    const facTours = (data?.tournaments || []).filter((t) => t.facilityId === fid);
    setSelectedTourId(facTours.length > 0 ? facTours[0].tournamentId : null);
  };

  const handleSaveFacility = async (e) => {
    e.preventDefault();
    if (!facForm) return;
    setSavingFac(true);
    try {
      await api.updateOwnerFacility(facForm.facilityId, {
        facilityName: facForm.facilityName,
        contactPhone: facForm.contactPhone,
        neighborhood: facForm.neighborhood,
        address: facForm.address,
        openingHours: facForm.openingHours,
        description: facForm.description,
        googleMapsUrl: facForm.googleMapsUrl,
        hasParking: Boolean(facForm.hasParking),
        hasShowers: Boolean(facForm.hasShowers),
        hasCafeteria: Boolean(facForm.hasCafeteria),
        hasEquipmentRental: Boolean(facForm.hasEquipmentRental),
        hasCameraSystem: Boolean(facForm.hasCameraSystem),
        hasLighting: Boolean(facForm.hasLighting),
        hasWifi: Boolean(facForm.hasWifi),
        hasShoeRental: Boolean(facForm.hasShoeRental),
        hasTribune: Boolean(facForm.hasTribune),
      });
      notify('success', 'Tesis bilgileri ve olanakları güncellendi.');
      await loadDashboard();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSavingFac(false);
    }
  };

  const handleSavePitch = async (pitchId) => {
    const draft = pitchEdits[pitchId];
    if (!draft) return;
    setSavingPitchId(pitchId);
    try {
      await api.updateOwnerPitch(pitchId, {
        pitchName: draft.pitchName,
        capacityFormat: draft.capacityFormat,
        surfaceType: draft.surfaceType,
        isIndoor: Boolean(draft.isIndoor),
        baseHourlyPrice: Number(draft.baseHourlyPrice),
        isActive: Boolean(draft.isActive),
        hasPrimeTime: Boolean(draft.hasPrimeTime),
        primeStartTime: draft.primeStartTime || '20:00',
        primeMultiplier: Number(draft.primeMultiplier || 1.25),
      });
      notify('success', 'Saha ayarları ve Prime Time tarifesi kaydedildi.');
      await loadDashboard();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSavingPitchId(null);
    }
  };

  const handleCreatePitch = async (e) => {
    e.preventDefault();
    if (!selectedFacilityId) return;
    setCreatingPitch(true);
    try {
      await api.createOwnerPitch(selectedFacilityId, {
        pitchName: newPitch.pitchName,
        capacityFormat: newPitch.capacityFormat,
        surfaceType: newPitch.surfaceType,
        isIndoor: Boolean(newPitch.isIndoor),
        baseHourlyPrice: Number(newPitch.baseHourlyPrice),
        isActive: Boolean(newPitch.isActive),
        hasPrimeTime: Boolean(newPitch.hasPrimeTime),
        primeStartTime: newPitch.primeStartTime || '20:00',
        primeMultiplier: Number(newPitch.primeMultiplier || 1.25),
      });
      notify('success', 'Yeni saha ve saatlik dilimleri eklendi.');
      setNewPitchOpen(false);
      setNewPitch({
        pitchName: '',
        capacityFormat: '7v7',
        surfaceType: 'FIFA_Pro_Artificial',
        isIndoor: false,
        baseHourlyPrice: 1800,
        isActive: true,
        hasPrimeTime: false,
        primeStartTime: '20:00',
        primeMultiplier: 1.25,
      });
      await loadDashboard();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setCreatingPitch(false);
    }
  };

  const handleCreateTournament = async (e) => {
    e.preventDefault();
    setCreatingTour(true);
    try {
      const created = await api.createTournament({
        facilityId: Number(tourForm.facilityId || selectedFacilityId),
        tournamentName: tourForm.tournamentName.trim(),
        formatType: tourForm.formatType,
        matchFormat: tourForm.matchFormat,
        maxTeams: Number(tourForm.maxTeams),
        minRosterSize: Number(tourForm.minRosterSize),
        maxRosterSize: Number(tourForm.maxRosterSize),
        entryFee: Number(tourForm.entryFee || 0),
        startDate: tourForm.startDate,
        endDate: tourForm.endDate,
      });
      notify('success', 'Yeni turnuva başarıyla oluşturuldu ve takım kayıtlarına açıldı.');
      setTourModalOpen(false);
      setTourForm((prev) => ({ ...prev, tournamentName: '' }));
      if (created?.tournamentId) {
        setSelectedTourId(created.tournamentId);
      }
      await loadDashboard();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setCreatingTour(false);
    }
  };

  const handleTournamentStatus = async (tournamentId, status) => {
    setBusyKey(`tour-${tournamentId}`);
    try {
      await api.updateTournamentStatus(tournamentId, status);
      notify('success', 'Turnuva durumu güncellendi.');
      await loadDashboard();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelReservation = async (reservationId) => {
    setBusyKey(`res-${reservationId}`);
    try {
      await api.cancelReservation(reservationId);
      notify('success', 'Rezervasyon iptal edildi ve saat dilimi yeniden açıldı.');
      await loadDashboard();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const openStartFixturesModal = (tour) => {
    const teamsForTour = (data?.tournamentTeams || []).filter(
      (t) => t.tournamentId === tour.tournamentId
    );
    const activePitchesForFac = (data?.pitches || []).filter(
      (p) => p.facilityId === tour.facilityId && p.isActive
    );
    const matchedPitch =
      activePitchesForFac.find((p) => p.capacityFormat === tour.matchFormat) ||
      activePitchesForFac[0];
    const pitchId = matchedPitch ? matchedPitch.pitchId : '';
    const sDate =
      tour.startDate && tour.startDate >= getDefaultDateString(0)
        ? tour.startDate
        : getDefaultDateString(1);

    setStartTourModal(tour);
    setFixtureStartDate(sDate);
    setFixtureDefaultPitchId(pitchId ? String(pitchId) : '');
    setFixtureDrafts(buildClientDraftPairings(teamsForTour, tour.formatType, pitchId, sDate));
  };

  const handleRegenerateDrafts = () => {
    if (!startTourModal) return;
    const teamsForTour = (data?.tournamentTeams || []).filter(
      (t) => t.tournamentId === startTourModal.tournamentId
    );
    setFixtureDrafts(
      buildClientDraftPairings(
        teamsForTour,
        startTourModal.formatType,
        fixtureDefaultPitchId,
        fixtureStartDate
      )
    );
  };

  const handleSubmitStartFixtures = async (e) => {
    e.preventDefault();
    if (!startTourModal) return;
    if (fixtureDrafts.length === 0) {
      notify('error', 'Fikstürde en az bir eşleşme bulunmalıdır.');
      return;
    }

    for (let i = 0; i < fixtureDrafts.length; i += 1) {
      const d = fixtureDrafts[i];
      if (!d.teamAId || !d.teamBId || d.teamAId === d.teamBId) {
        notify('error', `${i + 1}. maç satırında iki farklı takım seçilmelidir.`);
        return;
      }
      const hasCustomDateOrTime = Boolean(d.reservationDate || d.startTime);
      if (hasCustomDateOrTime && (!d.reservationDate || !d.startTime || !(d.pitchId || fixtureDefaultPitchId))) {
        notify('error', `${i + 1}. maç satırında özel saat tanımlamak için Saha, Tarih ve Saat birlikte seçilmelidir.`);
        return;
      }
    }

    setSubmittingFixtures(true);
    try {
      const res = await api.startTournamentFixtures(startTourModal.tournamentId, {
        autoGenerate: false,
        pitchId: fixtureDefaultPitchId ? Number(fixtureDefaultPitchId) : null,
        startDate: fixtureStartDate || null,
        fixtures: fixtureDrafts.map((d) => ({
          teamAId: Number(d.teamAId),
          teamBId: Number(d.teamBId),
          fixtureRound: Number(d.fixtureRound || 1),
          fixtureStage: (d.fixtureStage || '').trim() || `${d.fixtureRound || 1}. Hafta`,
          pitchId: d.pitchId ? Number(d.pitchId) : fixtureDefaultPitchId ? Number(fixtureDefaultPitchId) : null,
          reservationDate: d.reservationDate || null,
          startTime: d.startTime || null,
        })),
      });
      notify('success', res.message || 'Turnuva başlatıldı ve fikstür oluşturuldu.');
      setSelectedTourId(startTourModal.tournamentId);
      setStartTourModal(null);
      await loadDashboard();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSubmittingFixtures(false);
    }
  };

  const openAddSingleFixtureModal = (tour) => {
    const teamsForTour = (data?.tournamentTeams || []).filter(
      (t) => t.tournamentId === tour.tournamentId
    );
    const activePitchesForFac = (data?.pitches || []).filter(
      (p) => p.facilityId === tour.facilityId && p.isActive
    );
    const existingFixtures = (data?.fixtures || []).filter(
      (f) => f.tournamentId === tour.tournamentId
    );
    const nextRound =
      existingFixtures.length > 0
        ? Math.max(...existingFixtures.map((f) => Number(f.fixtureRound || 1))) + 1
        : 1;

    setAddFixtureModal(tour);
    setAddFixtureForm({
      teamAId: teamsForTour[0] ? String(teamsForTour[0].teamId) : '',
      teamBId: teamsForTour[1] ? String(teamsForTour[1].teamId) : '',
      fixtureRound: nextRound,
      fixtureStage: tour.formatType === 'Knockout' ? 'Final' : `${nextRound}. Tur`,
      pitchId: activePitchesForFac[0] ? String(activePitchesForFac[0].pitchId) : '',
      reservationDate: getDefaultDateString(5),
      startTime: '20:00',
    });
  };

  const handleCreateSingleFixture = async (e) => {
    e.preventDefault();
    if (!addFixtureModal) return;
    setAddingSingleFixture(true);
    try {
      const res = await api.createTournamentFixture(addFixtureModal.tournamentId, {
        teamAId: Number(addFixtureForm.teamAId),
        teamBId: Number(addFixtureForm.teamBId),
        fixtureRound: Number(addFixtureForm.fixtureRound || 1),
        fixtureStage: addFixtureForm.fixtureStage.trim(),
        pitchId: Number(addFixtureForm.pitchId),
        reservationDate: addFixtureForm.reservationDate,
        startTime: addFixtureForm.startTime,
      });
      notify('success', res.message || 'Yeni fikstür maçı takvime eklendi.');
      setSelectedTourId(addFixtureModal.tournamentId);
      setAddFixtureModal(null);
      await loadDashboard();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setAddingSingleFixture(false);
    }
  };

  const openEditFixtureModal = (fx) => {
    setEditFixtureModal(fx);
    setEditFixtureForm({
      teamAScore: fx.teamAScore !== null && fx.teamAScore !== undefined ? String(fx.teamAScore) : '0',
      teamBScore: fx.teamBScore !== null && fx.teamBScore !== undefined ? String(fx.teamBScore) : '0',
      completeMatch: fx.matchStatus === 'Completed' ? true : true,
      fixtureStage: fx.fixtureStage || '',
      pitchId: String(fx.pitchId),
      reservationDate: fx.reservationDate,
      startTime: fx.startTime,
    });
  };

  const handleSaveFixtureEdit = async (e) => {
    e.preventDefault();
    if (!editFixtureModal) return;
    setSavingFixtureEdit(true);
    try {
      const scheduleChanged =
        Number(editFixtureForm.pitchId) !== editFixtureModal.pitchId ||
        editFixtureForm.reservationDate !== editFixtureModal.reservationDate ||
        editFixtureForm.startTime !== editFixtureModal.startTime;

      const res = await api.updateTournamentFixture(
        editFixtureModal.tournamentId,
        editFixtureModal.matchId,
        {
          teamAScore:
            editFixtureForm.teamAScore === '' ? null : Number(editFixtureForm.teamAScore),
          teamBScore:
            editFixtureForm.teamBScore === '' ? null : Number(editFixtureForm.teamBScore),
          completeMatch: Boolean(editFixtureForm.completeMatch),
          fixtureStage: editFixtureForm.fixtureStage.trim(),
          pitchId: scheduleChanged ? Number(editFixtureForm.pitchId) : null,
          reservationDate: scheduleChanged ? editFixtureForm.reservationDate : null,
          startTime: scheduleChanged ? editFixtureForm.startTime : null,
        }
      );
      notify('success', res.message || 'Fikstür skoru ve puan durumu güncellendi.');
      setEditFixtureModal(null);
      await loadDashboard();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSavingFixtureEdit(false);
    }
  };

  const facilities = data?.facilities || [];
  const allPitches = data?.pitches || [];
  const allReservations = data?.reservations || [];
  const allTournaments = data?.tournaments || [];
  const allTourTeams = data?.tournamentTeams || [];
  const allFixtures = data?.fixtures || [];

  if (loading && !data) {
    return (
      <SectionCard
        title={t('Halı Saha Tesisi Yönetimi', 'Turf Facility Management')}
        subtitle={t(
          'Tesis bilgileriniz, rezervasyon takviminiz ve turnuva verileriniz yükleniyor...',
          'Loading your facility details, reservation calendar, and tournaments...'
        )}
        icon={<BuildingIcon size={18} />}
      >
        <div className="empty-state">{t('Veriler hazırlanıyor...', 'Preparing data...')}</div>
      </SectionCard>
    );
  }

  if (facilities.length === 0) {
    return (
      <SectionCard
        title={t('Tesis Yönetimi', 'Facility Management')}
        subtitle={t(
          'Halı saha sahibi hesabınıza atanmış tesisler burada listelenir.',
          'Facilities assigned to your owner account appear here.'
        )}
        icon={<BuildingIcon size={18} />}
      >
        <EmptyState
          icon={<BuildingIcon size={24} />}
          title={t('Hesabınıza atanmış bir halı saha tesisi bulunamadı', 'No facilities assigned to your account')}
          description={t(
            'Tesisinizin sahibi olarak atanması için sistem yöneticisi ile iletişime geçebilirsiniz.',
            'Please contact a system administrator to assign your venue.'
          )}
        />
      </SectionCard>
    );
  }

  const facilityPitches = allPitches.filter((p) => p.facilityId === selectedFacilityId);
  const activeFacilityPitches = facilityPitches.filter((p) => p.isActive);
  const facilityReservations = allReservations.filter((r) => r.facilityId === selectedFacilityId);
  const facilityTournaments = allTournaments.filter((t) => t.facilityId === selectedFacilityId);

  const activeUpcomingCount = facilityReservations.filter(
    (r) => !r.isPast && (r.status === 'Confirmed' || r.status === 'Pending')
  ).length;
  const totalRevenue = facilityReservations
    .filter((r) => r.status !== 'Cancelled')
    .reduce((acc, r) => acc + Number(r.totalPrice || 0), 0);

  const visibleReservations = facilityReservations.filter((r) => {
    if (resFilter === 'active') return !r.isPast && r.status !== 'Cancelled';
    if (resFilter === 'cancelled') return r.status === 'Cancelled';
    return true;
  });

  const activeTournament =
    facilityTournaments.find((t) => t.tournamentId === selectedTourId) ||
    facilityTournaments[0] ||
    null;
  const activeTourTeams = activeTournament
    ? allTourTeams.filter((tm) => tm.tournamentId === activeTournament.tournamentId)
    : [];
  const activeTourFixtures = activeTournament
    ? allFixtures.filter((fx) => fx.tournamentId === activeTournament.tournamentId)
    : [];

  return (
    <div>
      {facilities.length > 1 && (
        <SectionCard
          title={t('Yönetilen Halı Saha Tesisleri', 'Managed Turf Facilities')}
          subtitle={t(
            'İşlem yapmak istediğiniz halı saha tesisini seçin.',
            'Select the turf facility you want to manage.'
          )}
          icon={<BuildingIcon size={18} />}
        >
          <div className="my-matches-tabs">
            {facilities.map((f) => (
              <button
                key={f.facilityId}
                type="button"
                className={`btn btn-sm ${
                  selectedFacilityId === f.facilityId ? 'btn-primary' : 'btn-outline'
                }`}
                onClick={() => handleSelectFacility(f.facilityId)}
              >
                {f.facilityName} ({f.district})
              </button>
            ))}
          </div>
        </SectionCard>
      )}

      <div className="kpi-grid">
        <KpiCard
          label={t('Aktif Sahalar', 'Active Pitches')}
          value={`${activeFacilityPitches.length} / ${facilityPitches.length}`}
          meta={facForm?.facilityName || ''}
          icon={<PitchIcon size={20} />}
          tone="brand"
        />
        <KpiCard
          label={t('Gelecek Rezervasyon', 'Upcoming Bookings')}
          value={activeUpcomingCount}
          meta={t('Onaylı yaklaşan maçlar', 'Confirmed upcoming matches')}
          icon={<CalendarIcon size={20} />}
          tone="info"
        />
        <KpiCard
          label={t('Toplam Rezervasyon Cirosu', 'Total Booking Revenue')}
          value={`${totalRevenue.toLocaleString(isEn ? 'en-US' : 'tr-TR')} ₺`}
          meta={t('İptaller hariç tüm maçlar', 'All non-cancelled bookings')}
          icon={<WalletIcon size={20} />}
          tone="warning"
        />
        <KpiCard
          label={t('Tesis Turnuvaları', 'Venue Tournaments')}
          value={facilityTournaments.length}
          meta={t('Kurulan ve süren turnuvalar', 'Created & active tournaments')}
          icon={<TrophyIcon size={20} />}
          tone="purple"
        />
      </div>

      {/* SECTION A: RESERVATIONS (owner-reservations) */}
      {activeSection === 'owner-reservations' && (
        <SectionCard
          title={`${facForm?.facilityName || t('Tesis', 'Facility')} — ${t('Rezervasyon Takvimi', 'Reservation Calendar')}`}
          subtitle={t(
            'Tesisinize gelen tüm rezervasyonları, ödeme tutarlarını ve organizatör iletişim bilgilerini yönetin.',
            'Manage incoming reservations, payment totals, and match organizer contact details.'
          )}
          icon={<CalendarIcon size={18} />}
          actions={
            <div className="my-matches-tabs">
              <button
                type="button"
                className={`btn btn-sm ${resFilter === 'active' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setResFilter('active')}
              >
                {t('Aktif', 'Active')} ({activeUpcomingCount})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${resFilter === 'all' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setResFilter('all')}
              >
                {t('Tümü', 'All')} ({facilityReservations.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${resFilter === 'cancelled' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setResFilter('cancelled')}
              >
                {t('İptaller', 'Cancelled')}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={loadDashboard}
                disabled={loading}
              >
                <RefreshIcon size={14} />
              </button>
            </div>
          }
        >
          {visibleReservations.length === 0 ? (
            <EmptyState
              icon={<CalendarIcon size={22} />}
              title={t('Bu filtrede rezervasyon bulunmuyor', 'No reservations in this filter')}
              description={t(
                'Yeni rezervasyonlar yapıldığında tarih, saat ve kaptan iletişim bilgileri burada görünecektir.',
                'New bookings will appear here with date, slot, and captain contact info.'
              )}
            />
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t('Tarih / Saat', 'Date / Time')}</th>
                    <th>{t('Saha', 'Pitch')}</th>
                    <th>{t('Maç / Tür', 'Match / Type')}</th>
                    <th>{t('Organizatör İletişim', 'Organizer Contact')}</th>
                    <th className="text-right">{t('Ücret', 'Price')}</th>
                    <th>{t('Durum', 'Status')}</th>
                    <th className="text-right">{t('İşlem', 'Action')}</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleReservations.map((r) => (
                    <tr key={r.reservationId}>
                      <td className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                        <div>
                          <strong>{r.reservationDate}</strong>
                        </div>
                        <div className="section-subtitle">
                          {r.startTime} – {r.endTime}
                        </div>
                      </td>
                      <td>
                        <strong>{r.pitchName}</strong>
                        <div className="section-subtitle">{r.capacityFormat}</div>
                      </td>
                      <td>
                        <div>
                          {r.teamAName && r.teamBName
                            ? `${r.teamAName} vs ${r.teamBName}`
                            : `${t('Rezervasyon', 'Reservation')} #${r.reservationId}`}
                        </div>
                        {r.reservationType === 'Tournament_Fixture' && (
                          <Badge variant="purple">{t('Turnuva Fikstürü', 'Tournament Fixture')}</Badge>
                        )}
                      </td>
                      <td>
                        <div>
                          <strong>{r.organizerName}</strong>{' '}
                          <span className="username-handle">@{r.organizerUsername}</span>
                        </div>
                        <div className="section-subtitle tabular-nums">{r.organizerPhone}</div>
                      </td>
                      <td className="text-right tabular-nums">
                        <strong>{Number(r.totalPrice).toFixed(0)} ₺</strong>
                      </td>
                      <td>{getResStatusBadge(r.status, isEn)}</td>
                      <td className="text-right">
                        {!r.isPast && (r.status === 'Confirmed' || r.status === 'Pending') ? (
                          <button
                            type="button"
                            className="btn btn-danger-ghost btn-sm"
                            disabled={busyKey === `res-${r.reservationId}`}
                            onClick={() => handleCancelReservation(r.reservationId)}
                          >
                            <TrashIcon size={13} />
                            <span>{t('İptal Et', 'Cancel')}</span>
                          </button>
                        ) : (
                          <span className="section-subtitle">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {/* SECTION B: FACILITY & PITCHES (owner-facility) */}
      {activeSection === 'owner-facility' && (
        <>
          {facForm && (
            <SectionCard
              title={`${facForm.facilityName} — ${t('Tesis Bilgileri & Olanaklar', 'Facility Details & Amenities')}`}
              subtitle={t(
                'İletişim bilgileri, çalışma saatleri ve tesis olanaklarınız halı sahalar vitrininde anında güncellenir.',
                'Contact details, opening hours, and amenities update immediately in the public directory.'
              )}
              icon={<BuildingIcon size={18} />}
              actions={
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={loadDashboard}
                  disabled={loading}
                >
                  <RefreshIcon size={14} />
                  <span>{t('Yenile', 'Refresh')}</span>
                </button>
              }
            >
              <form onSubmit={handleSaveFacility} className="stack-form">
                <div className="form-grid">
                  <div className="field-group col-6">
                    <label htmlFor="own-fac-name" className="field-label">
                      {t('Tesis Adı', 'Facility Name')}
                    </label>
                    <input
                      id="own-fac-name"
                      type="text"
                      className="input"
                      required
                      value={facForm.facilityName || ''}
                      onChange={(e) =>
                        setFacForm((prev) => ({ ...prev, facilityName: e.target.value }))
                      }
                    />
                  </div>

                  <div className="field-group col-3">
                    <label htmlFor="own-fac-phone" className="field-label">
                      {t('İletişim Telefonu', 'Contact Phone')}
                    </label>
                    <input
                      id="own-fac-phone"
                      type="text"
                      className="input tabular-nums"
                      required
                      value={facForm.contactPhone || ''}
                      onChange={(e) =>
                        setFacForm((prev) => ({ ...prev, contactPhone: e.target.value }))
                      }
                    />
                  </div>

                  <div className="field-group col-3">
                    <label htmlFor="own-fac-hours" className="field-label">
                      {t('Çalışma Saatleri', 'Opening Hours')}
                    </label>
                    <input
                      id="own-fac-hours"
                      type="text"
                      className="input tabular-nums"
                      value={facForm.openingHours || ''}
                      onChange={(e) =>
                        setFacForm((prev) => ({ ...prev, openingHours: e.target.value }))
                      }
                    />
                  </div>

                  <div className="field-group col-4">
                    <label htmlFor="own-fac-neigh" className="field-label">
                      {t('Mahalle', 'Neighborhood')}
                    </label>
                    <input
                      id="own-fac-neigh"
                      type="text"
                      className="input"
                      value={facForm.neighborhood || ''}
                      onChange={(e) =>
                        setFacForm((prev) => ({ ...prev, neighborhood: e.target.value }))
                      }
                    />
                  </div>

                  <div className="field-group col-8">
                    <label htmlFor="own-fac-addr" className="field-label">
                      {t('Açık Adres', 'Street Address')}
                    </label>
                    <input
                      id="own-fac-addr"
                      type="text"
                      className="input"
                      required
                      value={facForm.address || ''}
                      onChange={(e) =>
                        setFacForm((prev) => ({ ...prev, address: e.target.value }))
                      }
                    />
                  </div>

                  <div className="field-group col-12">
                    <label htmlFor="own-fac-maps" className="field-label">
                      <MapPinIcon size={12} style={{ marginRight: '4px', verticalAlign: '-2px' }} />
                      {t('Google Haritalar Bağlantısı', 'Google Maps URL')}
                    </label>
                    <input
                      id="own-fac-maps"
                      type="url"
                      className="input"
                      placeholder="https://maps.google.com/..."
                      value={facForm.googleMapsUrl || ''}
                      onChange={(e) =>
                        setFacForm((prev) => ({ ...prev, googleMapsUrl: e.target.value }))
                      }
                    />
                  </div>

                  <div className="field-group col-12">
                    <label htmlFor="own-fac-desc" className="field-label">
                      {t('Tesis Açıklaması', 'Facility Description')}
                    </label>
                    <textarea
                      id="own-fac-desc"
                      rows={2}
                      className="input"
                      style={{ height: 'auto', paddingTop: '8px', paddingBottom: '8px' }}
                      value={facForm.description || ''}
                      onChange={(e) =>
                        setFacForm((prev) => ({ ...prev, description: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div>
                  <span className="field-label" style={{ display: 'block', marginBottom: '8px' }}>
                    {t('Tesis Olanakları', 'Facility Amenities')}
                  </span>
                  <div className="owner-amenities-grid">
                    {amenityFlags.map((flag) => (
                      <label key={flag.key} className="owner-amenity-toggle">
                        <input
                          type="checkbox"
                          checked={Boolean(facForm[flag.key])}
                          onChange={(e) =>
                            setFacForm((prev) => ({ ...prev, [flag.key]: e.target.checked }))
                          }
                        />
                        <span>{flag.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="owner-save-row">
                  <button type="submit" className="btn btn-primary" disabled={savingFac}>
                    <CheckCircleIcon size={15} />
                    <span>
                      {savingFac
                        ? t('Kaydediliyor...', 'Saving...')
                        : t('Tesis Bilgilerini Kaydet', 'Save Facility Details')}
                    </span>
                  </button>
                </div>
              </form>
            </SectionCard>
          )}

          <SectionCard
            title={`${t('Sahalar & Saatlik Ücretler', 'Pitches & Hourly Pricing')} (${facilityPitches.length})`}
            subtitle={t(
              'Mevcut sahalarınızın formatını, ücretini veya aktifliğini düzenleyin ya da yeni saha ekleyin.',
              'Edit pitch format, hourly rate, prime-time rules, or add a new pitch.'
            )}
            icon={<PitchIcon size={18} />}
            actions={
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setNewPitchOpen((prev) => !prev)}
              >
                <PitchIcon size={14} />
                <span>{newPitchOpen ? t('Vazgeç', 'Cancel') : t('+ Yeni Saha Ekle', '+ Add Pitch')}</span>
              </button>
            }
          >
            {newPitchOpen && (
              <form onSubmit={handleCreatePitch} className="owner-new-pitch-box">
                <div className="form-grid">
                  <div className="field-group col-4">
                    <label htmlFor="new-pitch-name" className="field-label">
                      {t('Saha Adı', 'Pitch Name')}
                    </label>
                    <input
                      id="new-pitch-name"
                      type="text"
                      className="input"
                      required
                      placeholder={t('Örn. Saha 3 (Kapalı)', 'e.g. Pitch 3 (Indoor)')}
                      value={newPitch.pitchName}
                      onChange={(e) => setNewPitch((p) => ({ ...p, pitchName: e.target.value }))}
                    />
                  </div>
                  <div className="field-group col-2">
                    <label htmlFor="new-pitch-fmt" className="field-label">
                      Format
                    </label>
                    <select
                      id="new-pitch-fmt"
                      className="select"
                      value={newPitch.capacityFormat}
                      onChange={(e) =>
                        setNewPitch((p) => ({ ...p, capacityFormat: e.target.value }))
                      }
                    >
                      <option value="6v6">6v6</option>
                      <option value="7v7">7v7</option>
                      <option value="8v8">8v8</option>
                    </select>
                  </div>
                  <div className="field-group col-3">
                    <label htmlFor="new-pitch-surface" className="field-label">
                      {t('Zemin Tipi', 'Surface Type')}
                    </label>
                    <select
                      id="new-pitch-surface"
                      className="select"
                      value={newPitch.surfaceType}
                      onChange={(e) =>
                        setNewPitch((p) => ({ ...p, surfaceType: e.target.value }))
                      }
                    >
                      <option value="FIFA_Pro_Artificial">{t('FIFA Pro Suni Çim', 'FIFA Pro Artificial Turf')}</option>
                      <option value="Hybrid_Turf">{t('Hibrit Çim', 'Hybrid Turf')}</option>
                      <option value="Granule_Turf">{t('Granüllü Çim', 'Granule Turf')}</option>
                    </select>
                  </div>
                  <div className="field-group col-3">
                    <label htmlFor="new-pitch-price" className="field-label">
                      {t('Saatlik Taban Ücret (₺)', 'Base Hourly Price (₺)')}
                    </label>
                    <input
                      id="new-pitch-price"
                      type="number"
                      min={100}
                      max={50000}
                      step={50}
                      className="input tabular-nums"
                      required
                      value={newPitch.baseHourlyPrice}
                      onChange={(e) =>
                        setNewPitch((p) => ({ ...p, baseHourlyPrice: e.target.value }))
                      }
                    />
                  </div>
                </div>
                <div className="owner-prime-config-row">
                  <label className="owner-amenity-toggle">
                    <input
                      type="checkbox"
                      checked={Boolean(newPitch.hasPrimeTime)}
                      onChange={(e) =>
                        setNewPitch((p) => ({ ...p, hasPrimeTime: e.target.checked }))
                      }
                    />
                    <span>{t('Prime Time (Akşam Tarifesi)', 'Prime Time (Evening Pricing)')}</span>
                  </label>
                  {newPitch.hasPrimeTime ? (
                    <div className="owner-prime-fields">
                      <label className="owner-prime-field">
                        <span>{t('Başlangıç', 'Starts At')}</span>
                        <select
                          className="select select-sm tabular-nums"
                          value={newPitch.primeStartTime}
                          onChange={(e) =>
                            setNewPitch((p) => ({ ...p, primeStartTime: e.target.value }))
                          }
                        >
                          {HOUR_SLOTS.map((hr) => (
                            <option key={hr} value={hr}>
                              {t(`${hr} ve sonrası`, `${hr} & later`)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="owner-prime-field">
                        <span>{t('Artış', 'Uplift')}</span>
                        <select
                          className="select select-sm tabular-nums"
                          value={String(newPitch.primeMultiplier)}
                          onChange={(e) =>
                            setNewPitch((p) => ({ ...p, primeMultiplier: Number(e.target.value) }))
                          }
                        >
                          {getPrimeMultiplierOptions(newPitch.primeMultiplier).map((opt) => (
                            <option key={opt.value} value={String(opt.value)}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <span className="owner-prime-preview-chip tabular-nums">
                        Prime:{' '}
                        {Math.round(
                          Number(newPitch.baseHourlyPrice || 0) *
                            Number(newPitch.primeMultiplier || 1.25)
                        )}{' '}
                        ₺
                      </span>
                    </div>
                  ) : (
                    <span className="section-subtitle">
                      {t(
                        `Kapalı — tüm saatler standart ücretle (${Number(newPitch.baseHourlyPrice || 0)} ₺) açılır.`,
                        `Off — all hours use the flat base rate (${Number(newPitch.baseHourlyPrice || 0)} ₺).`
                      )}
                    </span>
                  )}
                </div>
                <div className="owner-save-row" style={{ marginTop: '10px' }}>
                  <label className="owner-amenity-toggle">
                    <input
                      type="checkbox"
                      checked={newPitch.isIndoor}
                      onChange={(e) => setNewPitch((p) => ({ ...p, isIndoor: e.target.checked }))}
                    />
                    <span>{t('Kapalı / Çadırlı Saha', 'Indoor / Covered Pitch')}</span>
                  </label>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={creatingPitch}>
                    <CheckCircleIcon size={14} />
                    <span>
                      {creatingPitch
                        ? t('Oluşturuluyor...', 'Creating...')
                        : t('Sahayı ve Saatleri Oluştur', 'Create Pitch & Schedule')}
                    </span>
                  </button>
                </div>
              </form>
            )}

            <div className="owner-pitches-grid">
              {facilityPitches.map((p) => {
                const draft = pitchEdits[p.pitchId] || p;
                return (
                  <div key={p.pitchId} className="owner-pitch-card">
                    <div className="owner-pitch-head">
                      <strong>{p.pitchName}</strong>
                      <Badge variant={draft.isActive ? 'brand' : 'neutral'}>
                        {draft.isActive ? t('Aktif', 'Active') : t('Bakımda', 'Maintenance')}
                      </Badge>
                    </div>
                    <div className="form-grid" style={{ marginTop: '10px' }}>
                      <div className="field-group col-6">
                        <label className="field-label">{t('Saha Adı', 'Pitch Name')}</label>
                        <input
                          type="text"
                          className="input input-sm"
                          value={draft.pitchName}
                          onChange={(e) =>
                            setPitchEdits((prev) => ({
                              ...prev,
                              [p.pitchId]: { ...draft, pitchName: e.target.value },
                            }))
                          }
                        />
                      </div>
                      <div className="field-group col-3">
                        <label className="field-label">Format</label>
                        <select
                          className="select select-sm"
                          value={draft.capacityFormat}
                          onChange={(e) =>
                            setPitchEdits((prev) => ({
                              ...prev,
                              [p.pitchId]: { ...draft, capacityFormat: e.target.value },
                            }))
                          }
                        >
                          <option value="6v6">6v6</option>
                          <option value="7v7">7v7</option>
                          <option value="8v8">8v8</option>
                        </select>
                      </div>
                      <div className="field-group col-3">
                        <label className="field-label">{t('Ücret (₺)', 'Rate (₺)')}</label>
                        <input
                          type="number"
                          min={100}
                          max={50000}
                          step={50}
                          className="input input-sm tabular-nums"
                          value={draft.baseHourlyPrice}
                          onChange={(e) =>
                            setPitchEdits((prev) => ({
                              ...prev,
                              [p.pitchId]: { ...draft, baseHourlyPrice: e.target.value },
                            }))
                          }
                        />
                      </div>
                    </div>
                    <div className="owner-prime-config-row">
                      <label className="owner-amenity-toggle">
                        <input
                          type="checkbox"
                          checked={Boolean(draft.hasPrimeTime)}
                          onChange={(e) =>
                            setPitchEdits((prev) => ({
                              ...prev,
                              [p.pitchId]: { ...draft, hasPrimeTime: e.target.checked },
                            }))
                          }
                        />
                        <span>Prime Time</span>
                      </label>
                      {draft.hasPrimeTime ? (
                        <div className="owner-prime-fields">
                          <label className="owner-prime-field">
                            <span>{t('Başlangıç', 'From')}</span>
                            <select
                              className="select select-sm tabular-nums"
                              value={draft.primeStartTime || '20:00'}
                              onChange={(e) =>
                                setPitchEdits((prev) => ({
                                  ...prev,
                                  [p.pitchId]: { ...draft, primeStartTime: e.target.value },
                                }))
                              }
                            >
                              {HOUR_SLOTS.map((hr) => (
                                <option key={hr} value={hr}>
                                  {t(`${hr} ve sonrası`, `${hr} & later`)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="owner-prime-field">
                            <span>{t('Artış', 'Uplift')}</span>
                            <select
                              className="select select-sm tabular-nums"
                              value={String(draft.primeMultiplier || 1.25)}
                              onChange={(e) =>
                                setPitchEdits((prev) => ({
                                  ...prev,
                                  [p.pitchId]: {
                                    ...draft,
                                    primeMultiplier: Number(e.target.value),
                                  },
                                }))
                              }
                            >
                              {getPrimeMultiplierOptions(draft.primeMultiplier).map((opt) => (
                                <option key={opt.value} value={String(opt.value)}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <span className="owner-prime-preview-chip tabular-nums">
                            {Math.round(
                              Number(draft.baseHourlyPrice || 0) *
                                Number(draft.primeMultiplier || 1.25)
                            )}{' '}
                            ₺
                          </span>
                        </div>
                      ) : (
                        <span className="section-subtitle">{t('Kapalı (tek tarife)', 'Off (flat rate)')}</span>
                      )}
                    </div>
                    <div className="owner-pitch-footer">
                      <div className="owner-pitch-flags">
                        <label className="owner-amenity-toggle">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.isIndoor)}
                            onChange={(e) =>
                              setPitchEdits((prev) => ({
                                ...prev,
                                [p.pitchId]: { ...draft, isIndoor: e.target.checked },
                              }))
                            }
                          />
                          <span>{t('Kapalı', 'Indoor')}</span>
                        </label>
                        <label className="owner-amenity-toggle">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.isActive)}
                            onChange={(e) =>
                              setPitchEdits((prev) => ({
                                ...prev,
                                [p.pitchId]: { ...draft, isActive: e.target.checked },
                              }))
                            }
                          />
                          <span>{t('Aktif (Rezerve Edilebilir)', 'Active (Bookable)')}</span>
                        </label>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={savingPitchId === p.pitchId}
                        onClick={() => handleSavePitch(p.pitchId)}
                      >
                        {savingPitchId === p.pitchId ? t('Kaydediliyor...', 'Saving...') : t('Kaydet', 'Save')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        </>
      )}

      {/* SECTION C: TOURNAMENTS & FIXTURES (owner-tournaments) */}
      {activeSection === 'owner-tournaments' && (
        <>
          <SectionCard
            title={`${t('Tesis Turnuvaları', 'Venue Tournaments')} (${facilityTournaments.length})`}
            subtitle={t(
              'Turnuva oluşturun, kayıtlı takımlarla fikstürü başlatın ve maç sonuçlarını işleyin.',
              'Create tournaments, generate fixtures for registered clubs, and record match results.'
            )}
            icon={<TrophyIcon size={18} />}
            actions={
              <div className="section-actions">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={loadDashboard}
                  disabled={loading}
                >
                  <RefreshIcon size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setTourModalOpen(true)}
                >
                  <TrophyIcon size={14} />
                  <span>{t('+ Yeni Turnuva Kur', '+ New Tournament')}</span>
                </button>
              </div>
            }
          >
            {facilityTournaments.length === 0 ? (
              <EmptyState
                icon={<TrophyIcon size={22} />}
                title={t('Bu tesiste henüz turnuva oluşturulmadı', 'No tournaments at this venue yet')}
                description={t(
                  '"+ Yeni Turnuva Kur" butonuna basarak takım kayıtlarına açık ilk turnuvanızı başlatabilirsiniz.',
                  'Click "+ New Tournament" to launch your first tournament.'
                )}
                actionLabel={t('+ Yeni Turnuva Kur', '+ New Tournament')}
                onAction={() => setTourModalOpen(true)}
              />
            ) : (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('Turnuva Adı', 'Tournament')}</th>
                      <th>Format</th>
                      <th>{t('Tarih Aralığı', 'Dates')}</th>
                      <th className="text-right">{t('Katılım', 'Entry')}</th>
                      <th className="text-right">{t('Takım', 'Teams')}</th>
                      <th>{t('Durum', 'Status')}</th>
                      <th className="text-right">{t('Fikstür & Yönetim', 'Fixtures & Control')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facilityTournaments.map((tour) => {
                      const tourFixCount = allFixtures.filter(
                        (f) => f.tournamentId === tour.tournamentId
                      ).length;
                      const isSelected = activeTournament?.tournamentId === tour.tournamentId;
                      return (
                        <tr
                          key={tour.tournamentId}
                          className={isSelected ? 'owner-tour-row-active' : ''}
                        >
                          <td>
                            <button
                              type="button"
                              className="owner-tour-select-btn"
                              onClick={() => setSelectedTourId(tour.tournamentId)}
                            >
                              <strong>{tour.tournamentName}</strong>
                            </button>
                          </td>
                          <td>
                            {tour.matchFormat} • {tour.formatType.replace('_', ' / ')}
                          </td>
                          <td className="tabular-nums">
                            {tour.startDate} – {tour.endDate}
                          </td>
                          <td className="text-right tabular-nums">
                            {Number(tour.entryFee).toFixed(0)} ₺
                          </td>
                          <td className="text-right tabular-nums">
                            <Badge variant={tour.registeredTeams >= 2 ? 'brand' : 'neutral'}>
                              {tour.registeredTeams} / {tour.maxTeams}
                            </Badge>
                          </td>
                          <td>
                            <select
                              aria-label={`${tour.tournamentName} status`}
                              className="select select-sm"
                              disabled={busyKey === `tour-${tour.tournamentId}`}
                              value={tour.status}
                              onChange={(e) => handleTournamentStatus(tour.tournamentId, e.target.value)}
                            >
                              {Object.entries(tourStatusLabels).map(([k, lbl]) => (
                                <option key={k} value={k}>
                                  {lbl}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="text-right">
                            <div className="owner-row-actions">
                              {tourFixCount === 0 && tour.status !== 'Completed' && tour.status !== 'Cancelled' ? (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  disabled={tour.registeredTeams < 2}
                                  title={
                                    tour.registeredTeams < 2
                                      ? t('Fikstür için en az 2 kayıtlı takım gereklidir', 'At least 2 registered teams are required')
                                      : t('Turnuvayı başlat ve fikstür eşleşmelerini belirle', 'Start tournament & define fixture schedule')
                                  }
                                  onClick={() => openStartFixturesModal(tour)}
                                >
                                  <CalendarIcon size={13} />
                                  <span>{t('Turnuvayı Başlat & Fikstür', 'Start & Set Fixtures')}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  onClick={() => setSelectedTourId(tour.tournamentId)}
                                >
                                  <span>
                                    {t('Fikstürler', 'Fixtures')} ({tourFixCount})
                                  </span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {activeTournament && (
            <SectionCard
              title={`${activeTournament.tournamentName} — ${t('Fikstür Takvimi & Skorlar', 'Fixture Schedule & Scores')}`}
              subtitle={t(
                'Oluşturulan fikstür maçlarını inceleyin, sonraki turları ekleyin ve biten maçların skorunu girerek puan durumunu güncelleyin.',
                'Inspect scheduled fixtures, add knockout rounds, and enter final scores to update standings.'
              )}
              icon={<CalendarIcon size={18} />}
              actions={
                <div className="section-actions">
                  {getTourStatusBadge(activeTournament.status, isEn)}
                  {activeTourFixtures.length === 0 &&
                  activeTourTeams.length >= 2 &&
                  activeTournament.status !== 'Completed' &&
                  activeTournament.status !== 'Cancelled' ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openStartFixturesModal(activeTournament)}
                    >
                      <CalendarIcon size={14} />
                      <span>{t('Turnuvayı Başlat & Fikstür Belirle', 'Start & Generate Fixtures')}</span>
                    </button>
                  ) : null}
                  {activeTourTeams.length >= 2 &&
                    activeTournament.status !== 'Completed' &&
                    activeTournament.status !== 'Cancelled' && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => openAddSingleFixtureModal(activeTournament)}
                      >
                        <PlusIcon size={14} />
                        <span>{t('+ Yeni Tur / Maç Ekle', '+ Add Round / Match')}</span>
                      </button>
                    )}
                </div>
              }
            >
              {activeTourTeams.length > 0 && (
                <div className="tour-teams-strip">
                  <span className="field-label" style={{ marginRight: '8px' }}>
                    {t('Kayıtlı Takımlar', 'Registered Teams')} ({activeTourTeams.length}):
                  </span>
                  {activeTourTeams.map((tm) => (
                    <Badge key={tm.teamId} variant="neutral">
                      [{tm.abbreviation}] {tm.teamName}
                      {tm.groupCode ? ` • ${tm.groupCode}` : ''}
                    </Badge>
                  ))}
                </div>
              )}

              {activeTourFixtures.length === 0 ? (
                <EmptyState
                  icon={<CalendarIcon size={22} />}
                  title={t('Henüz fikstür oluşturulmadı', 'No fixtures scheduled yet')}
                  description={
                    activeTourTeams.length < 2
                      ? t(
                          'Kayıtlı takım sayısı en az 2 olduğunda "Turnuvayı Başlat & Fikstür Belirle" butonu ile tüm maçları takvime yerleştirebilirsiniz.',
                          'Once at least 2 teams are registered, click "Start & Generate Fixtures" to schedule all matches.'
                        )
                      : t(
                          '"Turnuvayı Başlat & Fikstür Belirle" butonuyla otomatik veya özel fikstür eşleşmelerini sahalara atayabilirsiniz.',
                          'Click "Start & Generate Fixtures" to assign automatic or custom pairings to your pitches.'
                        )
                  }
                  actionLabel={
                    activeTourTeams.length >= 2
                      ? t('Turnuvayı Başlat & Fikstür Belirle', 'Start & Generate Fixtures')
                      : undefined
                  }
                  onAction={
                    activeTourTeams.length >= 2
                      ? () => openStartFixturesModal(activeTournament)
                      : undefined
                  }
                />
              ) : (
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('Tur / Aşama', 'Stage / Round')}</th>
                        <th>{t('Tarih & Saat', 'Date & Time')}</th>
                        <th>{t('Saha', 'Pitch')}</th>
                        <th>{t('Eşleşme', 'Matchup')}</th>
                        <th className="text-center">{t('Skor', 'Score')}</th>
                        <th>{t('Durum', 'Status')}</th>
                        <th className="text-right">{t('Skor & Saat Yönetimi', 'Score & Schedule')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeTourFixtures.map((fx) => (
                        <tr key={fx.matchId}>
                          <td>
                            <Badge variant="info">{fx.fixtureStage}</Badge>
                          </td>
                          <td className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                            <strong>{fx.reservationDate}</strong>
                            <div className="section-subtitle">
                              {fx.startTime} – {fx.endTime}
                            </div>
                          </td>
                          <td>{fx.pitchName}</td>
                          <td>
                            <strong>{fx.teamAName}</strong>{' '}
                            <span className="fixture-vs-pill">VS</span>{' '}
                            <strong>{fx.teamBName}</strong>
                          </td>
                          <td className="text-center tabular-nums">
                            {fx.teamAScore !== null && fx.teamBScore !== null ? (
                              <span className="fixture-score-pill">
                                {fx.teamAScore} - {fx.teamBScore}
                              </span>
                            ) : (
                              <span className="section-subtitle">—</span>
                            )}
                          </td>
                          <td>
                            <Badge variant={fx.matchStatus === 'Completed' ? 'brand' : 'warning'}>
                              {fx.matchStatus === 'Completed'
                                ? t('Tamamlandı', 'Completed')
                                : t('Planlandı', 'Scheduled')}
                            </Badge>
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => openEditFixtureModal(fx)}
                            >
                              <span>
                                {fx.matchStatus === 'Completed'
                                  ? t('Skoru Düzenle', 'Edit Score')
                                  : t('Skor Gir / Saat', 'Enter Score / Slot')}
                              </span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
          )}
        </>
      )}

      {/* Modal 1: Create Tournament */}
      {tourModalOpen && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('Yeni Turnuva Kur', 'Create Tournament')}
          onClick={() => setTourModalOpen(false)}
        >
          <div className="booking-modal" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">{t('Yeni Turnuva Kur', 'Create New Tournament')}</h3>
                <span className="section-subtitle">
                  {facForm?.facilityName || t('Halı Saha Tesisi', 'Turf Facility')} —{' '}
                  {t('turnuva oluşturun.', 'launch a venue tournament.')}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setTourModalOpen(false)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTournament} className="stack-form">
              <div className="field-group">
                <label htmlFor="own-tour-name" className="field-label">
                  {t('Turnuva Adı', 'Tournament Name')}
                </label>
                <input
                  id="own-tour-name"
                  type="text"
                  className="input"
                  required
                  placeholder={t('Örn. Bench Cafe Kış Kupası 2026', 'e.g. Bench Cafe Winter Cup 2026')}
                  value={tourForm.tournamentName}
                  onChange={(e) =>
                    setTourForm((prev) => ({ ...prev, tournamentName: e.target.value }))
                  }
                />
              </div>

              <div className="field-group">
                <label htmlFor="own-tour-fac" className="field-label">
                  {t('Ev Sahibi Tesis', 'Host Facility')}
                </label>
                <select
                  id="own-tour-fac"
                  className="select"
                  value={tourForm.facilityId || String(selectedFacilityId || '')}
                  onChange={(e) =>
                    setTourForm((prev) => ({ ...prev, facilityId: e.target.value }))
                  }
                >
                  {facilities.map((f) => (
                    <option key={f.facilityId} value={f.facilityId}>
                      {f.facilityName} ({f.district})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-grid-3">
                <div className="field-group">
                  <label htmlFor="own-tour-format" className="field-label">
                    {t('Turnuva Tipi', 'Format Type')}
                  </label>
                  <select
                    id="own-tour-format"
                    className="select"
                    value={tourForm.formatType}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, formatType: e.target.value }))
                    }
                  >
                    <option value="Group_Knockout">{t('Grup + Eleme', 'Group + Knockout')}</option>
                    <option value="Knockout">{t('Tek Eleme', 'Single Knockout')}</option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="own-tour-matchfmt" className="field-label">
                    {t('Saha Formatı', 'Pitch Format')}
                  </label>
                  <select
                    id="own-tour-matchfmt"
                    className="select"
                    value={tourForm.matchFormat}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, matchFormat: e.target.value }))
                    }
                  >
                    <option value="6v6">6v6</option>
                    <option value="7v7">7v7</option>
                    <option value="8v8">8v8</option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="own-tour-teams" className="field-label">
                    {t('Takım Sayısı', 'Max Teams')}
                  </label>
                  <select
                    id="own-tour-teams"
                    className="select"
                    value={tourForm.maxTeams}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, maxTeams: Number(e.target.value) }))
                    }
                  >
                    <option value={4}>4 {t('Takım', 'Teams')}</option>
                    <option value={8}>8 {t('Takım', 'Teams')}</option>
                    <option value={16}>16 {t('Takım', 'Teams')}</option>
                    <option value={32}>32 {t('Takım', 'Teams')}</option>
                  </select>
                </div>
              </div>

              <div className="form-grid-3">
                <div className="field-group">
                  <label htmlFor="own-tour-fee" className="field-label">
                    {t('Katılım Ücreti (₺)', 'Entry Fee (₺)')}
                  </label>
                  <input
                    id="own-tour-fee"
                    type="number"
                    min={0}
                    step={50}
                    className="input tabular-nums"
                    value={tourForm.entryFee}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, entryFee: e.target.value }))
                    }
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="own-tour-start" className="field-label">
                    {t('Başlangıç Tarihi', 'Start Date')}
                  </label>
                  <input
                    id="own-tour-start"
                    type="date"
                    className="input tabular-nums"
                    required
                    value={tourForm.startDate}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, startDate: e.target.value }))
                    }
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="own-tour-end" className="field-label">
                    {t('Bitiş Tarihi', 'End Date')}
                  </label>
                  <input
                    id="own-tour-end"
                    type="date"
                    className="input tabular-nums"
                    required
                    value={tourForm.endDate}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, endDate: e.target.value }))
                    }
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-full" disabled={creatingTour}>
                <TrophyIcon size={16} />
                <span>
                  {creatingTour ? t('Oluşturuluyor...', 'Creating...') : t('Turnuvayı Yayınla', 'Publish Tournament')}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Start Tournament & Define Fixtures */}
      {startTourModal && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('Turnuvayı Başlat ve Fikstürleri Belirle', 'Start Tournament & Set Fixtures')}
          onClick={() => setStartTourModal(null)}
        >
          <div className="booking-modal booking-modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">
                  {t('Turnuvayı Başlat & Fikstürleri Belirle', 'Start Tournament & Set Fixtures')}
                </h3>
                <span className="section-subtitle">
                  {startTourModal.tournamentName} —{' '}
                  {t(
                    'Eşleşmeleri düzenleyin veya otomatik saat atamasıyla turnuvayı başlatın.',
                    'Edit pairings or auto-assign available pitch slots to start the tournament.'
                  )}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setStartTourModal(null)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitStartFixtures} className="stack-form">
              <div className="form-grid-3">
                <div className="field-group">
                  <label htmlFor="fx-base-date" className="field-label">
                    {t('Fikstür Başlangıç Tarihi', 'Fixture Start Date')}
                  </label>
                  <input
                    id="fx-base-date"
                    type="date"
                    className="input tabular-nums"
                    value={fixtureStartDate}
                    onChange={(e) => setFixtureStartDate(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="fx-base-pitch" className="field-label">
                    {t('Varsayılan Saha', 'Default Pitch')}
                  </label>
                  <select
                    id="fx-base-pitch"
                    className="select"
                    value={fixtureDefaultPitchId}
                    onChange={(e) => setFixtureDefaultPitchId(e.target.value)}
                  >
                    {activeFacilityPitches.map((p) => (
                      <option key={p.pitchId} value={p.pitchId}>
                        {p.pitchName} ({p.capacityFormat})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group" style={{ justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={handleRegenerateDrafts}
                  >
                    <RefreshIcon size={14} />
                    <span>{t('Eşleşmeleri Otomatik Oluştur', 'Auto-Generate Pairings')}</span>
                  </button>
                </div>
              </div>

              <div className="fixture-draft-list">
                {(() => {
                  const modalTeams = allTourTeams.filter(
                    (tm) => tm.tournamentId === startTourModal.tournamentId
                  );
                  return fixtureDrafts.map((row, idx) => (
                    <div key={idx} className="fixture-draft-row">
                      <span className="fixture-draft-idx tabular-nums">#{idx + 1}</span>
                      <select
                        aria-label={`Match ${idx + 1} Home`}
                        className="select select-sm"
                        value={row.teamAId}
                        onChange={(e) =>
                          setFixtureDrafts((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, teamAId: e.target.value } : x))
                          )
                        }
                      >
                        {modalTeams.map((tm) => (
                          <option key={tm.teamId} value={tm.teamId}>
                            {tm.teamName}
                          </option>
                        ))}
                      </select>
                      <span className="fixture-vs-pill">VS</span>
                      <select
                        aria-label={`Match ${idx + 1} Away`}
                        className="select select-sm"
                        value={row.teamBId}
                        onChange={(e) =>
                          setFixtureDrafts((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, teamBId: e.target.value } : x))
                          )
                        }
                      >
                        {modalTeams.map((tm) => (
                          <option key={tm.teamId} value={tm.teamId}>
                            {tm.teamName}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        className="input input-sm"
                        placeholder={t('Aşama (ör. 1. Hafta)', 'Stage (e.g. Week 1)')}
                        value={row.fixtureStage}
                        onChange={(e) =>
                          setFixtureDrafts((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, fixtureStage: e.target.value } : x
                            )
                          )
                        }
                      />
                      <input
                        type="date"
                        className="input input-sm tabular-nums"
                        title={t('Boş bırakırsanız otomatik uygun tarih atanır', 'Leave blank to auto-assign an available date')}
                        value={row.reservationDate}
                        onChange={(e) =>
                          setFixtureDrafts((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, reservationDate: e.target.value } : x
                            )
                          )
                        }
                      />
                      <select
                        className="select select-sm tabular-nums"
                        title={t('Boş bırakırsanız otomatik uygun saat atanır', 'Leave blank to auto-assign an available slot')}
                        value={row.startTime}
                        onChange={(e) =>
                          setFixtureDrafts((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, startTime: e.target.value } : x
                            )
                          )
                        }
                      >
                        <option value="">{t('Otomatik Saat', 'Auto Slot')}</option>
                        {HOUR_SLOTS.map((hr) => (
                          <option key={hr} value={hr}>
                            {hr}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        aria-label={t('Maçı kaldır', 'Remove match')}
                        onClick={() =>
                          setFixtureDrafts((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <TrashIcon size={13} />
                      </button>
                    </div>
                  ));
                })()}
              </div>

              <div className="owner-save-row">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    const modalTeams = allTourTeams.filter(
                      (tm) => tm.tournamentId === startTourModal.tournamentId
                    );
                    setFixtureDrafts((prev) => [
                      ...prev,
                      {
                        teamAId: modalTeams[0] ? String(modalTeams[0].teamId) : '',
                        teamBId: modalTeams[1] ? String(modalTeams[1].teamId) : '',
                        fixtureRound: 1,
                        fixtureStage: t('Ek Eşleşme', 'Extra Match'),
                        pitchId: fixtureDefaultPitchId,
                        reservationDate: '',
                        startTime: '',
                      },
                    ]);
                  }}
                >
                  <PlusIcon size={13} />
                  <span>{t('+ Maç Satırı Ekle', '+ Add Match Row')}</span>
                </button>
                <button type="submit" className="btn btn-primary" disabled={submittingFixtures}>
                  <CheckCircleIcon size={15} />
                  <span>
                    {submittingFixtures
                      ? t('Fikstür Oluşturuluyor...', 'Generating Fixtures...')
                      : t(
                          `Turnuvayı Başlat (${fixtureDrafts.length} Maç)`,
                          `Start Tournament (${fixtureDrafts.length} Matches)`
                        )}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Add Single Fixture / Next Round */}
      {addFixtureModal && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('Yeni Tur veya Maç Ekle', 'Add Round or Fixture')}
          onClick={() => setAddFixtureModal(null)}
        >
          <div className="booking-modal" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">{t('Yeni Tur / Fikstür Maçı Ekle', 'Add Next Round / Fixture')}</h3>
                <span className="section-subtitle">{addFixtureModal.tournamentName}</span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setAddFixtureModal(null)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSingleFixture} className="stack-form">
              {(() => {
                const modalTeams = allTourTeams.filter(
                  (tm) => tm.tournamentId === addFixtureModal.tournamentId
                );
                return (
                  <div className="form-grid">
                    <div className="field-group col-6">
                      <label className="field-label">{t('Ev Sahibi Takım', 'Home Team')}</label>
                      <select
                        className="select"
                        value={addFixtureForm.teamAId}
                        onChange={(e) =>
                          setAddFixtureForm((p) => ({ ...p, teamAId: e.target.value }))
                        }
                      >
                        {modalTeams.map((tm) => (
                          <option key={tm.teamId} value={tm.teamId}>
                            {tm.teamName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field-group col-6">
                      <label className="field-label">{t('Deplasman Takım', 'Away Team')}</label>
                      <select
                        className="select"
                        value={addFixtureForm.teamBId}
                        onChange={(e) =>
                          setAddFixtureForm((p) => ({ ...p, teamBId: e.target.value }))
                        }
                      >
                        {modalTeams.map((tm) => (
                          <option key={tm.teamId} value={tm.teamId}>
                            {tm.teamName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })()}

              <div className="form-grid">
                <div className="field-group col-4">
                  <label className="field-label">{t('Tur No', 'Round #')}</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    className="input tabular-nums"
                    value={addFixtureForm.fixtureRound}
                    onChange={(e) =>
                      setAddFixtureForm((p) => ({ ...p, fixtureRound: e.target.value }))
                    }
                  />
                </div>
                <div className="field-group col-8">
                  <label className="field-label">{t('Aşama / Hafta Adı', 'Stage / Round Label')}</label>
                  <input
                    type="text"
                    className="input"
                    required
                    placeholder={t('Örn. Yarı Final, Final, 2. Hafta', 'e.g. Semi-Final, Final, Week 2')}
                    value={addFixtureForm.fixtureStage}
                    onChange={(e) =>
                      setAddFixtureForm((p) => ({ ...p, fixtureStage: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="form-grid-3">
                <div className="field-group">
                  <label className="field-label">{t('Saha', 'Pitch')}</label>
                  <select
                    className="select"
                    value={addFixtureForm.pitchId}
                    onChange={(e) => setAddFixtureForm((p) => ({ ...p, pitchId: e.target.value }))}
                  >
                    {activeFacilityPitches.map((p) => (
                      <option key={p.pitchId} value={p.pitchId}>
                        {p.pitchName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label className="field-label">{t('Tarih', 'Date')}</label>
                  <input
                    type="date"
                    className="input tabular-nums"
                    required
                    value={addFixtureForm.reservationDate}
                    onChange={(e) =>
                      setAddFixtureForm((p) => ({ ...p, reservationDate: e.target.value }))
                    }
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">{t('Başlangıç Saati', 'Kickoff Time')}</label>
                  <select
                    className="select tabular-nums"
                    value={addFixtureForm.startTime}
                    onChange={(e) =>
                      setAddFixtureForm((p) => ({ ...p, startTime: e.target.value }))
                    }
                  >
                    {HOUR_SLOTS.map((hr) => (
                      <option key={hr} value={hr}>
                        {hr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={addingSingleFixture}
              >
                <PlusIcon size={15} />
                <span>
                  {addingSingleFixture
                    ? t('Ekleniyor...', 'Adding...')
                    : t('Maçı Fikstüre Ekle', 'Add Match to Fixtures')}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Edit Fixture / Enter Score */}
      {editFixtureModal && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('Fikstür Skoru ve Saat Düzenle', 'Edit Fixture Score & Slot')}
          onClick={() => setEditFixtureModal(null)}
        >
          <div className="booking-modal" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">{t('Fikstür Sonucu & Saat Düzenle', 'Edit Fixture Result & Slot')}</h3>
                <span className="section-subtitle">
                  {editFixtureModal.teamAName} vs {editFixtureModal.teamBName}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setEditFixtureModal(null)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveFixtureEdit} className="stack-form">
              <div className="form-grid">
                <div className="field-group col-6">
                  <label className="field-label">
                    {editFixtureModal.teamAName} {t('Skoru', 'Score')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    className="input tabular-nums"
                    value={editFixtureForm.teamAScore}
                    onChange={(e) =>
                      setEditFixtureForm((p) => ({ ...p, teamAScore: e.target.value }))
                    }
                  />
                </div>
                <div className="field-group col-6">
                  <label className="field-label">
                    {editFixtureModal.teamBName} {t('Skoru', 'Score')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    className="input tabular-nums"
                    value={editFixtureForm.teamBScore}
                    onChange={(e) =>
                      setEditFixtureForm((p) => ({ ...p, teamBScore: e.target.value }))
                    }
                  />
                </div>
              </div>

              <label className="owner-amenity-toggle">
                <input
                  type="checkbox"
                  checked={Boolean(editFixtureForm.completeMatch)}
                  onChange={(e) =>
                    setEditFixtureForm((p) => ({ ...p, completeMatch: e.target.checked }))
                  }
                />
                <span>
                  {t(
                    'Maçı Tamamlandı olarak işaretle ve puan durumuna işle',
                    'Mark match as Completed and update tournament standings'
                  )}
                </span>
              </label>

              <div className="field-group">
                <label className="field-label">{t('Tur / Aşama Adı', 'Stage / Round')}</label>
                <input
                  type="text"
                  className="input"
                  value={editFixtureForm.fixtureStage}
                  onChange={(e) =>
                    setEditFixtureForm((p) => ({ ...p, fixtureStage: e.target.value }))
                  }
                />
              </div>

              <div className="form-grid-3">
                <div className="field-group">
                  <label className="field-label">{t('Saha', 'Pitch')}</label>
                  <select
                    className="select"
                    value={editFixtureForm.pitchId}
                    onChange={(e) =>
                      setEditFixtureForm((p) => ({ ...p, pitchId: e.target.value }))
                    }
                  >
                    {activeFacilityPitches.map((p) => (
                      <option key={p.pitchId} value={p.pitchId}>
                        {p.pitchName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label className="field-label">{t('Tarih', 'Date')}</label>
                  <input
                    type="date"
                    className="input tabular-nums"
                    value={editFixtureForm.reservationDate}
                    onChange={(e) =>
                      setEditFixtureForm((p) => ({ ...p, reservationDate: e.target.value }))
                    }
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">{t('Saat', 'Time')}</label>
                  <select
                    className="select tabular-nums"
                    value={editFixtureForm.startTime}
                    onChange={(e) =>
                      setEditFixtureForm((p) => ({ ...p, startTime: e.target.value }))
                    }
                  >
                    {HOUR_SLOTS.map((hr) => (
                      <option key={hr} value={hr}>
                        {hr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={savingFixtureEdit}
              >
                <CheckCircleIcon size={15} />
                <span>
                  {savingFixtureEdit
                    ? t('Kaydediliyor...', 'Saving...')
                    : t('Fikstürü Kaydet', 'Save Fixture')}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
