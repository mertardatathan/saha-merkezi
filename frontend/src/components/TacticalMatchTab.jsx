import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import FutPlayerCard from './FutPlayerCard';
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  LockIcon,
  MapPinIcon,
  PitchIcon,
  ShieldIcon,
  StarIcon,
  TrashIcon,
  TrophyIcon,
  UserPlusIcon,
  UsersIcon,
  WalletIcon,
  XIcon,
} from './Icons';
import { Badge, EmptyState, OvrFormDelta, SectionCard } from './ui/Primitives';
import { exportMatchSquadStoryPng } from '../utils/storyExport';
import { useI18n } from '../i18n/I18nContext';

const TEAM_SIZE_OPTIONS = [
  { size: 5, label: '5v5 (Takım Başı 5)' },
  { size: 6, label: '6v6 (Takım Başı 6)' },
  { size: 7, label: '7v7 (Takım Başı 7)' },
  { size: 8, label: '8v8 (Takım Başı 8)' },
  { size: 9, label: '9v9 (Takım Başı 9)' },
  { size: 10, label: '10v10 (Takım Başı 10)' },
  { size: 11, label: '11v11 (Takım Başı 11)' },
];

function toTrUpper(value) {
  return String(value ?? '').toLocaleUpperCase('tr-TR');
}

// Fixed Football Manager Universal Tactical Grid (1 GK + 5 lines = 23 slots total)
// Coordinates normalized to a single left-to-right team half/full pitch (x: 0..100, y: 0..100)
const UNIVERSAL_FM_GRID = [
  // Kaleci (Fixed GK slot)
  { id: 'GK', lineIndex: 0, lineKey: 'GK', lane: 2, badge: 'GK', x: 8.5, y: 50 },

  // Hat 1: Defans (5 slots)
  { id: 'DEF_L', lineIndex: 1, lineKey: 'DEF', lane: 0, badge: 'LB', x: 27.5, y: 15 },
  { id: 'DEF_LC', lineIndex: 1, lineKey: 'DEF', lane: 1, badge: 'LCB', x: 24.5, y: 32.5 },
  { id: 'DEF_C', lineIndex: 1, lineKey: 'DEF', lane: 2, badge: 'CB', x: 23.0, y: 50 },
  { id: 'DEF_RC', lineIndex: 1, lineKey: 'DEF', lane: 3, badge: 'RCB', x: 24.5, y: 67.5 },
  { id: 'DEF_R', lineIndex: 1, lineKey: 'DEF', lane: 4, badge: 'RB', x: 27.5, y: 85 },

  // Hat 2: Defansif Orta Saha (5 slots)
  { id: 'DM_L', lineIndex: 2, lineKey: 'DM', lane: 0, badge: 'LWB', x: 43.0, y: 15 },
  { id: 'DM_LC', lineIndex: 2, lineKey: 'DM', lane: 1, badge: 'LDM', x: 40.5, y: 32.5 },
  { id: 'DM_C', lineIndex: 2, lineKey: 'DM', lane: 2, badge: 'CDM', x: 39.5, y: 50 },
  { id: 'DM_RC', lineIndex: 2, lineKey: 'DM', lane: 3, badge: 'RDM', x: 40.5, y: 67.5 },
  { id: 'DM_R', lineIndex: 2, lineKey: 'DM', lane: 4, badge: 'RWB', x: 43.0, y: 85 },

  // Hat 3: Merkez Orta Saha (5 slots)
  { id: 'CM_L', lineIndex: 3, lineKey: 'CM', lane: 0, badge: 'LM', x: 59.5, y: 15 },
  { id: 'CM_LC', lineIndex: 3, lineKey: 'CM', lane: 1, badge: 'LCM', x: 56.5, y: 32.5 },
  { id: 'CM_C', lineIndex: 3, lineKey: 'CM', lane: 2, badge: 'CM', x: 55.0, y: 50 },
  { id: 'CM_RC', lineIndex: 3, lineKey: 'CM', lane: 3, badge: 'RCM', x: 56.5, y: 67.5 },
  { id: 'CM_R', lineIndex: 3, lineKey: 'CM', lane: 4, badge: 'RM', x: 59.5, y: 85 },

  // Hat 4: Ofansif Orta Saha (5 slots)
  { id: 'AM_L', lineIndex: 4, lineKey: 'AM', lane: 0, badge: 'LW', x: 76.0, y: 15 },
  { id: 'AM_LC', lineIndex: 4, lineKey: 'AM', lane: 1, badge: 'LAM', x: 73.0, y: 32.5 },
  { id: 'AM_C', lineIndex: 4, lineKey: 'AM', lane: 2, badge: 'CAM', x: 71.5, y: 50 },
  { id: 'AM_RC', lineIndex: 4, lineKey: 'AM', lane: 3, badge: 'RAM', x: 73.0, y: 67.5 },
  { id: 'AM_R', lineIndex: 4, lineKey: 'AM', lane: 4, badge: 'RW', x: 76.0, y: 85 },

  // Hat 5: Forvet (2 symmetric slots — single active striker auto-centers to y=50)
  { id: 'FWD_LC', lineIndex: 5, lineKey: 'FWD', lane: 1, badge: 'ST', x: 89.0, y: 34 },
  { id: 'FWD_RC', lineIndex: 5, lineKey: 'FWD', lane: 3, badge: 'ST', x: 89.0, y: 66 },
];

const LEGACY_SLOT_ALIASES = {
  GK: 'GK',
  DEF1: 'DEF_LC',
  DEF2: 'DEF_RC',
  DEF3: 'DEF_C',
  DEF4: 'DEF_R',
  MID1: 'CM_LC',
  MID2: 'CM_RC',
  MID3: 'CM_C',
  MID4: 'CM_R',
  FWD1: 'FWD_LC',
  FWD2: 'FWD_RC',
  FWD3: 'AM_C',
  ST1: 'FWD_LC',
  ST2: 'FWD_RC',
};

// Formation presets mapped onto UNIVERSAL_FM_GRID slot IDs
const PRESET_SLOTS_BY_SIZE = {
  5: {
    '1-2-1': ['GK', 'DEF_C', 'CM_L', 'CM_R', 'FWD_LC'],
    '2-1-1': ['GK', 'DEF_LC', 'DEF_RC', 'CM_C', 'FWD_LC'],
    '1-1-2': ['GK', 'DEF_C', 'AM_C', 'FWD_LC', 'FWD_RC'],
  },
  6: {
    '2-2-1': ['GK', 'DEF_LC', 'DEF_RC', 'CM_LC', 'CM_RC', 'FWD_LC'],
    '2-1-2': ['GK', 'DEF_LC', 'DEF_RC', 'CM_C', 'FWD_LC', 'FWD_RC'],
    '1-3-1': ['GK', 'DEF_C', 'CM_L', 'CM_C', 'CM_R', 'FWD_LC'],
  },
  7: {
    '2-3-1': ['GK', 'DEF_LC', 'DEF_RC', 'CM_L', 'CM_C', 'CM_R', 'FWD_LC'],
    '3-2-1': ['GK', 'DEF_L', 'DEF_C', 'DEF_R', 'CM_LC', 'CM_RC', 'FWD_LC'],
    '2-2-2': ['GK', 'DEF_LC', 'DEF_RC', 'CM_LC', 'CM_RC', 'FWD_LC', 'FWD_RC'],
    '3-1-2': ['GK', 'DEF_L', 'DEF_C', 'DEF_R', 'AM_C', 'FWD_LC', 'FWD_RC'],
  },
  8: {
    '3-3-1': ['GK', 'DEF_L', 'DEF_C', 'DEF_R', 'CM_L', 'CM_C', 'CM_R', 'FWD_LC'],
    '2-3-2': ['GK', 'DEF_LC', 'DEF_RC', 'CM_L', 'CM_C', 'CM_R', 'FWD_LC', 'FWD_RC'],
    '3-2-2': ['GK', 'DEF_L', 'DEF_C', 'DEF_R', 'CM_LC', 'CM_RC', 'FWD_LC', 'FWD_RC'],
  },
  9: {
    '3-3-2': ['GK', 'DEF_L', 'DEF_C', 'DEF_R', 'CM_L', 'CM_C', 'CM_R', 'FWD_LC', 'FWD_RC'],
    '3-4-1': ['GK', 'DEF_L', 'DEF_C', 'DEF_R', 'CM_L', 'CM_LC', 'CM_RC', 'CM_R', 'FWD_LC'],
    '4-3-1': ['GK', 'DEF_L', 'DEF_LC', 'DEF_RC', 'DEF_R', 'CM_L', 'CM_C', 'CM_R', 'FWD_LC'],
  },
  10: {
    '4-3-2': ['GK', 'DEF_L', 'DEF_LC', 'DEF_RC', 'DEF_R', 'CM_L', 'CM_C', 'CM_R', 'FWD_LC', 'FWD_RC'],
    '3-3-2-1': ['GK', 'DEF_L', 'DEF_C', 'DEF_R', 'CM_L', 'CM_C', 'CM_R', 'AM_LC', 'AM_RC', 'FWD_LC'],
    '3-4-2': ['GK', 'DEF_L', 'DEF_C', 'DEF_R', 'CM_L', 'CM_LC', 'CM_RC', 'CM_R', 'FWD_LC', 'FWD_RC'],
  },
  11: {
    '4-4-2': ['GK', 'DEF_L', 'DEF_LC', 'DEF_RC', 'DEF_R', 'CM_L', 'CM_LC', 'CM_RC', 'CM_R', 'FWD_LC', 'FWD_RC'],
    '4-2-3-1': ['GK', 'DEF_L', 'DEF_LC', 'DEF_RC', 'DEF_R', 'DM_LC', 'DM_RC', 'AM_L', 'AM_C', 'AM_R', 'FWD_LC'],
    '3-4-1-2': ['GK', 'DEF_L', 'DEF_C', 'DEF_R', 'CM_L', 'CM_LC', 'CM_RC', 'CM_R', 'AM_C', 'FWD_LC', 'FWD_RC'],
  },
};

function getFormationNamesForSize(teamSize) {
  const sizeKey = PRESET_SLOTS_BY_SIZE[teamSize] ? teamSize : 7;
  return Object.keys(PRESET_SLOTS_BY_SIZE[sizeKey]);
}

function getPresetSlotIds(teamSize, formationName) {
  const sizeKey = PRESET_SLOTS_BY_SIZE[teamSize] ? teamSize : 7;
  const presets = PRESET_SLOTS_BY_SIZE[sizeKey];
  if (presets[formationName]) return presets[formationName];
  return presets[Object.keys(presets)[0]];
}

function inferLineFromPos(pos = '', pref = '') {
  const text = `${pos} ${pref}`.toUpperCase();
  if (text.includes('GK')) return 'GK';
  if (/(CB|LB|RB|LWB|RWB|DEF)/.test(text)) return 'DEF';
  if (/(ST|CF|LW|RW|FWD)/.test(text)) return 'FWD';
  return 'MID';
}

function mapRosterToUniversalGrid(side, teamRoster) {
  const slotMap = new Map();
  const remaining = [...teamRoster];
  const validIds = new Set(UNIVERSAL_FM_GRID.map((s) => s.id));

  // Pass 1: Exact canonical match (${side}_${slot.id})
  for (let i = remaining.length - 1; i >= 0; i--) {
    const r = remaining[i];
    const raw = String(r.tacticalPosition || '').trim().toUpperCase();
    const prefix = `${side}_`;
    if (raw.startsWith(prefix)) {
      const slotId = raw.slice(prefix.length);
      if (validIds.has(slotId)) {
        const key = `${side}_${slotId}`;
        if (!slotMap.has(key)) {
          slotMap.set(key, r);
          remaining.splice(i, 1);
        }
      }
    }
  }

  // Pass 2: Legacy slot key aliases (GK, DEF1..4, MID1..4, FWD1..3)
  for (let i = remaining.length - 1; i >= 0; i--) {
    const r = remaining[i];
    const raw = String(r.tacticalPosition || '').trim().toUpperCase();
    const prefix = `${side}_`;
    const suffix = raw.startsWith(prefix) ? raw.slice(prefix.length) : raw;
    const mappedId = LEGACY_SLOT_ALIASES[suffix];
    if (mappedId) {
      const key = `${side}_${mappedId}`;
      if (!slotMap.has(key)) {
        slotMap.set(key, r);
        remaining.splice(i, 1);
      }
    }
  }

  // Pass 3: Position-role preference fallback (guaranteed 1-to-1)
  const LINE_FALLBACK_ORDER = {
    GK: ['GK', 'DEF_C', 'DM_C', 'CM_C'],
    DEF: ['DEF_C', 'DEF_LC', 'DEF_RC', 'DEF_L', 'DEF_R', 'DM_C', 'DM_LC', 'DM_RC'],
    MID: ['CM_C', 'CM_LC', 'CM_RC', 'DM_C', 'AM_C', 'CM_L', 'CM_R', 'DM_LC', 'DM_RC', 'AM_LC', 'AM_RC'],
    FWD: ['FWD_LC', 'FWD_RC', 'AM_C', 'AM_LC', 'AM_RC', 'AM_L', 'AM_R'],
  };

  remaining.forEach((r) => {
    const prefLine = inferLineFromPos(r.tacticalPosition, r.preferredPosition);
    const prefs = LINE_FALLBACK_ORDER[prefLine] || LINE_FALLBACK_ORDER.MID;
    let chosenId = prefs.find((id) => !slotMap.has(`${side}_${id}`));
    if (!chosenId) {
      const anyOpen = UNIVERSAL_FM_GRID.find((s) => s.id !== 'GK' && !slotMap.has(`${side}_${s.id}`))
        || UNIVERSAL_FM_GRID.find((s) => !slotMap.has(`${side}_${s.id}`));
      chosenId = anyOpen?.id;
    }
    if (chosenId) {
      slotMap.set(`${side}_${chosenId}`, r);
    }
  });

  return slotMap;
}

const ACTIVE_PRIORITY_FILL_ORDER = [
  'DEF_LC', 'DEF_RC', 'CM_C', 'FWD_LC', 'CM_L', 'CM_R',
  'DEF_C', 'FWD_RC', 'DEF_L', 'DEF_R', 'DM_LC', 'DM_RC',
  'AM_C', 'AM_L', 'AM_R', 'DM_C', 'CM_LC', 'CM_RC',
  'AM_LC', 'AM_RC', 'DM_L', 'DM_R',
];

const LINE_SLOTS_BY_DEPTH = {
  1: ['DEF_C', 'DEF_LC', 'DEF_RC', 'DEF_L', 'DEF_R'],
  2: ['DM_C', 'DM_LC', 'DM_RC', 'DM_L', 'DM_R'],
  3: ['CM_C', 'CM_LC', 'CM_RC', 'CM_L', 'CM_R'],
  4: ['AM_C', 'AM_LC', 'AM_RC', 'AM_L', 'AM_R'],
  5: ['FWD_LC', 'FWD_RC'],
};

function buildActiveSlotIds(side, teamSize, slotMap, formationStr, customSlotIds) {
  const validIds = new Set(UNIVERSAL_FM_GRID.map((s) => s.id));
  const targetCount = Math.max(5, Math.min(11, Number(teamSize) || 7));
  const chosen = [];
  const addId = (id) => {
    if (!id || !validIds.has(id) || chosen.includes(id)) return;
    chosen.push(id);
  };

  // 1. Fixed Goalkeeper is always active
  addId('GK');

  // 2. Every currently placed player on pitch must remain active
  UNIVERSAL_FM_GRID.forEach((slot) => {
    if (slot.id !== 'GK' && slotMap.has(`${side}_${slot.id}`) && chosen.length < targetCount) {
      addId(slot.id);
    }
  });

  // 3. Respect user's dragged empty/custom formation arrangement if stored
  if (Array.isArray(customSlotIds)) {
    customSlotIds.forEach((id) => {
      if (chosen.length < targetCount) addId(id);
    });
  }

  // 4. Parse explicit formation string first if it is a custom or strikerless (-0) formation
  const rawParts = String(formationStr || '')
    .split('-')
    .map((n) => parseInt(n, 10))
    .filter((n) => Number.isFinite(n) && n >= 0);
  const hasZeroStrikerTail =
    rawParts.length >= 2 && rawParts[rawParts.length - 1] === 0;
  const bandCounts = rawParts.filter((n) => n > 0);
  const presetsForSize = PRESET_SLOTS_BY_SIZE[targetCount] || PRESET_SLOTS_BY_SIZE[7];
  const isKnownPreset = Boolean(presetsForSize && presetsForSize[formationStr]);

  if (chosen.length < targetCount && isKnownPreset) {
    presetsForSize[formationStr].forEach((id) => {
      if (chosen.length < targetCount) addId(id);
    });
  } else if (chosen.length < targetCount && bandCounts.length > 0) {
    const depthSequence =
      hasZeroStrikerTail
        ? bandCounts.length === 1
          ? [1]
          : bandCounts.length === 2
          ? [1, 3]
          : bandCounts.length === 3
          ? [1, 3, 4]
          : [1, 2, 3, 4]
        : bandCounts.length === 1
        ? [1]
        : bandCounts.length === 2
        ? [1, 5]
        : bandCounts.length === 3
        ? [1, 3, 5]
        : bandCounts.length === 4
        ? [1, 2, 4, 5]
        : [1, 2, 3, 4, 5];

    bandCounts.forEach((cnt, idx) => {
      const depth = depthSequence[idx] || Math.min(5, idx + 1);
      const lineSlots = LINE_SLOTS_BY_DEPTH[depth] || [];
      lineSlots.slice(0, cnt).forEach((id) => {
        if (chosen.length < targetCount) addId(id);
      });
    });
  }

  // 5. Fallback to default preset for teamSize
  if (chosen.length < targetCount) {
    const presetIds = getPresetSlotIds(targetCount, formationStr);
    presetIds.forEach((id) => {
      if (hasZeroStrikerTail && (id === 'FWD_LC' || id === 'FWD_RC')) return;
      if (chosen.length < targetCount) addId(id);
    });
  }

  // 6. Canonical backfill until chosen.length === targetCount
  ACTIVE_PRIORITY_FILL_ORDER.forEach((id) => {
    if (hasZeroStrikerTail && (id === 'FWD_LC' || id === 'FWD_RC')) return;
    if (chosen.length < targetCount) addId(id);
  });
  ACTIVE_PRIORITY_FILL_ORDER.forEach((id) => {
    if (chosen.length < targetCount) addId(id);
  });

  return new Set(chosen.slice(0, targetCount));
}

function computeAutoFormation(activeSet, fallbackFormation) {
  const counts = [0, 0, 0, 0, 0]; // lineIndex 1..5 (DEF, DM, CM, AM, FWD) — GK excluded
  UNIVERSAL_FM_GRID.forEach((slot) => {
    if (slot.lineIndex === 0) return;
    if (activeSet.has(slot.id)) {
      counts[slot.lineIndex - 1] += 1;
    }
  });
  const nonFwdBands = counts.slice(0, 4).filter((c) => c > 0);
  const fwdCount = counts[4];
  if (nonFwdBands.length > 0) {
    // Appends -0 at the end whenever there are zero forwards (strikerless)
    return [...nonFwdBands, fwdCount > 0 ? fwdCount : 0].join('-');
  }
  if (fwdCount > 0) return String(fwdCount);
  return fallbackFormation || '2-3-1';
}

function getEffectiveSlotY(slot, isActiveCard, activeFwdCount) {
  if (slot.lineKey === 'FWD' && isActiveCard && activeFwdCount === 1) {
    return 50; // Lone active striker (placed or empty template) centered at 50%
  }
  return slot.y;
}

function projectToStagePct(xPct, yPct, halfPitch, mirror) {
  if (!halfPitch) {
    return { stageX: xPct, stageY: yPct };
  }
  if (!mirror) {
    return { stageX: 2.5 + xPct * 0.445, stageY: yPct };
  }
  return { stageX: 97.5 - xPct * 0.445, stageY: 100 - yPct };
}

export default function TacticalMatchTab({
  players,
  currentUser,
  matchScope = 'all',
  onScopeChange,
  selectedMatchId: controlledMatchId,
  onSelectMatchId,
  resetSeq = 0,
  deepLinkMatch = null,
  onOpenAuth,
  onGoFriends,
  onOpenMercenaryForSlot,
  notify,
  onDataChanged,
}) {
  const { lang, isEn, t } = useI18n();
  const teamSizeOptions = [
    { size: 5, label: t('5v5 (Takım Başı 5)', '5v5 (5 per side)') },
    { size: 6, label: t('6v6 (Takım Başı 6)', '6v6 (6 per side)') },
    { size: 7, label: t('7v7 (Takım Başı 7)', '7v7 (7 per side)') },
    { size: 8, label: t('8v8 (Takım Başı 8)', '8v8 (8 per side)') },
    { size: 9, label: t('9v9 (Takım Başı 9)', '9v9 (9 per side)') },
    { size: 10, label: t('10v10 (Takım Başı 10)', '10v10 (10 per side)') },
    { size: 11, label: t('11v11 (Takım Başı 11)', '11v11 (11 per side)') },
  ];
  const [matches, setMatches] = useState([]);
  const [loadingList, setLoadingList] = useState(true);

  // Inside "Maçlarım": active vs past sub-tabs
  const [myMatchesFilter, setMyMatchesFilter] = useState('active'); // 'active' | 'past'

  // Selected match detail (View 2) — supports controlled browser history sync from App.jsx
  const [internalSelectedMatchId, setInternalSelectedMatchId] = useState(
    deepLinkMatch?.matchId ? Number(deepLinkMatch.matchId) : null
  );
  const selectedMatchId =
    controlledMatchId !== undefined ? controlledMatchId : internalSelectedMatchId;
  const setSelectedMatchId = (nextVal) => {
    const resolved = typeof nextVal === 'function' ? nextVal(selectedMatchId) : nextVal;
    if (onSelectMatchId) {
      onSelectMatchId(resolved);
    } else {
      setInternalSelectedMatchId(resolved);
    }
  };
  const [activeInviteCode, setActiveInviteCode] = useState(deepLinkMatch?.inviteCode || '');
  const [exportingStory, setExportingStory] = useState(false);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [poolBusy, setPoolBusy] = useState(false);

  // Squad Builder controls & FM Drag-and-Drop state — default BOTH teams visible
  const [pitchViewMode, setPitchViewMode] = useState('both'); // 'A' | 'B' | 'both'
  const [savingTactics, setSavingTactics] = useState(false);
  const [slotModal, setSlotModal] = useState(null);
  const [friends, setFriends] = useState([]);
  const [savingSlot, setSavingSlot] = useState(false);
  const [poolAddPlayerId, setPoolAddPlayerId] = useState('');
  const [busyCaptainId, setBusyCaptainId] = useState(null);
  const [dragState, setDragState] = useState(null);
  const [customSlotsBySide, setCustomSlotsBySide] = useState({ A: null, B: null });
  const pitchStageRef = useRef(null);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);

  // Complete Match Modal state (Organizer)
  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [teamAScore, setTeamAScore] = useState(0);
  const [teamBScore, setTeamBScore] = useState(0);
  const [attendanceDraft, setAttendanceDraft] = useState({});
  const [completingMatch, setCompletingMatch] = useState(false);

  // Post-Match 1.0 - 10.0 Peer Rating Draft state
  const [ratingDraft, setRatingDraft] = useState({}); // { [playerId]: number (1..10) }
  const [commentDraft, setCommentDraft] = useState({}); // { [playerId]: string }
  const [mvpVoteId, setMvpVoteId] = useState(null);
  const [savingRatings, setSavingRatings] = useState(false);

  const loadMatches = async () => {
    setLoadingList(true);
    try {
      const list = await api.getMatches();
      setMatches(list || []);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoadingList(false);
    }
  };

  const loadDetail = async (id, inviteOverride = activeInviteCode) => {
    if (!id) return;
    setLoadingDetail(true);
    try {
      const data = await api.getMatchDetail(id, inviteOverride || '');
      setDetail(data);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoadingDetail(false);
    }
  };

  const loadFriends = async () => {
    if (!currentUser) {
      setFriends([]);
      return;
    }
    try {
      const res = await api.getFriends();
      setFriends(res.friends || []);
    } catch {
      setFriends([]);
    }
  };

  useEffect(() => {
    loadMatches();
  }, []);

  useEffect(() => {
    loadFriends();
  }, [currentUser?.userId]);

  useEffect(() => {
    if (deepLinkMatch?.matchId) {
      const nextId = Number(deepLinkMatch.matchId);
      const nextInv = deepLinkMatch.inviteCode || '';
      setSelectedMatchId(nextId);
      if (nextInv) setActiveInviteCode(nextInv);
    }
  }, [deepLinkMatch?.seq]);

  useEffect(() => {
    if (resetSeq > 0) {
      setSelectedMatchId(null);
      setActiveInviteCode('');
    }
  }, [resetSeq]);

  useEffect(() => {
    if (selectedMatchId) {
      setPitchViewMode('both');
      try {
        const raw = localStorage.getItem(`sm-fm-active-slots-${selectedMatchId}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          setCustomSlotsBySide({
            A: Array.isArray(parsed?.A) ? parsed.A : null,
            B: Array.isArray(parsed?.B) ? parsed.B : null,
          });
        } else {
          setCustomSlotsBySide({ A: null, B: null });
        }
      } catch {
        setCustomSlotsBySide({ A: null, B: null });
      }
      const invForMatch =
        deepLinkMatch?.matchId === selectedMatchId && deepLinkMatch?.inviteCode
          ? deepLinkMatch.inviteCode
          : activeInviteCode;
      loadDetail(selectedMatchId, invForMatch);
    } else {
      setDetail(null);
      setCustomSlotsBySide({ A: null, B: null });
    }
  }, [selectedMatchId, currentUser?.userId]);

  const persistCustomSlots = (matchId, nextObj) => {
    setCustomSlotsBySide(nextObj);
    if (!matchId) return;
    try {
      localStorage.setItem(`sm-fm-active-slots-${matchId}`, JSON.stringify(nextObj));
    } catch {
      // Ignore storage failures
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSlotModal(null);
        setCompleteModalOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const summary = detail?.summary;
  const roster = detail?.roster || [];
  const pool = detail?.pool || [];
  const reviews = detail?.reviews || [];

  // Pre-fill 1-10 rating draft whenever detail or user changes
  useEffect(() => {
    if (!summary || !currentUser || summary.matchStatus !== 'Completed') return;
    const myReviews = reviews.filter((rv) => rv.reviewerId === currentUser.userId);
    const nextRatings = {};
    const nextComments = {};
    let nextMvp = null;

    roster.forEach((r) => {
      if (r.playerId === currentUser.userId) return;
      if (r.attendanceStatus === 'No-Show') return;
      const existing = myReviews.find((rv) => rv.reviewedId === r.playerId);
      nextRatings[r.playerId] = existing ? Number(existing.rating10) : 7.5;
      nextComments[r.playerId] = existing?.comment || '';
      if (existing?.isMvpVote) nextMvp = r.playerId;
    });

    setRatingDraft(nextRatings);
    setCommentDraft(nextComments);
    setMvpVoteId(nextMvp);
  }, [summary?.matchId, summary?.matchStatus, roster.length, reviews.length, currentUser?.userId]);

  const myMatches = useMemo(() => {
    if (!currentUser) return [];
    return matches.filter(
      (m) =>
        m.organizerId === currentUser.userId ||
        (m.participantIds || []).includes(currentUser.userId)
    );
  }, [matches, currentUser]);

  const activeMyMatches = useMemo(() => myMatches.filter((m) => !m.isPast), [myMatches]);
  const pastMyMatches = useMemo(() => myMatches.filter((m) => m.isPast), [myMatches]);

  const displayedMatches = useMemo(() => {
    if (matchScope === 'mine') {
      return myMatchesFilter === 'past' ? pastMyMatches : activeMyMatches;
    }
    return matches;
  }, [matchScope, myMatchesFilter, matches, activeMyMatches, pastMyMatches]);

  const isOrganizer = Boolean(
    currentUser && summary && currentUser.userId === summary.organizerId
  );
  const isCaptainA = Boolean(
    currentUser && roster.some((r) => r.teamSide === 'A' && r.playerId === currentUser.userId && r.isCaptain)
  );
  const isCaptainB = Boolean(
    currentUser && roster.some((r) => r.teamSide === 'B' && r.playerId === currentUser.userId && r.isCaptain)
  );
  const canEditSide = (side) => isOrganizer || (side === 'A' ? isCaptainA : isCaptainB);
  const canManageAnySide = isOrganizer || isCaptainA || isCaptainB;
  const captainA = roster.find((r) => r.teamSide === 'A' && r.isCaptain) || null;
  const captainB = roster.find((r) => r.teamSide === 'B' && r.isCaptain) || null;

  const effectiveTeamSize = summary?.teamSize || 7;
  const formationOptions = getFormationNamesForSize(effectiveTeamSize);

  const teamARoster = roster.filter((r) => r.teamSide === 'A');
  const teamBRoster = roster.filter((r) => r.teamSide === 'B');

  const teamASlotMap = useMemo(
    () => mapRosterToUniversalGrid('A', teamARoster),
    [teamARoster]
  );
  const teamBSlotMap = useMemo(
    () => mapRosterToUniversalGrid('B', teamBRoster),
    [teamBRoster]
  );

  // Active teamSize slot IDs per team (placed cards + default empty template cards = exact effectiveTeamSize)
  const teamAActiveSet = useMemo(
    () =>
      buildActiveSlotIds(
        'A',
        effectiveTeamSize,
        teamASlotMap,
        summary?.teamAFormation || formationOptions[0],
        customSlotsBySide.A
      ),
    [effectiveTeamSize, teamASlotMap, summary?.teamAFormation, formationOptions, customSlotsBySide.A]
  );
  const teamBActiveSet = useMemo(
    () =>
      buildActiveSlotIds(
        'B',
        effectiveTeamSize,
        teamBSlotMap,
        summary?.teamBFormation || formationOptions[0],
        customSlotsBySide.B
      ),
    [effectiveTeamSize, teamBSlotMap, summary?.teamBFormation, formationOptions, customSlotsBySide.B]
  );

  // Automatic formation detection from active outfield slots (GK excluded, empty lines skipped)
  const teamAFormation = useMemo(
    () => computeAutoFormation(teamAActiveSet, summary?.teamAFormation || formationOptions[0]),
    [teamAActiveSet, summary?.teamAFormation, formationOptions]
  );
  const teamBFormation = useMemo(
    () => computeAutoFormation(teamBActiveSet, summary?.teamBFormation || formationOptions[0]),
    [teamBActiveSet, summary?.teamBFormation, formationOptions]
  );

  const teamAFormationSelectOpts = useMemo(
    () => (formationOptions.includes(teamAFormation) ? formationOptions : [teamAFormation, ...formationOptions]),
    [formationOptions, teamAFormation]
  );
  const teamBFormationSelectOpts = useMemo(
    () => (formationOptions.includes(teamBFormation) ? formationOptions : [teamBFormation, ...formationOptions]),
    [formationOptions, teamBFormation]
  );

  // Changing teamSize preserves existing positions & active custom slots, trimming/backfilling empty templates
  const handleTeamSizeChange = async (nextSize) => {
    if (!summary || !isOrganizer) return;
    setSavingTactics(true);
    try {
      const nextSetA = buildActiveSlotIds(
        'A',
        nextSize,
        teamASlotMap,
        teamAFormation,
        customSlotsBySide.A
      );
      const nextSetB = buildActiveSlotIds(
        'B',
        nextSize,
        teamBSlotMap,
        teamBFormation,
        customSlotsBySide.B
      );
      const nextFormA = computeAutoFormation(nextSetA, teamAFormation);
      const nextFormB = computeAutoFormation(nextSetB, teamBFormation);
      persistCustomSlots(summary.matchId, {
        A: [...nextSetA],
        B: [...nextSetB],
      });
      const updated = await api.updateMatchTactics(summary.matchId, {
        teamSize: Number(nextSize),
        teamAFormation: nextFormA,
        teamBFormation: nextFormB,
      });
      setDetail(updated);
      notify(
        'success',
        t(
          `${nextSize}v${nextSize} formatı kaydedildi; mevcut oyuncu dizilimi korundu.`,
          `${nextSize}v${nextSize} format saved; existing player positions preserved.`
        )
      );
      await loadMatches();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSavingTactics(false);
    }
  };

  // Selecting a preset updates active formation template slots and moves placed players onto them
  const handlePresetFormationChange = async (side, nextPreset) => {
    if (!summary || !canEditSide(side)) return;
    const targetIds = getPresetSlotIds(effectiveTeamSize, nextPreset);
    const currentRoster = side === 'A' ? teamARoster : teamBRoster;
    const nextFormA = side === 'A' ? nextPreset : teamAFormation;
    const nextFormB = side === 'B' ? nextPreset : teamBFormation;

    const nextCustom = {
      ...customSlotsBySide,
      [side]: targetIds,
    };
    persistCustomSlots(summary.matchId, nextCustom);

    setSavingTactics(true);
    try {
      const ordered = [...currentRoster].sort((a, b) => {
        const aGk = inferLineFromPos(a.tacticalPosition, a.preferredPosition) === 'GK' ? 0 : 1;
        const bGk = inferLineFromPos(b.tacticalPosition, b.preferredPosition) === 'GK' ? 0 : 1;
        return aGk - bGk;
      });
      for (let i = 0; i < Math.min(ordered.length, targetIds.length); i++) {
        const desiredKey = `${side}_${targetIds[i]}`;
        if (String(ordered[i].tacticalPosition || '').toUpperCase() !== desiredKey.toUpperCase()) {
          await api.assignMatchSlot(summary.matchId, {
            playerId: ordered[i].playerId,
            teamSide: side,
            slotKey: desiredKey,
          });
        }
      }
      const updated = await api.updateMatchTactics(summary.matchId, {
        teamSize: Number(effectiveTeamSize),
        teamAFormation: nextFormA,
        teamBFormation: nextFormB,
      });
      setDetail(updated);
      notify(
        'success',
        t(
          `${side === 'A' ? toTrUpper(summary.teamAName) : toTrUpper(summary.teamBName)} dizilişi ${nextPreset} olarak güncellendi.`,
          `${side === 'A' ? toTrUpper(summary.teamAName) : toTrUpper(summary.teamBName)} formation updated to ${nextPreset}.`
        )
      );
      await loadMatches();
    } catch (err) {
      notify('error', err.message);
      await loadDetail(summary.matchId);
    } finally {
      setSavingTactics(false);
    }
  };

  const commitCardDrop = async (side, sourceSlotKey, targetSlotKey, draggedOccupant) => {
    if (!summary || !canEditSide(side)) return;
    const sourceSlotId = sourceSlotKey.slice(2);
    const targetSlotId = targetSlotKey.slice(2);
    const currentActiveSet = side === 'A' ? teamAActiveSet : teamBActiveSet;
    const sideSlotMap = side === 'A' ? teamASlotMap : teamBSlotMap;
    const targetOccupant = sideSlotMap.get(targetSlotKey) || null;
    const isTargetActive = currentActiveSet.has(targetSlotId);

    // 1. Update active formation slots if card dropped onto an unused (+) FM grid circle
    let nextActiveIds = [...currentActiveSet];
    if (!isTargetActive) {
      nextActiveIds = nextActiveIds.filter((id) => id !== sourceSlotId);
      nextActiveIds.push(targetSlotId);
      persistCustomSlots(summary.matchId, {
        ...customSlotsBySide,
        [side]: nextActiveIds,
      });
    }
    const nextActiveSet = new Set(nextActiveIds);
    const nextSideAutoForm = computeAutoFormation(
      nextActiveSet,
      side === 'A' ? teamAFormation : teamBFormation
    );
    const nextFormA = side === 'A' ? nextSideAutoForm : teamAFormation;
    const nextFormB = side === 'B' ? nextSideAutoForm : teamBFormation;

    // 2. Optimistic roster update (swap / move player into target or vacate slot)
    let optimisticRoster = roster;
    if (draggedOccupant && targetOccupant) {
      // Placed <-> Placed swap
      optimisticRoster = roster.map((r) => {
        if (r.playerId === draggedOccupant.playerId) return { ...r, tacticalPosition: targetSlotKey };
        if (r.playerId === targetOccupant.playerId) return { ...r, tacticalPosition: sourceSlotKey };
        return r;
      });
    } else if (draggedOccupant) {
      // Placed -> Empty (active template or unused +)
      optimisticRoster = roster.map((r) =>
        r.playerId === draggedOccupant.playerId ? { ...r, tacticalPosition: targetSlotKey } : r
      );
    } else if (targetOccupant) {
      // Empty template dragged onto Placed outfield player -> move placed player to source empty slot
      optimisticRoster = roster.map((r) =>
        r.playerId === targetOccupant.playerId ? { ...r, tacticalPosition: sourceSlotKey } : r
      );
    }

    setDetail((prev) =>
      prev
        ? {
            ...prev,
            roster: optimisticRoster,
            summary: {
              ...prev.summary,
              teamAFormation: nextFormA,
              teamBFormation: nextFormB,
            },
          }
        : prev
    );

    // 3. Persist to backend API
    try {
      if (draggedOccupant && targetOccupant) {
        if (String(targetOccupant.tacticalPosition || '').toUpperCase() !== targetSlotKey.toUpperCase()) {
          await api.assignMatchSlot(summary.matchId, {
            playerId: targetOccupant.playerId,
            teamSide: side,
            slotKey: targetSlotKey,
          });
        }
        if (String(draggedOccupant.tacticalPosition || '').toUpperCase() !== sourceSlotKey.toUpperCase()) {
          await api.assignMatchSlot(summary.matchId, {
            playerId: draggedOccupant.playerId,
            teamSide: side,
            slotKey: sourceSlotKey,
          });
        }
        await api.assignMatchSlot(summary.matchId, {
          playerId: draggedOccupant.playerId,
          teamSide: side,
          slotKey: targetSlotKey,
        });
      } else if (draggedOccupant) {
        await api.assignMatchSlot(summary.matchId, {
          playerId: draggedOccupant.playerId,
          teamSide: side,
          slotKey: targetSlotKey,
        });
      } else if (targetOccupant) {
        await api.assignMatchSlot(summary.matchId, {
          playerId: targetOccupant.playerId,
          teamSide: side,
          slotKey: sourceSlotKey,
        });
      }

      const updated = await api.updateMatchTactics(summary.matchId, {
        teamSize: Number(effectiveTeamSize),
        teamAFormation: nextFormA,
        teamBFormation: nextFormB,
      });
      setDetail(updated);
      await loadMatches();
    } catch (err) {
      notify('error', err.message);
      await loadDetail(summary.matchId);
    }
  };

  const handleAssignSlot = async (playerId) => {
    if (!slotModal || !summary) return;
    setSavingSlot(true);
    try {
      const updated = await api.assignMatchSlot(summary.matchId, {
        playerId,
        teamSide: slotModal.side,
        slotKey: slotModal.slotKey,
      });
      setDetail(updated);
      setSlotModal(null);
      notify(
        'success',
        t('Oyuncu pozisyonu ve saha payları güncellendi.', 'Player position and split pitch fees updated.')
      );
      await loadMatches();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSavingSlot(false);
    }
  };

  const handleRemoveFromSlot = async (rosterId, moveToPool = false) => {
    if (!summary) return;
    setSavingSlot(true);
    try {
      const updated = await api.removeRosterPlayer(summary.matchId, rosterId, moveToPool);
      setDetail(updated);
      setSlotModal(null);
      notify(
        'success',
        moveToPool ? 'Oyuncu kadro havuzuna aktarıldı.' : 'Oyuncu kadrodan çıkarıldı.'
      );
      await loadMatches();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSavingSlot(false);
    }
  };

  const handleAssignCaptain = async (playerId, teamSide, nextIsCaptain) => {
    if (!summary || !isOrganizer) return;
    setBusyCaptainId(playerId);
    try {
      const updated = await api.assignMatchCaptain(summary.matchId, {
        playerId,
        teamSide,
        isCaptain: nextIsCaptain,
      });
      setDetail(updated);
      setSlotModal((prev) =>
        prev && prev.occupant && prev.occupant.playerId === playerId
          ? { ...prev, occupant: { ...prev.occupant, isCaptain: nextIsCaptain } }
          : prev
      );
      notify(
        'success',
        nextIsCaptain
          ? t(
              `${teamSide === 'A' ? toTrUpper(summary.teamAName) : toTrUpper(summary.teamBName)} takım kaptanı atandı.`,
              `${teamSide === 'A' ? toTrUpper(summary.teamAName) : toTrUpper(summary.teamBName)} team captain assigned.`
            )
          : t('Oyuncunun kaptanlığı kaldırıldı.', 'Player captaincy removed.')
      );
      await loadMatches();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyCaptainId(null);
    }
  };

  const handleAddFriendToPool = async () => {
    if (!summary || !poolAddPlayerId) return;
    setPoolBusy(true);
    try {
      const updated = await api.addPlayerToPool(summary.matchId, Number(poolAddPlayerId));
      setDetail(updated);
      setPoolAddPlayerId('');
      notify('success', 'Oyuncu kadro havuzuna eklendi.');
      await loadMatches();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setPoolBusy(false);
    }
  };

  const handleJoinPool = async () => {
    if (!summary) return;
    if (!currentUser) {
      notify('error', 'Kadro havuzuna katılmak için önce giriş yapmalısınız.');
      if (onOpenAuth) onOpenAuth('login');
      return;
    }
    setPoolBusy(true);
    try {
      const inv = activeInviteCode || summary.inviteCode || '';
      const updated = await api.joinMatchPool(summary.matchId, inv);
      setDetail(updated);
      notify(
        'success',
        t(
          'Kadro havuzuna katıldınız! Artık sahadaki boş slotlardan birine geçebilirsiniz.',
          'Joined the squad pool! You can now claim any open slot on the pitch.'
        )
      );
      await loadMatches();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setPoolBusy(false);
    }
  };

  const handleLeavePool = async (playerId) => {
    if (!summary || !currentUser) return;
    setPoolBusy(true);
    try {
      const updated = await api.leaveMatchPool(summary.matchId, playerId);
      setDetail(updated);
      notify(
        'success',
        playerId === currentUser.userId
          ? t('Kadro havuzundan ayrıldınız.', 'You left the squad pool.')
          : t('Oyuncu havuzdan çıkarıldı.', 'Player removed from the squad pool.')
      );
      await loadMatches();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setPoolBusy(false);
    }
  };

  const handleClaimEmptySlot = async (side, slotKey, badge) => {
    if (!summary) return;
    if (!currentUser) {
      if (onOpenAuth) onOpenAuth('login');
      return;
    }
    setSavingSlot(true);
    try {
      const inv = activeInviteCode || summary.inviteCode || '';
      const updated = await api.claimMatchSlot(summary.matchId, {
        teamSide: side,
        slotKey,
        inviteCode: inv || null,
      });
      setDetail(updated);
      notify(
        'success',
        t(
          `${side === 'A' ? summary.teamAName : summary.teamBName} • ${badge} slotuna geçtiniz.`,
          `Claimed ${badge} slot for ${side === 'A' ? summary.teamAName : summary.teamBName}.`
        )
      );
      await loadMatches();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSavingSlot(false);
    }
  };

  const handleCopyInviteLink = async () => {
    const code = summary?.inviteCode || activeInviteCode;
    if (!summary || !code) return;
    const shareUrl = `${window.location.origin}/?tab=matches&match=${summary.matchId}&invite=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify('success', t('Maç davet linki panoya kopyalandı!', 'Match invite link copied!'));
    } catch {
      notify('error', shareUrl);
    }
  };

  const handlePaymentChange = async (rosterId, paymentStatus) => {
    if (!isOrganizer) return;
    try {
      await api.updatePaymentStatus(rosterId, { paymentStatus });
      notify(
        'success',
        t(
          'Ödeme durumu güncellendi ve kişi başı ücretler yeniden hesaplandı.',
          'Payment status updated and per-player fees recalculated.'
        )
      );
      await loadDetail(summary.matchId);
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const openCompleteMatchModal = () => {
    if (!summary) return;
    setTeamAScore(summary.teamAScore ?? 0);
    setTeamBScore(summary.teamBScore ?? 0);
    const nextDraft = {};
    roster.forEach((r) => {
      nextDraft[r.playerId] = {
        attendanceStatus: r.attendanceStatus === 'Pending' ? 'Present' : r.attendanceStatus,
        goalsScored: r.goalsScored || 0,
        assists: r.assists || 0,
      };
    });
    setAttendanceDraft(nextDraft);
    setCompleteModalOpen(true);
  };

  const handleCompleteMatchSubmit = async (e) => {
    e.preventDefault();
    if (!summary || !isOrganizer) return;
    setCompletingMatch(true);
    try {
      const attendances = roster.map((r) => {
        const entry = attendanceDraft[r.playerId] || {};
        return {
          playerId: r.playerId,
          attendanceStatus: entry.attendanceStatus || 'Present',
          goalsScored: Number(entry.goalsScored || 0),
          assists: Number(entry.assists || 0),
        };
      });
      const updated = await api.completeMatch(summary.matchId, {
        teamAScore: Number(teamAScore),
        teamBScore: Number(teamBScore),
        captainId: currentUser?.userId || null,
        attendances,
      });
      setDetail(updated);
      setCompleteModalOpen(false);
      notify(
        'success',
        t(
          'Maç tamamlandı! Oyuncular artık 1.0–10.0 arası maç sonu puanı verebilir.',
          'Match completed! Players can now submit post-match ratings (1.0–10.0).'
        )
      );
      await loadMatches();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setCompletingMatch(false);
    }
  };

  const handleRatingsSubmit = async (e) => {
    e.preventDefault();
    if (!summary || !currentUser) return;
    const rateTargets = roster.filter(
      (r) => r.playerId !== currentUser.userId && r.attendanceStatus !== 'No-Show'
    );
    if (rateTargets.length === 0) return;

    setSavingRatings(true);
    try {
      const updated = await api.submitMatchRatings(summary.matchId, {
        mvpPlayerId: mvpVoteId,
        ratings: rateTargets.map((r) => ({
          reviewedPlayerId: r.playerId,
          rating10: Number(ratingDraft[r.playerId] ?? 7.5),
          comment: commentDraft[r.playerId] || null,
        })),
      });
      setDetail(updated);
      notify(
        'success',
        t(
          'Maç sonu puanlarınız kaydedildi; oyuncu OVR ve güvenilirlik dengeleri güncellendi.',
          'Post-match ratings saved; player OVR form and reliability updated.'
        )
      );
      await loadMatches();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSavingRatings(false);
    }
  };

  const pickerCandidates = useMemo(() => {
    if (!currentUser || !summary) return [];
    const byId = new Map();

    pool.forEach((p) => {
      byId.set(p.playerId, {
        userId: p.playerId,
        fullName: p.fullName,
        username: p.username || null,
        cardName: p.cardName || p.fullName.toUpperCase(),
        cardPosition: p.cardPosition || p.preferredPosition,
        preferredPosition: p.preferredPosition,
        overallRating: p.overallRating,
        selfBaseOvr: p.selfBaseOvr,
        ovrDelta: p.ovrDelta ?? 0,
        district: p.district || 'Buca',
        avatarUrl: p.avatarUrl,
        sourceTag: t('Kadro Havuzunda', 'In Squad Pool'),
      });
    });

    const selfProfile = players.find((p) => p.playerId === currentUser.userId);
    if (selfProfile && !byId.has(currentUser.userId)) {
      byId.set(currentUser.userId, {
        userId: currentUser.userId,
        fullName: currentUser.fullName,
        username: selfProfile?.username || currentUser.username || null,
        cardName: selfProfile?.cardName || currentUser.fullName.toUpperCase(),
        cardPosition:
          selfProfile?.cardPosition || currentUser.cardPosition || currentUser.preferredPosition,
        preferredPosition: selfProfile?.preferredPosition || currentUser.preferredPosition,
        overallRating: selfProfile?.overallRating || currentUser.overallRating || 70,
        selfBaseOvr: selfProfile?.selfBaseOvr ?? currentUser.selfBaseOvr,
        ovrDelta: selfProfile?.ovrDelta ?? currentUser.ovrDelta ?? 0,
        district: selfProfile?.district || currentUser.district || 'Buca',
        avatarUrl: selfProfile?.avatarUrl || currentUser.avatarUrl || null,
        sourceTag: t('Siz (Organizatör)', 'You (Organizer)'),
      });
    }

    friends.forEach((f) => {
      if (!byId.has(f.userId)) {
        byId.set(f.userId, {
          userId: f.userId,
          fullName: f.fullName,
          username: f.username || null,
          cardName: f.cardName || f.fullName.toUpperCase(),
          cardPosition: f.cardPosition || f.preferredPosition,
          preferredPosition: f.preferredPosition,
          overallRating: f.overallRating,
          selfBaseOvr: f.selfBaseOvr,
          ovrDelta: f.ovrDelta ?? 0,
          district: f.district,
          avatarUrl: f.avatarUrl,
          sourceTag: t('Arkadaş', 'Friend'),
        });
      }
    });

    roster.forEach((r) => {
      if (!byId.has(r.playerId)) {
        byId.set(r.playerId, {
          userId: r.playerId,
          fullName: r.fullName,
          cardName: r.cardName || r.fullName.toUpperCase(),
          cardPosition: r.cardPosition || r.preferredPosition,
          preferredPosition: r.preferredPosition,
          overallRating: r.overallRating,
          district: r.district || 'Buca',
          avatarUrl: r.avatarUrl,
          sourceTag: t('Kadroda Mevcut', 'On Pitch'),
        });
      }
    });

    return Array.from(byId.values());
  }, [currentUser, summary, players, friends, roster, pool, isEn]);

  // =========================================================================
  // VIEW 1: Match List ("Tüm Maçlar" vs "Maçlarım" → "Aktif / Geçmiş Maçlarım")
  // =========================================================================
  if (!selectedMatchId) {
    return (
      <SectionCard
        title={matchScope === 'mine' ? t('Maçlarım', 'My Matches') : t('Tüm Maçlar', 'All Matches')}
        subtitle={
          matchScope === 'mine'
            ? t(
                'Rezerve ettiğiniz veya kadrosunda bulunduğunuz aktif ve geçmiş maçlarınız.',
                'Active and past matches you booked or joined as a player.'
              )
            : t(
                'Platformdaki tüm halı saha maçlarını listeleyin; kadro ve yatay saha dizilişini açmak için bir maça tıklayın.',
                'Browse all scheduled matches; click any match to open its tactical squad board.'
              )
        }
        icon={<PitchIcon size={18} />}
        actions={
          matchScope === 'mine' ? (
            <div className="my-matches-tabs" role="tablist" aria-label={t('Maçlarım durum filtresi', 'My Matches filter')}>
              <button
                type="button"
                role="tab"
                aria-selected={myMatchesFilter === 'active'}
                className={`btn btn-sm ${
                  myMatchesFilter === 'active' ? 'btn-primary' : 'btn-outline'
                }`}
                onClick={() => setMyMatchesFilter('active')}
              >
                {t('Aktif Maçlarım', 'Active Matches')} ({activeMyMatches.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={myMatchesFilter === 'past'}
                className={`btn btn-sm ${
                  myMatchesFilter === 'past' ? 'btn-primary' : 'btn-outline'
                }`}
                onClick={() => setMyMatchesFilter('past')}
              >
                {t('Geçmiş Maçlarım', 'Past Matches')} ({pastMyMatches.length})
              </button>
            </div>
          ) : (
            <div className="section-actions">
              <Badge variant="neutral" className="tabular-nums">
                {matches.length} {t('Maç', 'Matches')}
              </Badge>
              {currentUser && onScopeChange && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => onScopeChange('mine')}
                >
                  {t('Maçlarıma Git', 'Go to My Matches')}
                </button>
              )}
            </div>
          )
        }
      >
        {loadingList ? (
          <div className="skeleton-card" style={{ height: '140px' }} />
        ) : matchScope === 'mine' && !currentUser ? (
          <EmptyState
            icon={<UsersIcon size={22} />}
            title={t('Maçlarınızı görmek için giriş yapın', 'Sign in to view your matches')}
            description={t(
              'Rezerve ettiğiniz veya kadrosunda yer aldığınız aktif ve geçmiş maçları burada görüntüleyebilirsiniz.',
              'View active and past matches you organized or played in.'
            )}
            actionLabel={t('Giriş Yap', 'Sign In')}
            onAction={() => onOpenAuth && onOpenAuth('login')}
          />
        ) : displayedMatches.length === 0 ? (
          <EmptyState
            icon={<PitchIcon size={22} />}
            title={
              matchScope === 'mine'
                ? myMatchesFilter === 'past'
                  ? t('Henüz geçmiş maçınız bulunmuyor', 'No past matches yet')
                  : t('Aktif maçınız bulunmuyor', 'No active matches')
                : t('Henüz kayıtlı maç bulunmuyor', 'No matches found')
            }
            description={
              matchScope === 'mine'
                ? t(
                    'Halı Sahalar sekmesinden rezervasyon yaptığınızda veya bir kadroya eklendiğinizde burada listelenir.',
                    'Matches appear here once you book a pitch slot or join a squad.'
                  )
                : t('Henüz oluşturulmuş bir halı saha maçı yok.', 'No turf matches have been scheduled yet.')
            }
          />
        ) : (
          <div className="match-list-stack">
            {displayedMatches.map((m) => {
              const isMineOrganizer = currentUser && m.organizerId === currentUser.userId;
              const isParticipant =
                currentUser && (m.participantIds || []).includes(currentUser.userId);
              const totalAssigned = m.teamACount + m.teamBCount;

              return (
                <article
                  key={m.matchId}
                  role="button"
                  tabIndex={0}
                  className="match-list-row"
                  onClick={() => setSelectedMatchId(m.matchId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedMatchId(m.matchId);
                    }
                  }}
                >
                  <div className="match-row-main">
                    <div className="match-row-title-line">
                      <h3 className="match-row-title">
                        {toTrUpper(m.teamAName)} <span className="match-vs-muted">vs</span>{' '}
                        {toTrUpper(m.teamBName)}
                      </h3>
                      <div className="match-row-badges">
                        <Badge variant="neutral" className="tabular-nums">
                          {m.capacityFormat}
                        </Badge>
                        {m.matchStatus === 'Completed' && m.teamAScore != null ? (
                          <Badge variant="brand" className="tabular-nums">
                            {t('Skor:', 'Score:')} {m.teamAScore} - {m.teamBScore}
                          </Badge>
                        ) : (
                          <Badge variant={m.isPast ? 'neutral' : 'brand'} dot>
                            {m.isPast ? t('Geçmiş Maç', 'Past Match') : t('Aktif Maç', 'Active Match')}
                          </Badge>
                        )}
                        {isMineOrganizer && (
                          <Badge variant="warning" icon={<ShieldIcon size={11} />}>
                            {t('Rezervasyon Sizin (Düzenlenebilir)', 'Your Booking (Editable)')}
                          </Badge>
                        )}
                        {!isMineOrganizer && isParticipant && (
                          <Badge variant="info">{t('Kadrodayım', 'In Squad')}</Badge>
                        )}
                      </div>
                    </div>

                    <div className="match-row-meta-line tabular-nums">
                      <span>
                        <MapPinIcon size={13} /> {m.facilityName} • {m.pitchName} ({m.district})
                      </span>
                      <span>
                        <CalendarIcon size={13} /> {m.reservationDate} • {m.startTime}–{m.endTime}
                      </span>
                      <span>
                        <UsersIcon size={13} /> {t('Rezerve Eden:', 'Organizer:')} <strong>{m.organizerName}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="match-row-right">
                    <div className="match-row-capacity tabular-nums">
                      <span className="match-cap-val">
                        {totalAssigned}/{m.maxPlayers}
                      </span>
                      <span className="match-cap-lbl">{t('Oyuncu', 'Players')}</span>
                    </div>
                    <span className="match-row-cta">
                      <span>{t('Kadro & Saha', 'Squad & Pitch')}</span>
                      <ChevronRightIcon size={16} />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </SectionCard>
    );
  }

  // =========================================================================
  // VIEW 2: Horizontal Football Pitch + Enlarged FUT Cards + Post-Match Ratings
  // =========================================================================
  const renderedTeams =
    pitchViewMode === 'both'
      ? [
          {
            side: 'A',
            name: summary?.teamAName || 'Ev Sahibi',
            formation: teamAFormation,
            slotMap: teamASlotMap,
            activeSet: teamAActiveSet,
            mirror: false,
            halfPitch: true,
          },
          {
            side: 'B',
            name: summary?.teamBName || 'Deplasman',
            formation: teamBFormation,
            slotMap: teamBSlotMap,
            activeSet: teamBActiveSet,
            mirror: true,
            halfPitch: true,
          },
        ]
      : pitchViewMode === 'B'
      ? [
          {
            side: 'B',
            name: summary?.teamBName || 'Deplasman',
            formation: teamBFormation,
            slotMap: teamBSlotMap,
            activeSet: teamBActiveSet,
            mirror: false,
            halfPitch: false,
          },
        ]
      : [
          {
            side: 'A',
            name: summary?.teamAName || 'Ev Sahibi',
            formation: teamAFormation,
            slotMap: teamASlotMap,
            activeSet: teamAActiveSet,
            mirror: false,
            halfPitch: false,
          },
        ];

  const handleCardPointerDown = (e, team, slot, occupant, fullKey, startStageX, startStageY) => {
    if (!canEditSide(team.side) || summary?.matchStatus === 'Completed') return;
    if (e.button !== undefined && e.button !== 0) return;
    // Fixed GK: an empty GK slot is anchored and not dragged off goal
    if (slot.lineKey === 'GK' && !occupant) return;

    dragRef.current = {
      pointerId: e.pointerId,
      side: team.side,
      halfPitch: team.halfPitch,
      mirror: team.mirror,
      sourceSlotKey: fullKey,
      sourceSlot: slot,
      occupant,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startXPct: startStageX,
      startYPct: startStageY,
      currentXPct: startStageX,
      currentYPct: startStageY,
      hoveredSlotKey: null,
      active: false,
    };

    const onPointerMove = (moveEvent) => {
      const d = dragRef.current;
      if (!d || moveEvent.pointerId !== d.pointerId) return;

      const movedPx = Math.hypot(
        moveEvent.clientX - d.startClientX,
        moveEvent.clientY - d.startClientY
      );
      if (!d.active && movedPx < 7) return;

      if (!d.active) {
        d.active = true;
        suppressClickRef.current = true;
      }

      const stageEl = pitchStageRef.current;
      if (!stageEl) return;
      const rect = stageEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const pctX = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      const pctY = ((moveEvent.clientY - rect.top) / rect.height) * 100;

      let nextHover = null;
      const inBounds = pctX >= -3 && pctX <= 103 && pctY >= -3 && pctY <= 103;
      const inSideHalf =
        !d.halfPitch || (d.side === 'A' ? pctX <= 53 : pctX >= 47);

      if (inBounds && inSideHalf) {
        const sideSlotMap = d.side === 'A' ? teamASlotMap : teamBSlotMap;
        const sideActiveSet = d.side === 'A' ? teamAActiveSet : teamBActiveSet;
        const maxSnapPx = Math.max(95, Math.min(rect.width, rect.height) * 0.26);
        let bestDist = Infinity;

        UNIVERSAL_FM_GRID.forEach((cand) => {
          const candKey = `${d.side}_${cand.id}`;
          const candOccupant = sideSlotMap.get(candKey);
          // Goalkeeper fixed rules:
          // - Occupied GK only swaps 1-for-1 with another placed player (never empty slots).
          // - Dragging an empty outfield template never pulls a placed GK off goal.
          if (d.sourceSlot.lineKey === 'GK' && candKey !== d.sourceSlotKey && !candOccupant) {
            return;
          }
          if (!d.occupant && cand.lineKey === 'GK') {
            return;
          }

          const activeFwdCount =
            (sideActiveSet.has('FWD_LC') ? 1 : 0) + (sideActiveSet.has('FWD_RC') ? 1 : 0);
          const isCandActive = sideActiveSet.has(cand.id);
          const effY = getEffectiveSlotY(cand, isCandActive, activeFwdCount);
          const { stageX, stageY } = projectToStagePct(cand.x, effY, d.halfPitch, d.mirror);
          const cx = rect.left + (stageX / 100) * rect.width;
          const cy = rect.top + (stageY / 100) * rect.height;
          const distPx = Math.hypot(moveEvent.clientX - cx, moveEvent.clientY - cy);
          if (distPx <= maxSnapPx && distPx < bestDist) {
            bestDist = distPx;
            nextHover = candKey;
          }
        });
      }

      d.currentXPct = Math.max(2, Math.min(98, pctX));
      d.currentYPct = Math.max(4, Math.min(96, pctY));
      d.hoveredSlotKey = nextHover;
      setDragState({ ...d });
    };

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
    };

    const onPointerEnd = (endEvent) => {
      const d = dragRef.current;
      if (!d || endEvent.pointerId !== d.pointerId) return;
      cleanupListeners();
      dragRef.current = null;
      setDragState(null);

      if (!d.active) return;

      setTimeout(() => {
        suppressClickRef.current = false;
      }, 120);

      if (
        endEvent.type !== 'pointercancel' &&
        d.hoveredSlotKey &&
        d.hoveredSlotKey !== d.sourceSlotKey
      ) {
        commitCardDrop(d.side, d.sourceSlotKey, d.hoveredSlotKey, d.occupant);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
  };

  const myRosterEntry = currentUser
    ? roster.find((r) => r.playerId === currentUser.userId)
    : null;
  const myPoolEntry = currentUser
    ? pool.find((p) => p.playerId === currentUser.userId)
    : null;
  const isPlayerAccount = Boolean(
    currentUser && currentUser.role !== 'Admin' && currentUser.role !== 'Facility_Owner'
  );
  const isMatchActiveForJoin = Boolean(
    summary &&
      !summary.isPast &&
      summary.matchStatus !== 'Completed' &&
      summary.matchStatus !== 'Cancelled' &&
      summary.reservationStatus !== 'Cancelled'
  );
  const hasInviteOrMembership = Boolean(
    summary?.canJoinViaInvite ||
      activeInviteCode ||
      summary?.inviteCode ||
      myPoolEntry ||
      myRosterEntry ||
      isOrganizer
  );
  const canSelfClaimSlot = Boolean(
    isMatchActiveForJoin &&
      isPlayerAccount &&
      !isOrganizer &&
      (myPoolEntry || myRosterEntry || summary?.canJoinViaInvite || activeInviteCode)
  );
  const canRatePlayers = Boolean(
    summary?.matchStatus === 'Completed' &&
      myRosterEntry &&
      (myRosterEntry.attendanceStatus === 'Present' || myRosterEntry.attendanceStatus === 'Late')
  );
  const rateableTargets = roster.filter(
    (r) => currentUser && r.playerId !== currentUser.userId && r.attendanceStatus !== 'No-Show'
  );

  return (
    <div>
      <div className="detail-topbar">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setSelectedMatchId(null)}
        >
          <ArrowLeftIcon size={15} />
          <span>
            {matchScope === 'mine'
              ? t('Maçlarıma Dön', 'Back to My Matches')
              : t('Maç Listesine Dön', 'Back to Matches')}
          </span>
        </button>

        <div className="detail-topbar-actions">
          {summary && (
            <>
              {isMatchActiveForJoin && (summary.inviteCode || activeInviteCode) && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleCopyInviteLink}
                >
                  <CopyIcon size={14} />
                  <span>{t('Davet Linkini Kopyala', 'Copy Invite Link')}</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={exportingStory}
                onClick={async () => {
                  setExportingStory(true);
                  try {
                    await exportMatchSquadStoryPng({
                      summary,
                      teamA: {
                        side: 'A',
                        formation: teamAFormation,
                        slotMap: teamASlotMap,
                        activeSet: teamAActiveSet,
                      },
                      teamB: {
                        side: 'B',
                        formation: teamBFormation,
                        slotMap: teamBSlotMap,
                        activeSet: teamBActiveSet,
                      },
                      viewMode: pitchViewMode,
                      effectiveTeamSize,
                      universalGrid: UNIVERSAL_FM_GRID,
                      getEffectiveSlotY,
                      lang,
                    });
                    notify(
                      'success',
                      t(
                        'Maç kadrosu Story / WhatsApp (PNG) olarak indirildi.',
                        'Match squad downloaded as Story / WhatsApp PNG.'
                      )
                    );
                  } catch (err) {
                    notify('error', err?.message || t('Kadro görseli oluşturulamadı.', 'Could not generate squad image.'));
                  } finally {
                    setExportingStory(false);
                  }
                }}
              >
                <DownloadIcon size={14} />
                <span>
                  {exportingStory
                    ? t('Hazırlanıyor...', 'Exporting...')
                    : t('Story / Kadro İndir', 'Download Story PNG')}
                </span>
              </button>
              {summary.matchStatus === 'Completed' ? (
                <Badge variant="brand" icon={<TrophyIcon size={12} />} className="tabular-nums">
                  {t('Tamamlandı', 'Completed')} ({summary.teamAScore ?? 0} : {summary.teamBScore ?? 0})
                </Badge>
              ) : isOrganizer ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={openCompleteMatchModal}
                >
                  <CheckCircleIcon size={14} />
                  <span>{t('Maçı Bitir & Skoru Kaydet', 'Complete Match & Save Score')}</span>
                </button>
              ) : null}
              {!isOrganizer && !isCaptainA && !isCaptainB && (
                <Badge variant="neutral" icon={<LockIcon size={12} />}>
                  {t('Salt Okunur • Organizatör:', 'Read-Only • Organizer:')} {summary.organizerName}
                </Badge>
              )}
              {!isOrganizer && (isCaptainA || isCaptainB) && (
                <Badge variant="warning" icon={<StarIcon size={12} />}>
                  {t('Kaptan', 'Captain')} (
                  {isCaptainA && isCaptainB
                    ? 'A & B'
                    : isCaptainA
                    ? toTrUpper(summary.teamAName)
                    : toTrUpper(summary.teamBName)}
                  )
                </Badge>
              )}
            </>
          )}
        </div>
      </div>

      {loadingDetail || !summary ? (
        <div className="skeleton-card" style={{ height: '420px' }} />
      ) : (
        <>
          <section className="section-card">
            {/* Broadcast Stadium Team Matchup Board Above Pitch (ONLY team/view selector) */}
            <div className="pitch-matchup-board" role="region" aria-label="Maç takım seçici panosu">
              <button
                type="button"
                className={`matchup-wing matchup-wing--a ${
                  pitchViewMode === 'A'
                    ? 'is-selected'
                    : pitchViewMode === 'both'
                    ? 'is-active'
                    : 'is-dimmed'
                }`}
                aria-pressed={pitchViewMode === 'A'}
                onClick={() => setPitchViewMode(pitchViewMode === 'A' ? 'both' : 'A')}
              >
                <div className="matchup-team-name">{toTrUpper(summary.teamAName)}</div>
                <div className="matchup-meta-pills tabular-nums">
                  <span className="matchup-pill">
                    {Number(summary.teamAAvgRating).toFixed(1)} OVR
                  </span>
                  <span className="matchup-pill">
                    {teamARoster.length}/{effectiveTeamSize}
                  </span>
                </div>
              </button>

              <button
                type="button"
                className={`matchup-center-vs tabular-nums ${
                  pitchViewMode === 'both' ? 'is-selected is-active' : 'is-dimmed'
                }`}
                aria-pressed={pitchViewMode === 'both'}
                onClick={() => setPitchViewMode('both')}
                title="Tam saha (A vs B) görünümüne geç"
              >
                {summary.matchStatus === 'Completed' ? (
                  <div className="matchup-final-score">
                    {summary.teamAScore ?? 0}
                    <span>:</span>
                    {summary.teamBScore ?? 0}
                  </div>
                ) : (
                  <span className="matchup-vs-text">VS</span>
                )}
              </button>

              <button
                type="button"
                className={`matchup-wing matchup-wing--b ${
                  pitchViewMode === 'B'
                    ? 'is-selected'
                    : pitchViewMode === 'both'
                    ? 'is-active'
                    : 'is-dimmed'
                }`}
                aria-pressed={pitchViewMode === 'B'}
                onClick={() => setPitchViewMode(pitchViewMode === 'B' ? 'both' : 'B')}
              >
                <div className="matchup-team-name">{toTrUpper(summary.teamBName)}</div>
                <div className="matchup-meta-pills tabular-nums">
                  <span className="matchup-pill">
                    {Number(summary.teamBAvgRating).toFixed(1)} OVR
                  </span>
                  <span className="matchup-pill">
                    {teamBRoster.length}/{effectiveTeamSize}
                  </span>
                </div>
              </button>
            </div>

            {/* Horizontal Football Pitch Squad Board (Default teamSize cards + 23-slot FM drag-drop) */}
            <div
              ref={pitchStageRef}
              className={`horizontal-pitch-stage ${
                pitchViewMode === 'both' ? 'horizontal-pitch-stage--both' : ''
              } ${effectiveTeamSize >= 9 ? 'horizontal-pitch-stage--dense' : ''} ${
                dragState ? 'is-dragging-active' : ''
              }`}
            >
              <svg
                className="horizontal-pitch-svg"
                viewBox="0 0 1200 675"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {Array.from({ length: 12 }).map((_, idx) => (
                  <rect
                    key={idx}
                    x={idx * 100}
                    y="0"
                    width="100"
                    height="675"
                    fill={idx % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)'}
                  />
                ))}
                <rect
                  x="26"
                  y="24"
                  width="1148"
                  height="627"
                  rx="8"
                  fill="none"
                  stroke="rgba(255,255,255,0.52)"
                  strokeWidth="3"
                />
                <line
                  x1="600"
                  y1="24"
                  x2="600"
                  y2="651"
                  stroke="rgba(255,255,255,0.5)"
                  strokeWidth="3"
                />
                <circle
                  cx="600"
                  cy="337.5"
                  r="82"
                  fill="none"
                  stroke="rgba(255,255,255,0.5)"
                  strokeWidth="3"
                />
                <circle cx="600" cy="337.5" r="5" fill="rgba(255,255,255,0.75)" />

                {/* Left Penalty Area & Goal */}
                <rect x="26" y="150" width="162" height="375" fill="none" stroke="rgba(255,255,255,0.48)" strokeWidth="2.5" />
                <rect x="26" y="242" width="56" height="191" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" />
                <rect x="10" y="285" width="16" height="105" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2.5" />
                <path d="M 188 265 A 78 78 0 0 1 188 410" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" />

                {/* Right Penalty Area & Goal */}
                <rect x="1012" y="150" width="162" height="375" fill="none" stroke="rgba(255,255,255,0.48)" strokeWidth="2.5" />
                <rect x="1118" y="242" width="56" height="191" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" />
                <rect x="1174" y="285" width="16" height="105" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2.5" />
                <path d="M 1012 265 A 78 78 0 0 0 1012 410" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" />

                {/* Corner Arcs */}
                <path d="M 26 42 A 18 18 0 0 0 44 24" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" />
                <path d="M 1156 24 A 18 18 0 0 0 1174 42" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" />
                <path d="M 26 633 A 18 18 0 0 1 44 651" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" />
                <path d="M 1156 651 A 18 18 0 0 1 1174 633" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" />
              </svg>

              {/* Temporary dashed circular (+) targets ONLY for unused FM grid spots during active drag */}
              {renderedTeams.map((team) =>
                UNIVERSAL_FM_GRID.map((slot) => {
                  if (team.activeSet.has(slot.id)) return null;
                  const fullKey = `${team.side}_${slot.id}`;

                  const activeFwdCount =
                    (team.activeSet.has('FWD_LC') ? 1 : 0) + (team.activeSet.has('FWD_RC') ? 1 : 0);
                  const effY = getEffectiveSlotY(slot, false, activeFwdCount);
                  const { stageX, stageY } = projectToStagePct(
                    slot.x,
                    effY,
                    team.halfPitch,
                    team.mirror
                  );

                  const isDragForThisSide = Boolean(dragState && dragState.side === team.side);
                  const isValidForDragged =
                    isDragForThisSide &&
                    (dragState.sourceSlot.lineKey !== 'GK' || slot.lineKey === 'GK');
                  const isNearest = Boolean(isValidForDragged && dragState.hoveredSlotKey === fullKey);

                  return (
                    <div
                      key={`plus_${fullKey}`}
                      className={`fm-grid-plus-slot ${isValidForDragged ? 'is-drag-visible' : ''} ${
                        isNearest ? 'is-nearest-target' : ''
                      }`}
                      style={{ left: `${stageX}%`, top: `${stageY}%` }}
                      aria-hidden="true"
                    >
                      <span className="fm-grid-plus-circle">+</span>
                    </div>
                  );
                })
              )}

              {/* Active teamSize pitch cards (placed FutPlayerCards + default empty template cards) */}
              {renderedTeams.map((team) => {
                const activeFwdCount =
                  (team.activeSet.has('FWD_LC') ? 1 : 0) + (team.activeSet.has('FWD_RC') ? 1 : 0);

                return UNIVERSAL_FM_GRID.map((slot) => {
                  if (!team.activeSet.has(slot.id)) return null;
                  const fullKey = `${team.side}_${slot.id}`;
                  const occupant = team.slotMap.get(fullKey) || null;

                  const effY = getEffectiveSlotY(slot, true, activeFwdCount);
                  const { stageX, stageY } = projectToStagePct(
                    slot.x,
                    effY,
                    team.halfPitch,
                    team.mirror
                  );

                  const isBeingDragged = Boolean(dragState && dragState.sourceSlotKey === fullKey);
                  const isSwapTarget =
                    dragState?.hoveredSlotKey === fullKey && !isBeingDragged;
                  const renderLeft = isBeingDragged ? dragState.currentXPct : stageX;
                  const renderTop = isBeingDragged ? dragState.currentYPct : stageY;
                  const hasRating =
                    summary.matchStatus === 'Completed' && occupant?.matchRatingCount > 0;

                  const nodeKey = occupant ? `placed_${occupant.playerId}` : `empty_${fullKey}`;

                  const slotContent = (
                    <>
                      <div className="pitch-slot-card-shell">
                        {occupant ? (
                          <FutPlayerCard player={occupant} maxWidth={160} />
                        ) : (
                          <img
                            src="/fifa-card-empty.png"
                            alt={`Boş ${slot.badge} slotu`}
                            className="empty-fut-card-img"
                            draggable={false}
                          />
                        )}
                      </div>
                      <span className="slot-pos-pill tabular-nums">
                        {slot.badge}
                        {occupant?.isCaptain ? ' ★' : ''}
                        {hasRating ? ` • ${Number(occupant.matchAvgRating10).toFixed(1)}` : ''}
                      </span>
                    </>
                  );

                  if (canEditSide(team.side) && summary.matchStatus !== 'Completed') {
                    return (
                      <button
                        key={nodeKey}
                        type="button"
                        className={`pitch-slot-node pitch-slot-node--interactive ${
                          occupant ? 'is-filled' : 'is-empty'
                        } ${isBeingDragged ? 'is-dragging' : ''} ${
                          isSwapTarget ? 'is-swap-target' : ''
                        }`}
                        style={{ left: `${renderLeft}%`, top: `${renderTop}%` }}
                        title={
                          occupant
                            ? `${occupant.fullName} (${slot.badge}) — Sürükle veya tıklayarak düzenle`
                            : `${toTrUpper(team.name)} • ${slot.badge} pozisyonuna arkadaş ekle veya sürükle`
                        }
                        onPointerDown={(e) =>
                          handleCardPointerDown(e, team, slot, occupant, fullKey, stageX, stageY)
                        }
                        onClick={() => {
                          if (suppressClickRef.current) return;
                          setSlotModal({
                            side: team.side,
                            teamName: team.name,
                            slotKey: fullKey,
                            badge: slot.badge,
                            occupant,
                          });
                        }}
                      >
                        {slotContent}
                      </button>
                    );
                  }

                  if (!occupant && canSelfClaimSlot) {
                    return (
                      <button
                        key={nodeKey}
                        type="button"
                        disabled={savingSlot}
                        className="pitch-slot-node pitch-slot-node--interactive is-empty"
                        style={{ left: `${stageX}%`, top: `${stageY}%` }}
                        title={`${toTrUpper(team.name)} • ${slot.badge} boş pozisyonuna geç`}
                        onClick={() => handleClaimEmptySlot(team.side, fullKey, slot.badge)}
                      >
                        {slotContent}
                      </button>
                    );
                  }

                  return (
                    <div
                      key={nodeKey}
                      className={`pitch-slot-node ${occupant ? 'is-filled' : 'is-empty'}`}
                      style={{ left: `${stageX}%`, top: `${stageY}%` }}
                    >
                      {slotContent}
                    </div>
                  );
                });
              })}
            </div>

            {/* Tactical Size & Formation Toolbar — directly BELOW pitch */}
            <div className="tactical-toolbar tactical-toolbar--below">
              <div className="field-group">
                <label htmlFor="match-team-size" className="field-label">
                  {t('Maç Formatı (Kaç Kişilik)', 'Match Format (Players/Side)')}
                </label>
                <select
                  id="match-team-size"
                  className="select"
                  disabled={!isOrganizer || savingTactics || summary.matchStatus === 'Completed'}
                  value={effectiveTeamSize}
                  onChange={(e) => handleTeamSizeChange(Number(e.target.value))}
                >
                  {teamSizeOptions.map((opt) => (
                    <option key={opt.size} value={opt.size}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="form-a-select" className="field-label">
                  {toTrUpper(summary.teamAName)} {t('Dizilişi', 'Formation')}
                </label>
                <select
                  id="form-a-select"
                  className="select"
                  disabled={!canEditSide('A') || savingTactics || summary.matchStatus === 'Completed'}
                  value={teamAFormation}
                  onChange={(e) => handlePresetFormationChange('A', e.target.value)}
                >
                  {teamAFormationSelectOpts.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="form-b-select" className="field-label">
                  {toTrUpper(summary.teamBName)} {t('Dizilişi', 'Formation')}
                </label>
                <select
                  id="form-b-select"
                  className="select"
                  disabled={!canEditSide('B') || savingTactics || summary.matchStatus === 'Completed'}
                  value={teamBFormation}
                  onChange={(e) => handlePresetFormationChange('B', e.target.value)}
                >
                  {teamBFormationSelectOpts.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Squad Pool Panel — directly BELOW formation toolbar */}
            {isMatchActiveForJoin && (
              <div className="squad-pool-panel squad-pool-panel--below">
                <div className="squad-pool-head">
                  <div>
                    <div className="squad-pool-title">
                      <UsersIcon size={16} />
                      <span>
                        {t('Kadro Havuzu', 'Squad Pool')} ({pool.length})
                      </span>
                    </div>
                    <p className="section-subtitle">
                      {myPoolEntry
                        ? t(
                            'Havuzdasınız! Sahadaki boş (+) slotlardan birine tıklayarak doğrudan kadroya geçebilirsiniz.',
                            'You are in the pool! Click any open (+) slot on the pitch to claim your spot.'
                          )
                        : myRosterEntry
                        ? t(
                            'Sahadasınız. İsterseniz başka bir boş (+) slota geçebilir veya havuza çekilebilirsiniz.',
                            'You are on the pitch. Switch to another open (+) slot or move to the pool anytime.'
                          )
                        : t(
                            'Maç davet linkiyle kadro havuzuna katılıp ardından sahadaki boş bir slota geçebilirsiniz.',
                            'Join the squad pool via invite link and pick an available slot on the pitch.'
                          )}
                    </p>
                  </div>

                  <div className="squad-pool-actions">
                    {(summary.inviteCode || activeInviteCode) && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={handleCopyInviteLink}
                      >
                        <CopyIcon size={14} />
                        <span>{t('Maç Linkini Paylaş', 'Share Match Link')}</span>
                      </button>
                    )}

                    {!currentUser && hasInviteOrMembership && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onOpenAuth && onOpenAuth('login')}
                      >
                        <UserPlusIcon size={14} />
                        <span>{t('Giriş Yap & Havuza Katıl', 'Sign In & Join Pool')}</span>
                      </button>
                    )}

                    {isPlayerAccount && !myPoolEntry && !myRosterEntry && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={poolBusy}
                        onClick={handleJoinPool}
                      >
                        <UserPlusIcon size={14} />
                        <span>
                          {poolBusy
                            ? t('Katılınıyor...', 'Joining...')
                            : t('Kadro Havuzuna Katıl', 'Join Squad Pool')}
                        </span>
                      </button>
                    )}

                    {isPlayerAccount && myRosterEntry && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={poolBusy}
                        onClick={handleJoinPool}
                      >
                        <span>{t('Havuza Geç', 'Move to Pool')}</span>
                      </button>
                    )}

                    {isPlayerAccount && myPoolEntry && (
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        disabled={poolBusy}
                        onClick={() => handleLeavePool(currentUser.userId)}
                      >
                        <TrashIcon size={13} />
                        <span>{t('Havuzdan Ayrıl', 'Leave Pool')}</span>
                      </button>
                    )}
                  </div>
                </div>

                {canManageAnySide && (() => {
                  const poolableFriends = friends.filter(
                    (f) =>
                      !pool.some((p) => p.playerId === f.userId) &&
                      !roster.some((r) => r.playerId === f.userId)
                  );
                  if (poolableFriends.length === 0) return null;
                  return (
                    <div className="pool-add-friend-bar">
                      <select
                        aria-label={t('Havuza eklenecek arkadaş', 'Friend to add to pool')}
                        className="select select-sm"
                        value={poolAddPlayerId}
                        onChange={(e) => setPoolAddPlayerId(e.target.value)}
                      >
                        <option value="">
                          {t('Arkadaşlarından havuza oyuncu seç...', 'Select a friend to add to pool...')}
                        </option>
                        {poolableFriends.map((f) => (
                          <option key={f.userId} value={f.userId}>
                            {f.fullName} (@{f.username}) • {f.overallRating} OVR
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={poolBusy || !poolAddPlayerId}
                        onClick={handleAddFriendToPool}
                      >
                        <UserPlusIcon size={13} />
                        <span>{t('Havuza Ekle', 'Add to Pool')}</span>
                      </button>
                    </div>
                  );
                })()}

                {pool.length > 0 && (
                  <div className="squad-pool-chips">
                    {pool.map((p) => (
                      <div key={p.playerId} className="squad-pool-chip">
                        <div className="friend-avatar-box">
                          {p.avatarUrl ? (
                            <img src={p.avatarUrl} alt={p.fullName} />
                          ) : (
                            <span>{p.overallRating}</span>
                          )}
                        </div>
                        <div className="squad-pool-chip-meta">
                          <strong>{p.fullName}</strong>
                          <span className="tabular-nums">
                            {p.cardPosition || p.preferredPosition} • {p.overallRating} OVR
                          </span>
                        </div>
                        {canManageAnySide && (
                          <button
                            type="button"
                            className="banner-close"
                            title={t('Havuzdan çıkar', 'Remove from pool')}
                            aria-label={`${p.fullName} ${t('havuzdan çıkar', 'remove from pool')}`}
                            onClick={() => handleLeavePool(p.playerId)}
                          >
                            <XIcon size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Post-Match 1.0 - 10.0 Peer Rating & Calibration Panel */}
          {summary.matchStatus === 'Completed' && (
            <SectionCard
              title={t(
                'Maç Sonu Oyuncu Puanlaması (1.0 – 10.0) & Reyting Kalibrasyonu',
                'Post-Match Player Ratings (1.0 – 10.0) & OVR Calibration'
              )}
              subtitle={t(
                'Maç sonrası verilen puanlar, oyuncuların kendi belirlediği kart iddiasıyla karşılaştırılarak OVR ve Güvenilirlik puanlarını dengeli biçimde günceller.',
                'Peer ratings are compared against each player’s self-declared card OVR to calibrate form (-2..+2) and reliability.'
              )}
              icon={<StarIcon size={18} />}
              actions={
                <div className="section-actions">
                  <Badge variant="brand" className="tabular-nums">
                    {t('Final Skoru:', 'Final Score:')} {summary.teamAName} {summary.teamAScore ?? 0} -{' '}
                    {summary.teamBScore ?? 0} {summary.teamBName}
                  </Badge>
                  {summary.mvpName && (
                    <Badge variant="warning" icon={<TrophyIcon size={12} />}>
                      MVP: {summary.mvpName}
                    </Badge>
                  )}
                </div>
              }
            >
              {canRatePlayers && rateableTargets.length > 0 ? (
                <form onSubmit={handleRatingsSubmit}>
                  <div className="post-match-rating-grid">
                    {rateableTargets.map((r) => {
                      const val = Number(ratingDraft[r.playerId] ?? 7.5);
                      const expected10 = (Number(r.selfBaseOvr ?? r.overallRating) / 10).toFixed(1);
                      const isMvp = mvpVoteId === r.playerId;

                      return (
                        <div key={r.playerId} className="rating-player-card">
                          <div className="rating-player-head">
                            <div className="friend-row-left">
                              <div className="friend-avatar-box">
                                {r.avatarUrl ? (
                                  <img src={r.avatarUrl} alt={r.fullName} />
                                ) : (
                                  <span>{r.overallRating}</span>
                                )}
                              </div>
                              <div>
                                <div className="friend-row-name">
                                  {r.fullName}{' '}
                                  {r.username && <span className="username-handle">@{r.username}</span>}{' '}
                                  <Badge variant="neutral">{r.cardPosition || r.preferredPosition}</Badge>{' '}
                                  <OvrFormDelta player={r} />
                                </div>
                                <div className="friend-row-meta tabular-nums">
                                  {t('Kart İddiası:', 'Self OVR:')} {r.selfBaseOvr} OVR (
                                  {t('Beklenen:', 'Expected:')} {expected10}/10)
                                </div>
                              </div>
                            </div>

                            <div className="rating-card-right">
                              <div className="rating-num-wrap">
                                <input
                                  type="number"
                                  min={1}
                                  max={10}
                                  step={0.1}
                                  aria-label={`${r.fullName} numeric rating`}
                                  className="rating-num-input tabular-nums"
                                  value={val}
                                  onChange={(e) => {
                                    const parsed = parseFloat(e.target.value);
                                    if (!Number.isFinite(parsed)) return;
                                    const clamped = Math.round(Math.min(10, Math.max(1, parsed)) * 10) / 10;
                                    setRatingDraft((prev) => ({
                                      ...prev,
                                      [r.playerId]: clamped,
                                    }));
                                  }}
                                />
                                <span className="rating-num-suffix">/ 10</span>
                              </div>
                              <button
                                type="button"
                                className={`btn btn-sm mvp-vote-btn ${
                                  isMvp ? 'btn-primary' : 'btn-outline'
                                }`}
                                onClick={() => setMvpVoteId(isMvp ? null : r.playerId)}
                                title={t("Maçın MVP'si olarak seç", 'Vote as Match MVP')}
                              >
                                <StarIcon size={13} filled={isMvp} />
                                <span>MVP</span>
                              </button>
                            </div>
                          </div>

                          <input
                            type="range"
                            min={1}
                            max={10}
                            step={0.1}
                            value={val}
                            aria-label={`${r.fullName} match rating`}
                            className="metric-range"
                            onChange={(e) =>
                              setRatingDraft((prev) => ({
                                ...prev,
                                [r.playerId]: Number(e.target.value),
                              }))
                            }
                          />

                          <input
                            type="text"
                            maxLength={200}
                            className="input input-sm"
                            placeholder={t('Kısa performans notu (opsiyonel)...', 'Short performance note (optional)...')}
                            value={commentDraft[r.playerId] || ''}
                            onChange={(e) =>
                              setCommentDraft((prev) => ({
                                ...prev,
                                [r.playerId]: e.target.value,
                              }))
                            }
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="calibration-helper-bar">
                    <span className="section-subtitle">
                      {t(
                        'Ör. kendisine 95 OVR veren bir oyuncunun bu iddiayı tutturması için maçlarda ~9.5 ortalama alması gerekir; altındaki veya üstündeki ortalamalar form durumuna göre OVR (-2..+2) ve Güvenilirlik (-8..+3) puanını kalibre eder.',
                        'Example: a player claiming 95 OVR needs ~9.5/10 average performance to match it; variance gently calibrates OVR (-2..+2) and Reliability (-8..+3).'
                      )}
                    </span>
                    <button type="submit" className="btn btn-primary" disabled={savingRatings}>
                      <CheckCircleIcon size={16} />
                      <span>
                        {savingRatings
                          ? t('Puanlar Kaydediliyor...', 'Saving Ratings...')
                          : t('Maç Puanlarını Kaydet', 'Submit Match Ratings')}
                      </span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rating-readonly-note">
                  {currentUser
                    ? t(
                        'Yalnızca bu maçta kadroda aktif oynayan (Katıldı / Geç Geldi) oyuncular diğer oyuncuları puanlayabilir.',
                        'Only active participants (Present / Late) from this match can submit peer ratings.'
                      )
                    : t(
                        'Maç sonu puanlaması yapmak için maça katılan hesabınızla giriş yapın.',
                        'Sign in with a participating player account to submit post-match ratings.'
                      )}
                </div>
              )}

              {/* Post-Match Performance & Calibration Summary Table */}
              {roster.length > 0 && (
                <div className="data-table-wrap" style={{ marginTop: '16px' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('Oyuncu', 'Player')}</th>
                        <th>{t('Katılım', 'Attendance')}</th>
                        <th className="text-right">{t('Gol / Asist', 'Goals / Assists')}</th>
                        <th className="text-right">{t('Kart İddiası', 'Self OVR')}</th>
                        <th className="text-right">{t('Maç Puanı Ort.', 'Match Avg')}</th>
                        <th className="text-right">{t('Kalibre OVR', 'Calibrated OVR')}</th>
                        <th className="text-right">{t('Güvenilirlik', 'Reliability')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {roster.map((r) => (
                        <tr key={r.rosterId}>
                          <td>
                            <strong>{r.fullName}</strong>{' '}
                            {summary.mvpName === r.fullName && (
                              <Badge variant="warning" icon={<TrophyIcon size={11} />}>
                                MVP
                              </Badge>
                            )}
                          </td>
                          <td>
                            <Badge
                              variant={
                                r.attendanceStatus === 'No-Show'
                                  ? 'danger'
                                  : r.attendanceStatus === 'Present'
                                  ? 'brand'
                                  : 'neutral'
                              }
                            >
                              {r.attendanceStatus === 'Present'
                                ? t('Katıldı', 'Present')
                                : r.attendanceStatus === 'Late'
                                ? t('Geç Geldi', 'Late')
                                : r.attendanceStatus === 'No-Show'
                                ? t('Gelmedi', 'No-Show')
                                : t('Bekleniyor', 'Pending')}
                            </Badge>
                          </td>
                          <td className="text-right tabular-nums">
                            {r.goalsScored}G • {r.assists}A
                          </td>
                          <td className="text-right tabular-nums">
                            {r.selfBaseOvr} ({(Number(r.selfBaseOvr) / 10).toFixed(1)}/10)
                          </td>
                          <td className="text-right tabular-nums">
                            {r.matchRatingCount > 0 ? (
                              <strong>
                                {Number(r.matchAvgRating10).toFixed(1)} / 10 ({r.matchRatingCount}{' '}
                                {t('oy', 'votes')})
                              </strong>
                            ) : (
                              t('Henüz oylanmadı', 'Not rated yet')
                            )}
                          </td>
                          <td className="text-right tabular-nums">
                            <span className="ovr-with-delta">
                              <Badge variant="brand">{r.overallRating} OVR</Badge>
                              <OvrFormDelta player={r} />
                            </span>
                          </td>
                          <td className="text-right tabular-nums">
                            <strong>{isEn ? `${r.reliabilityScore}%` : `%${r.reliabilityScore}`}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
          )}

          {/* Roster & Split-Fee Summary Table */}
          <SectionCard
            title={t('Maç Kadrosu & Kişi Başı Saha Payı', 'Match Roster & Split Pitch Fee')}
            subtitle={
              isOrganizer
                ? t(
                    'Saha ücreti kadrodaki oyunculara otomatik bölüştürülür; ödeme durumlarını buradan işaretleyebilirsiniz.',
                    'The pitch fee is automatically split across the roster; track each player’s payment status here.'
                  )
                : t(
                    'Kadrodaki oyuncular ve güncel saha ücreti paylaşımı.',
                    'Active squad roster and current per-player fee split.'
                  )
            }
            icon={<WalletIcon size={18} />}
            actions={
              <Badge variant="neutral" className="tabular-nums">
                {t('Toplam:', 'Total:')} {Number(summary.totalPrice).toFixed(0)} ₺ • {roster.length}/
                {summary.maxPlayers} {t('Oyuncu', 'Players')}
              </Badge>
            }
          >
            {roster.length === 0 ? (
              <EmptyState
                icon={<UsersIcon size={22} />}
                title={t('Henüz sahaya yerleştirilmiş oyuncu yok', 'No players placed on the pitch yet')}
                description={t(
                  'Yukarıdaki yatay futbol sahası üzerindeki boş (+) kartlara tıklayarak kadronuzu kurabilirsiniz.',
                  'Click any empty (+) card on the tactical pitch above to draft players.'
                )}
              />
            ) : (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('Takım', 'Team')}</th>
                      <th>{t('Oyuncu', 'Player')}</th>
                      <th>{t('Mevki / OVR', 'Pos / OVR')}</th>
                      <th className="text-right">{t('Pay Tutarı', 'Fee Share')}</th>
                      <th>{t('Ödeme Durumu', 'Payment Status')}</th>
                      {canManageAnySide && summary.matchStatus !== 'Completed' && (
                        <th className="text-right">{t('Kaptan & İşlem', 'Actions')}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {roster.map((r) => (
                      <tr key={r.rosterId}>
                        <td>
                          <Badge variant={r.teamSide === 'A' ? 'brand' : 'info'}>
                            {toTrUpper(r.teamSide === 'A' ? summary.teamAName : summary.teamBName)}
                          </Badge>
                        </td>
                        <td>
                          <strong>{r.fullName}</strong>{' '}
                          {r.username && <span className="username-handle">@{r.username}</span>}{' '}
                          {r.isCaptain && (
                            <Badge variant="warning" icon={<StarIcon size={11} />}>
                              {t('Kaptan', 'Captain')}
                            </Badge>
                          )}{' '}
                          {r.playerId === summary.organizerId && (
                            <Badge variant="neutral">{t('Organizatör', 'Organizer')}</Badge>
                          )}
                        </td>
                        <td className="tabular-nums">
                          <span className="ovr-with-delta">
                            <span>{r.cardPosition || r.preferredPosition}</span>
                            <span>•</span>
                            <strong>{r.overallRating} OVR</strong>
                            <OvrFormDelta player={r} />
                          </span>
                        </td>
                        <td className="text-right tabular-nums">
                          <strong>{Number(r.allocatedFeeShare).toFixed(2)} ₺</strong>
                        </td>
                        <td>
                          {isOrganizer ? (
                            <select
                              aria-label={`${r.fullName} payment status`}
                              className="select select-sm"
                              value={r.paymentStatus}
                              onChange={(e) => handlePaymentChange(r.rosterId, e.target.value)}
                            >
                              <option value="Unpaid">{t('Ödenmedi', 'Unpaid')}</option>
                              <option value="Paid_Cash">{t('Nakit Ödendi', 'Paid (Cash)')}</option>
                              <option value="Paid_Transfer">{t('Havale / EFT', 'Bank Transfer')}</option>
                              <option value="Exempt">{t('Muaf (Kaleci)', 'Exempt (GK)')}</option>
                            </select>
                          ) : (
                            <Badge variant={r.paymentStatus === 'Unpaid' ? 'neutral' : 'brand'}>
                              {r.paymentStatus === 'Unpaid'
                                ? t('Ödenmedi', 'Unpaid')
                                : r.paymentStatus === 'Exempt'
                                ? t('Muaf', 'Exempt')
                                : t('Ödendi', 'Paid')}
                            </Badge>
                          )}
                        </td>
                        {canManageAnySide && summary.matchStatus !== 'Completed' && (
                          <td className="text-right">
                            <div className="owner-row-actions">
                              {canEditSide(r.teamSide) && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    disabled={savingSlot}
                                    onClick={() => handleRemoveFromSlot(r.rosterId, true)}
                                  >
                                    <span>{t('Havuza Aktar', 'Move to Pool')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-danger-ghost btn-sm"
                                    disabled={savingSlot}
                                    onClick={() => handleRemoveFromSlot(r.rosterId, false)}
                                  >
                                    <TrashIcon size={13} />
                                    <span>{t('Çıkar', 'Remove')}</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {/* Saha & Rezervasyon Bilgileri — positioned at the VERY BOTTOM */}
          <SectionCard
            title={t('Saha & Rezervasyon Bilgileri', 'Venue & Reservation Info')}
            subtitle={t(
              'Maçın oynanacağı halı saha tesisi, saat dilimi ve takım sorumluları.',
              'Host turf facility, booked time slot, organizer, and team captains.'
            )}
            icon={<MapPinIcon size={18} />}
          >
            <div className="match-venue-info-grid">
              <div className="match-venue-item">
                <span className="field-label">{t('Tesis', 'Facility')}</span>
                <strong>{summary.facilityName}</strong>
              </div>
              <div className="match-venue-item">
                <span className="field-label">{t('Saha & Format', 'Pitch & Format')}</span>
                <strong>
                  {summary.pitchName} • {effectiveTeamSize}v{effectiveTeamSize}
                </strong>
              </div>
              <div className="match-venue-item">
                <span className="field-label">{t('Tarih & Saat', 'Date & Time')}</span>
                <strong className="tabular-nums">
                  {summary.reservationDate} • {summary.startTime}–{summary.endTime}
                </strong>
              </div>
              <div className="match-venue-item">
                <span className="field-label">{t('Sahayı Alan (Organizatör)', 'Organizer')}</span>
                <strong>{summary.organizerName}</strong>
              </div>
              <div className="match-venue-item">
                <span className="field-label">
                  {toTrUpper(summary.teamAName)} {t('Kaptanı', 'Captain')}
                </span>
                <strong>{captainA ? captainA.fullName : t('Atanmadı', 'Unassigned')}</strong>
              </div>
              <div className="match-venue-item">
                <span className="field-label">
                  {toTrUpper(summary.teamBName)} {t('Kaptanı', 'Captain')}
                </span>
                <strong>{captainB ? captainB.fullName : t('Atanmadı', 'Unassigned')}</strong>
              </div>
            </div>
          </SectionCard>
        </>
      )}

      {/* Complete Match Modal (Organizer) */}
      {completeModalOpen && summary && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('Maçı bitir ve skoru kaydet', 'Complete match and save score')}
          onClick={() => setCompleteModalOpen(false)}
        >
          <div className="booking-modal complete-match-modal" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">{t('Maçı Bitir & Skoru Kaydet', 'Complete Match & Save Score')}</h3>
                <span className="section-subtitle">
                  {t(
                    'Skoru ve katılım durumunu kaydedin; ardından tüm oyuncular birbirine 1.0–10.0 arası maç puanı verebilir.',
                    'Record final score, attendance, goals, and assists — then unlock 1.0–10.0 peer ratings.'
                  )}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setCompleteModalOpen(false)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleCompleteMatchSubmit}>
              <div className="form-grid">
                <div className="field-group col-6">
                  <label htmlFor="comp-score-a" className="field-label">
                    {toTrUpper(summary.teamAName)} {t('Skoru', 'Score')}
                  </label>
                  <input
                    id="comp-score-a"
                    type="number"
                    min={0}
                    max={40}
                    className="input tabular-nums"
                    value={teamAScore}
                    onChange={(e) => setTeamAScore(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group col-6">
                  <label htmlFor="comp-score-b" className="field-label">
                    {toTrUpper(summary.teamBName)} {t('Skoru', 'Score')}
                  </label>
                  <input
                    id="comp-score-b"
                    type="number"
                    min={0}
                    max={40}
                    className="input tabular-nums"
                    value={teamBScore}
                    onChange={(e) => setTeamBScore(e.target.value)}
                    required
                  />
                </div>
              </div>

              {roster.length > 0 && (
                <div className="data-table-wrap" style={{ marginBottom: '16px', maxHeight: '280px', overflowY: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('Oyuncu', 'Player')}</th>
                        <th>{t('Katılım', 'Attendance')}</th>
                        <th className="text-right">{t('Gol', 'Goals')}</th>
                        <th className="text-right">{t('Asist', 'Assists')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {roster.map((r) => {
                        const st = attendanceDraft[r.playerId] || {
                          attendanceStatus: 'Present',
                          goalsScored: 0,
                          assists: 0,
                        };
                        return (
                          <tr key={r.playerId}>
                            <td>
                              <strong>{r.fullName}</strong>
                            </td>
                            <td>
                              <select
                                className="select select-sm"
                                value={st.attendanceStatus}
                                onChange={(e) =>
                                  setAttendanceDraft((prev) => ({
                                    ...prev,
                                    [r.playerId]: { ...st, attendanceStatus: e.target.value },
                                  }))
                                }
                              >
                                <option value="Present">{t('Katıldı', 'Present')}</option>
                                <option value="Late">{t('Geç Geldi', 'Late')}</option>
                                <option value="No-Show">{t('Gelmedi', 'No-Show')}</option>
                              </select>
                            </td>
                            <td className="text-right">
                              <input
                                type="number"
                                min={0}
                                max={30}
                                className="input input-sm tabular-nums"
                                style={{ width: '62px', textAlign: 'center' }}
                                value={st.goalsScored}
                                onChange={(e) =>
                                  setAttendanceDraft((prev) => ({
                                    ...prev,
                                    [r.playerId]: { ...st, goalsScored: e.target.value },
                                  }))
                                }
                              />
                            </td>
                            <td className="text-right">
                              <input
                                type="number"
                                min={0}
                                max={30}
                                className="input input-sm tabular-nums"
                                style={{ width: '62px', textAlign: 'center' }}
                                value={st.assists}
                                onChange={(e) =>
                                  setAttendanceDraft((prev) => ({
                                    ...prev,
                                    [r.playerId]: { ...st, assists: e.target.value },
                                  }))
                                }
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <button type="submit" className="btn btn-primary btn-full" disabled={completingMatch}>
                <CheckCircleIcon size={16} />
                <span>
                  {completingMatch
                    ? t('Kaydediliyor...', 'Saving...')
                    : t('Maçı Tamamla ve Puanlamayı Aç', 'Complete Match & Open Ratings')}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Friend / Player Slot Picker Modal (Organizer / Captain) */}
      {slotModal && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('Slota oyuncu seç', 'Assign player to slot')}
          onClick={() => setSlotModal(null)}
        >
          <div className="booking-modal friend-picker-modal" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">
                  {toTrUpper(slotModal.teamName)} • {slotModal.badge} {t('Pozisyonu', 'Position')}
                </h3>
                <span className="section-subtitle">
                  {t(
                    'Bu pozisyona kendinizi veya ekli arkadaşlarınızdan birini yerleştirin.',
                    'Assign yourself, a pool player, or one of your friends to this slot.'
                  )}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setSlotModal(null)}
              >
                <XIcon size={18} />
              </button>
            </div>

            {slotModal.occupant && (
              <div className="slot-occupant-bar">
                <div>
                  <span className="field-label">{t('Mevcut Oyuncu', 'Current Player')}</span>
                  <div style={{ fontWeight: 600 }}>
                    {slotModal.occupant.fullName} ({slotModal.occupant.overallRating} OVR)
                  </div>
                </div>
                <div className="owner-row-actions">
                  {isOrganizer && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busyCaptainId === slotModal.occupant.playerId}
                      onClick={() =>
                        handleAssignCaptain(
                          slotModal.occupant.playerId,
                          slotModal.side,
                          !slotModal.occupant.isCaptain
                        )
                      }
                    >
                      <StarIcon size={13} filled={Boolean(slotModal.occupant.isCaptain)} />
                      <span>
                        {slotModal.occupant.isCaptain
                          ? t('Kaptanlığı Al', 'Remove Captain')
                          : t('Kaptan Yap', 'Make Captain')}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={savingSlot}
                    onClick={() => handleRemoveFromSlot(slotModal.occupant.rosterId, true)}
                  >
                    <span>{t('Havuza Aktar', 'Move to Pool')}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    disabled={savingSlot}
                    onClick={() => handleRemoveFromSlot(slotModal.occupant.rosterId, false)}
                  >
                    <TrashIcon size={14} />
                    <span>{t('Slottan Çıkar', 'Remove')}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="picker-candidates-list">
              {pickerCandidates.map((cand) => {
                const existingEntry = roster.find((r) => r.playerId === cand.userId);
                const isSameSlot = slotModal.occupant?.playerId === cand.userId;

                return (
                  <div key={cand.userId} className="picker-candidate-row">
                    <div className="friend-row-left">
                      <div className="friend-avatar-box">
                        {cand.avatarUrl ? (
                          <img src={cand.avatarUrl} alt={cand.fullName} />
                        ) : (
                          <span>{cand.overallRating}</span>
                        )}
                      </div>
                      <div>
                        <div className="friend-row-name">
                          {cand.fullName}{' '}
                          {cand.username && <span className="username-handle">@{cand.username}</span>}{' '}
                          <Badge variant="neutral">{cand.cardPosition}</Badge>{' '}
                          <OvrFormDelta player={cand} />
                        </div>
                        <div className="friend-row-meta">
                          {cand.sourceTag} • {cand.district}
                          {existingEntry
                            ? ` • ${t('Şu an', 'Currently')} ${existingEntry.teamSide} (${existingEntry.tacticalPosition})`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`btn btn-sm ${isSameSlot ? 'btn-outline' : 'btn-primary'}`}
                      disabled={savingSlot || isSameSlot}
                      onClick={() => handleAssignSlot(cand.userId)}
                    >
                      {isSameSlot
                        ? t('Seçili', 'Selected')
                        : existingEntry
                        ? t('Yer Değiştir', 'Swap')
                        : t('Slota Ekle', 'Assign')}
                    </button>
                  </div>
                );
              })}
            </div>

            {onOpenMercenaryForSlot && !slotModal.occupant && !summary.isPast && (
              <div className="picker-mercenary-cta">
                <div>
                  <strong>{t('Arkadaşların uygun değil mi?', 'Friends unavailable?')}</strong>
                  <span className="section-subtitle">
                    {t(
                      'Bu mevki için Oyuncu Bul üzerinden açık ilan yayınlayabilirsiniz.',
                      'Post an open player listing for this position under Find Player.'
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    const draft = {
                      matchId: summary.matchId,
                      teamSide: slotModal.side,
                      badge: slotModal.badge,
                      targetSlotKey: slotModal.slotKey,
                    };
                    setSlotModal(null);
                    onOpenMercenaryForSlot(draft);
                  }}
                >
                  <UserPlusIcon size={14} />
                  <span>
                    {t('Dışarıdan Eksik Oyuncu İlanı Aç', 'Post Open Player Listing')} ({slotModal.badge})
                  </span>
                </button>
              </div>
            )}

            {friends.length === 0 && (
              <div className="picker-empty-friends-tip">
                <span>
                  {t(
                    'Daha fazla arkadaş eklemek için Arkadaşlarım sekmesini kullanabilirsiniz.',
                    'Add more teammates anytime from the Friends tab.'
                  )}
                </span>
                {onGoFriends && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setSlotModal(null);
                      onGoFriends();
                    }}
                  >
                    <UserPlusIcon size={14} />
                    <span>{t('Arkadaşlarım', 'Friends')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
