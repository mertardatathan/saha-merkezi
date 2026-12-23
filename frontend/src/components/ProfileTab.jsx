import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import FutPlayerCard from './FutPlayerCard';
import {
  CameraIcon,
  CheckCircleIcon,
  DownloadIcon,
  LockIcon,
  LogInIcon,
  RefreshIcon,
  SlidersIcon,
  TrashIcon,
  UserIcon,
  UserPlusIcon,
} from './Icons';
import { Badge, OvrFormDelta, SectionCard } from './ui/Primitives';
import { exportPlayerCardStoryPng } from '../utils/storyExport';
import { useI18n } from '../i18n/I18nContext';

const CARD_POSITIONS = [
  { code: 'ST', label: 'ST — Santrfor' },
  { code: 'CF', label: 'CF — Gizli Forvet' },
  { code: 'LW', label: 'LW — Sol Kanat' },
  { code: 'RW', label: 'RW — Sağ Kanat' },
  { code: 'CAM', label: 'CAM — Ofansif Orta Saha' },
  { code: 'CM', label: 'CM — Merkez Orta Saha' },
  { code: 'CDM', label: 'CDM — Ön Libero' },
  { code: 'LB', label: 'LB — Sol Bek' },
  { code: 'RB', label: 'RB — Sağ Bek' },
  { code: 'CB', label: 'CB — Stoper' },
  { code: 'GK', label: 'GK — Kaleci' },
];

const NATIONALITIES = [
  { code: 'TR', label: 'Türkiye (TR)' },
  { code: 'DE', label: 'Almanya (DE)' },
  { code: 'GB', label: 'İngiltere (GB)' },
  { code: 'FR', label: 'Fransa (FR)' },
  { code: 'ES', label: 'İspanya (ES)' },
  { code: 'IT', label: 'İtalya (IT)' },
  { code: 'PT', label: 'Portekiz (PT)' },
  { code: 'NL', label: 'Hollanda (NL)' },
  { code: 'BR', label: 'Brezilya (BR)' },
  { code: 'AR', label: 'Arjantin (AR)' },
];

const METRICS = [
  { key: 'paceRating', code: 'PAC', label: 'Hız (PAC)', hint: 'Sprint & depar hızı' },
  { key: 'dribblingRating', code: 'DRI', label: 'Dripling (DRI)', hint: 'Top sürme & çeviklik' },
  { key: 'shootingRating', code: 'SHO', label: 'Şut (SHO)', hint: 'Bitiricilik & şut gücü' },
  { key: 'defendingRating', code: 'DEF', label: 'Defans (DEF)', hint: 'Top çalma & pozisyon' },
  { key: 'passingRating', code: 'PAS', label: 'Pas (PAS)', hint: 'Kısa/uzun pas & vizyon' },
  { key: 'physicalRating', code: 'PHY', label: 'Fizik (PHY)', hint: 'Dayanıklılık & ikili mücadele' },
];

const ROLE_PRESETS = [
  {
    id: 'balanced',
    label: 'Dengeli',
    values: { paceRating: 75, dribblingRating: 75, shootingRating: 74, defendingRating: 72, passingRating: 76, physicalRating: 74 },
  },
  {
    id: 'striker',
    label: 'Forvet',
    values: { paceRating: 86, dribblingRating: 84, shootingRating: 88, defendingRating: 48, passingRating: 74, physicalRating: 79 },
  },
  {
    id: 'playmaker',
    label: 'Oyun Kurucu',
    values: { paceRating: 78, dribblingRating: 87, shootingRating: 76, defendingRating: 64, passingRating: 89, physicalRating: 72 },
  },
  {
    id: 'defender',
    label: 'Defans',
    values: { paceRating: 74, dribblingRating: 66, shootingRating: 58, defendingRating: 87, passingRating: 75, physicalRating: 86 },
  },
  {
    id: 'keeper',
    label: 'Kaleci',
    values: { paceRating: 76, dribblingRating: 78, shootingRating: 64, defendingRating: 86, passingRating: 80, physicalRating: 84 },
  },
];

function inferCategoryFromCardPosition(cardPos) {
  const up = String(cardPos || '').toUpperCase();
  if (up === 'GK') return 'GK';
  if (['CB', 'LB', 'RB', 'LWB', 'RWB', 'DEF'].includes(up)) return 'DEF';
  if (['ST', 'CF', 'LW', 'RW', 'FWD'].includes(up)) return 'FWD';
  return 'MID';
}

function resizeUploadedPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Fotoğraf dosyası okunamadı.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Seçilen dosya geçerli bir görsel değil.'));
      img.onload = () => {
        const maxDim = 540;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Preserve transparent cutouts if PNG or WebP
        const keepPng = file.type === 'image/png' || file.type === 'image/webp';
        const dataUrl = keepPng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.86);
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const SAMPLE_GUEST_CARD = {
  cardName: 'SAHA YILDIZI',
  cardPosition: 'ST',
  nationality: 'TR',
  paceRating: 84,
  dribblingRating: 82,
  shootingRating: 86,
  defendingRating: 58,
  passingRating: 79,
  physicalRating: 77,
  overallRating: 78,
};

export default function ProfileTab({
  currentUser,
  onOpenAuth,
  onProfileSaved,
  notify,
}) {
  const { lang, isEn, t } = useI18n();
  const cardPositions = [
    { code: 'ST', label: t('ST — Santrfor', 'ST — Striker') },
    { code: 'CF', label: t('CF — Gizli Forvet', 'CF — Center Forward') },
    { code: 'LW', label: t('LW — Sol Kanat', 'LW — Left Winger') },
    { code: 'RW', label: t('RW — Sağ Kanat', 'RW — Right Winger') },
    { code: 'CAM', label: t('CAM — Ofansif Orta Saha', 'CAM — Attacking Midfielder') },
    { code: 'CM', label: t('CM — Merkez Orta Saha', 'CM — Central Midfielder') },
    { code: 'CDM', label: t('CDM — Ön Libero', 'CDM — Defensive Midfielder') },
    { code: 'LB', label: t('LB — Sol Bek', 'LB — Left Back') },
    { code: 'RB', label: t('RB — Sağ Bek', 'RB — Right Back') },
    { code: 'CB', label: t('CB — Stoper', 'CB — Center Back') },
    { code: 'GK', label: t('GK — Kaleci', 'GK — Goalkeeper') },
  ];
  const nationalities = [
    { code: 'TR', label: t('Türkiye (TR)', 'Turkey (TR)') },
    { code: 'DE', label: t('Almanya (DE)', 'Germany (DE)') },
    { code: 'GB', label: t('İngiltere (GB)', 'England (GB)') },
    { code: 'FR', label: t('Fransa (FR)', 'France (FR)') },
    { code: 'ES', label: t('İspanya (ES)', 'Spain (ES)') },
    { code: 'IT', label: t('İtalya (IT)', 'Italy (IT)') },
    { code: 'PT', label: t('Portekiz (PT)', 'Portugal (PT)') },
    { code: 'NL', label: t('Hollanda (NL)', 'Netherlands (NL)') },
    { code: 'BR', label: t('Brezilya (BR)', 'Brazil (BR)') },
    { code: 'AR', label: t('Arjantin (AR)', 'Argentina (AR)') },
  ];
  const metrics = [
    { key: 'paceRating', code: 'PAC', label: t('Hız (PAC)', 'Pace (PAC)'), hint: t('Sprint & depar hızı', 'Sprint speed & acceleration') },
    { key: 'dribblingRating', code: 'DRI', label: t('Dripling (DRI)', 'Dribbling (DRI)'), hint: t('Top sürme & çeviklik', 'Ball control & agility') },
    { key: 'shootingRating', code: 'SHO', label: t('Şut (SHO)', 'Shooting (SHO)'), hint: t('Bitiricilik & şut gücü', 'Finishing & shot power') },
    { key: 'defendingRating', code: 'DEF', label: t('Defans (DEF)', 'Defending (DEF)'), hint: t('Top çalma & pozisyon', 'Tackling & positioning') },
    { key: 'passingRating', code: 'PAS', label: t('Pas (PAS)', 'Passing (PAS)'), hint: t('Kısa/uzun pas & vizyon', 'Short/long pass & vision') },
    { key: 'physicalRating', code: 'PHY', label: t('Fizik (PHY)', 'Physical (PHY)'), hint: t('Dayanıklılık & ikili mücadele', 'Stamina & strength') },
  ];
  const rolePresets = ROLE_PRESETS.map((p) => ({
    ...p,
    displayLabel:
      p.id === 'balanced'
        ? t('Dengeli', 'Balanced')
        : p.id === 'striker'
        ? t('Forvet', 'Striker')
        : p.id === 'playmaker'
        ? t('Oyun Kurucu', 'Playmaker')
        : p.id === 'defender'
        ? t('Defans', 'Defender')
        : t('Kaleci', 'Goalkeeper'),
  }));
  const fileInputRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [savingPw, setSavingPw] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    phoneNumber: '',
    district: 'Buca',
    birthYear: '',
    preferredPosition: 'MID',
    secondaryPosition: '',
    preferredFoot: 'Right',
    jerseyNumber: '',
    heightCm: '',
    weightKg: '',
    bioNote: '',
    cardName: '',
    cardPosition: 'MID',
    nationality: 'TR',
    paceRating: 70,
    shootingRating: 70,
    passingRating: 70,
    dribblingRating: 70,
    defendingRating: 70,
    physicalRating: 70,
    avatarUrl: null,
    avatarZoom: 1,
    avatarOffsetX: 0,
    avatarOffsetY: 0,
    overallRating: null,
    selfBaseOvr: null,
    careerAvgRating10: null,
    careerRatingCount: 0,
    matchesPlayed: 0,
    totalGoals: 0,
    totalAssists: 0,
    mvpCount: 0,
    reliabilityScore: 100,
  });

  const loadProfile = async () => {
    setLoading(true);
    try {
      const p = await api.getMyProfile();
      setForm({
        fullName: p.fullName || '',
        username: p.username || '',
        email: p.email || '',
        phoneNumber: p.phoneNumber || '',
        district: p.district || 'Buca',
        birthYear: p.birthYear ?? '',
        preferredPosition: p.preferredPosition || 'MID',
        secondaryPosition: p.secondaryPosition || '',
        preferredFoot: p.preferredFoot || 'Right',
        jerseyNumber: p.jerseyNumber ?? '',
        heightCm: p.heightCm ?? '',
        weightKg: p.weightKg ?? '',
        bioNote: p.bioNote || '',
        cardName: p.cardName || (p.fullName ? p.fullName.toUpperCase() : ''),
        cardPosition: p.cardPosition || p.preferredPosition || 'MID',
        nationality: p.nationality || 'TR',
        paceRating: Number(p.paceRating ?? 70),
        shootingRating: Number(p.shootingRating ?? 70),
        passingRating: Number(p.passingRating ?? 70),
        dribblingRating: Number(p.dribblingRating ?? 70),
        defendingRating: Number(p.defendingRating ?? 70),
        physicalRating: Number(p.physicalRating ?? 70),
        avatarUrl: p.avatarUrl || null,
        avatarZoom: Number(p.avatarZoom ?? 1),
        avatarOffsetX: Number(p.avatarOffsetX ?? 0),
        avatarOffsetY: Number(p.avatarOffsetY ?? 0),
        overallRating: p.overallRating ?? null,
        selfBaseOvr: p.selfBaseOvr ?? null,
        careerAvgRating10: p.careerAvgRating10 ?? null,
        careerRatingCount: p.careerRatingCount ?? 0,
        matchesPlayed: p.matchesPlayed ?? 0,
        totalGoals: p.totalGoals ?? 0,
        totalAssists: p.totalAssists ?? 0,
        mvpCount: p.mvpCount ?? 0,
        reliabilityScore: p.reliabilityScore ?? 100,
      });
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser?.userId) {
      loadProfile();
    }
  }, [currentUser?.userId]);

  const computedOverall = Math.min(
    99,
    Math.max(
      1,
      Math.round(
        (Number(form.paceRating) +
          Number(form.shootingRating) +
          Number(form.passingRating) +
          Number(form.dribblingRating) +
          Number(form.defendingRating) +
          Number(form.physicalRating)) /
          6
      )
    )
  );

  const handleField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleCardPositionChange = (nextCardPos) => {
    setForm((prev) => ({
      ...prev,
      cardPosition: nextCardPos,
      preferredPosition: inferCategoryFromCardPosition(nextCardPos),
    }));
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const resizedDataUrl = await resizeUploadedPhoto(file);
      setForm((prev) => ({
        ...prev,
        avatarUrl: resizedDataUrl,
        avatarZoom: 1,
        avatarOffsetX: 0,
        avatarOffsetY: 0,
      }));
      notify(
        'success',
        t(
          'Fotoğraf kart önizlemesine yüklendi. Kaydetmek için aşağıdaki Kaydet butonuna basın.',
          'Photo loaded into card preview. Click Save below to apply changes.'
        )
      );
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateMyProfile({
        fullName: form.fullName,
        username: form.username,
        phoneNumber: form.phoneNumber,
        district: form.district,
        birthYear: form.birthYear ? Number(form.birthYear) : null,
        preferredPosition: form.preferredPosition,
        secondaryPosition: form.secondaryPosition || null,
        preferredFoot: form.preferredFoot,
        jerseyNumber: form.jerseyNumber ? Number(form.jerseyNumber) : null,
        heightCm: form.heightCm ? Number(form.heightCm) : null,
        weightKg: form.weightKg ? Number(form.weightKg) : null,
        bioNote: form.bioNote || null,
        cardName: form.cardName || form.fullName,
        cardPosition: form.cardPosition,
        nationality: form.nationality,
        paceRating: Number(form.paceRating),
        shootingRating: Number(form.shootingRating),
        passingRating: Number(form.passingRating),
        dribblingRating: Number(form.dribblingRating),
        defendingRating: Number(form.defendingRating),
        physicalRating: Number(form.physicalRating),
        avatarUrl: form.avatarUrl || null,
        avatarZoom: Number(form.avatarZoom),
        avatarOffsetX: Number(form.avatarOffsetX),
        avatarOffsetY: Number(form.avatarOffsetY),
      });
      onProfileSaved(updated);
      notify('success', t('Profil bilgileriniz ve oyuncu kartınız kaydedildi.', 'Your profile and player card have been saved.'));
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword.length < 6) {
      notify('error', t('Yeni şifre en az 6 karakter olmalıdır.', 'New password must be at least 6 characters.'));
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      notify('error', t('Yeni şifre ve şifre tekrarı uyuşmuyor.', 'New password and confirmation do not match.'));
      return;
    }
    setSavingPw(true);
    try {
      const res = await api.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      notify('success', res.message || 'Şifreniz başarıyla güncellendi.');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSavingPw(false);
    }
  };

  if (!currentUser) {
    return (
      <SectionCard
        title={t('Profilim & Kişisel Oyuncu Kartı Stüdyosu', 'My Profile & Custom Player Card Studio')}
        subtitle={t(
          'Kendi halı saha futbolcu kartınızı oluşturun, 6 yetenek metriğinizi belirleyin ve fotoğrafınızı yükleyin.',
          'Build your own turf football card, configure your 6 core skill ratings, and upload your photo.'
        )}
        icon={<UserIcon size={18} />}
      >
        <div className="profile-guest-grid">
          <div className="profile-guest-preview">
            <FutPlayerCard player={SAMPLE_GUEST_CARD} maxWidth={290} />
          </div>
          <div className="profile-guest-copy">
            <h3 className="subsection-heading" style={{ marginTop: 0 }}>
              {t('Kendi Oyuncu Kartını Oluştur', 'Create Your Own Player Card')}
            </h3>
            <p className="profile-guest-text">
              {t(
                'Hesabınıza giriş yaptıktan veya yeni üye kaydı oluşturduktan sonra ilçe, ana mevki, güçlü ayak, doğum yılı ve boy/kilo bilgilerinizi tanımlayabilir; fotoğrafınızı yükleyip Hız, Dripling, Şut, Defans, Pas ve Fizik değerlerinizle özel oyuncu kartınızı tasarlayabilirsiniz.',
                'Sign in or create an account to set your district, main position, preferred foot, and physical profile — then upload your photo and customize Pace, Dribbling, Shooting, Defending, Passing, and Physical ratings.'
              )}
            </p>
            <div className="profile-guest-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onOpenAuth('register')}
              >
                <UserPlusIcon size={16} />
                <span>{t('Hemen Kayıt Ol', 'Sign Up Now')}</span>
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => onOpenAuth('login')}
              >
                <LogInIcon size={16} />
                <span>{t('Giriş Yap', 'Sign In')}</span>
              </button>
            </div>
          </div>
        </div>
      </SectionCard>
    );
  }

  return (
    <div className="profile-studio-grid">
      {/* Left Stage: Live FUT Card Preview + Photo Upload Controls */}
      <aside className="profile-card-stage">
        <SectionCard
          title={t('Canlı Oyuncu Kartı', 'Live Player Card')}
          subtitle={t('Tüm değişiklikler anlık önizlenir.', 'All changes preview in real time.')}
          icon={<UserIcon size={18} />}
          actions={
            <div className="section-actions">
              {form.username && <Badge variant="neutral">@{form.username}</Badge>}
              <Badge variant="brand" className="tabular-nums">
                {form.careerRatingCount > 0 && form.overallRating ? form.overallRating : computedOverall} OVR
              </Badge>
              <OvrFormDelta player={form} />
            </div>
          }
        >
          <div className="fut-stage-center">
            <FutPlayerCard
              player={{
                ...form,
                overallRating:
                  form.careerRatingCount > 0 && form.overallRating
                    ? form.overallRating
                    : computedOverall,
              }}
              maxWidth={320}
            />
          </div>
          {form.careerRatingCount > 0 && (
            <div className="calibration-profile-note tabular-nums">
              {t('Maç Ortalaması:', 'Match Avg:')}{' '}
              <strong>{Number(form.careerAvgRating10).toFixed(1)}/10</strong> ({form.careerRatingCount}{' '}
              {t('oy', 'votes')}) • {t('Kart İddiası:', 'Self Rating:')} {form.selfBaseOvr} →{' '}
              {t('Kalibre:', 'Calibrated:')} <strong>{form.overallRating} OVR</strong>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handlePhotoUpload}
            style={{ display: 'none' }}
          />

          <div className="photo-action-row">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <CameraIcon size={15} />
              <span>
                {form.avatarUrl
                  ? t('Fotoğrafı Değiştir', 'Change Photo')
                  : t('Fotoğraf Yükle', 'Upload Photo')}
              </span>
            </button>
            {form.avatarUrl && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => handleField('avatarUrl', null)}
              >
                <TrashIcon size={14} />
                <span>{t('Kaldır', 'Remove')}</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={exportingPng}
              onClick={async () => {
                setExportingPng(true);
                try {
                  await exportPlayerCardStoryPng(
                    {
                      ...form,
                      overallRating:
                        form.careerRatingCount > 0 && form.overallRating
                          ? form.overallRating
                          : computedOverall,
                    },
                    lang
                  );
                  notify(
                    'success',
                    t(
                      'Oyuncu kartınız Story / WhatsApp (PNG) olarak indirildi.',
                      'Your player card was downloaded as a Story / WhatsApp PNG.'
                    )
                  );
                } catch (err) {
                  notify('error', err?.message || t('Kart görseli oluşturulamadı.', 'Could not generate card image.'));
                } finally {
                  setExportingPng(false);
                }
              }}
            >
              <DownloadIcon size={14} />
              <span>{exportingPng ? t('Hazırlanıyor...', 'Exporting...') : t('Story / Kart İndir', 'Download Story PNG')}</span>
            </button>
          </div>

          {form.avatarUrl && (
            <div className="photo-framing-box">
              <div className="photo-framing-head">
                <span className="field-label">{t('Fotoğraf Kadrajı', 'Photo Framing')}</span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      avatarZoom: 1,
                      avatarOffsetX: 0,
                      avatarOffsetY: 0,
                    }))
                  }
                >
                  <RefreshIcon size={13} />
                  <span>{t('Sıfırla', 'Reset')}</span>
                </button>
              </div>
              <div className="framing-sliders">
                <label className="framing-slider-row">
                  <span>{t('Yakınlaştır', 'Zoom')} ({Number(form.avatarZoom).toFixed(2)}x)</span>
                  <input
                    type="range"
                    min="0.7"
                    max="2.2"
                    step="0.05"
                    value={form.avatarZoom}
                    onChange={(e) => handleField('avatarZoom', Number(e.target.value))}
                    className="metric-range"
                  />
                </label>
                <label className="framing-slider-row">
                  <span>{t('Yatay', 'Horizontal')} ({form.avatarOffsetX}%)</span>
                  <input
                    type="range"
                    min="-45"
                    max="45"
                    step="1"
                    value={form.avatarOffsetX}
                    onChange={(e) => handleField('avatarOffsetX', Number(e.target.value))}
                    className="metric-range"
                  />
                </label>
                <label className="framing-slider-row">
                  <span>{t('Dikey', 'Vertical')} ({form.avatarOffsetY}%)</span>
                  <input
                    type="range"
                    min="-45"
                    max="45"
                    step="1"
                    value={form.avatarOffsetY}
                    onChange={(e) => handleField('avatarOffsetY', Number(e.target.value))}
                    className="metric-range"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="scout-career-strip tabular-nums" style={{ marginTop: '16px' }}>
            <div>
              <div className="career-stat-val">{form.matchesPlayed}</div>
              <div className="career-stat-lbl">{t('Maç', 'Matches')}</div>
            </div>
            <div>
              <div className="career-stat-val">{form.totalGoals}</div>
              <div className="career-stat-lbl">{t('Gol', 'Goals')}</div>
            </div>
            <div>
              <div className="career-stat-val">{form.totalAssists}</div>
              <div className="career-stat-lbl">{t('Asist', 'Assists')}</div>
            </div>
            <div>
              <div className="career-stat-val">{isEn ? `${form.reliabilityScore}%` : `%${form.reliabilityScore}`}</div>
              <div className="career-stat-lbl">{t('Güven', 'Trust')}</div>
            </div>
          </div>
        </SectionCard>
      </aside>

      {/* Right Column: Card 6 Metrics + Personal Footballer Details + Security */}
      <div className="profile-editor-col">
        <form onSubmit={handleSave} className="profile-editor-col">
        <SectionCard
          title={t('Oyuncu Kartı & 6 Yetenek Metriği', 'Player Card & 6 Skill Attributes')}
          subtitle={t(
            'Kart şablonu üzerindeki isim, mevki, bayrak ve 6 temel reytingi ayarlayın.',
            'Customize card name, position, nation flag, and your 6 core skill metrics.'
          )}
          icon={<SlidersIcon size={18} />}
          actions={
            <div className="preset-pills" aria-label={t('Hızlı mevki şablonları', 'Quick role presets')}>
              {rolePresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      ...preset.values,
                    }))
                  }
                >
                  {preset.displayLabel}
                </button>
              ))}
            </div>
          }
        >
          <div className="form-grid">
            <div className="field-group col-4">
              <label htmlFor="card-name" className="field-label">
                {t('Kart Üzerindeki İsim', 'Name on Card')}
              </label>
              <input
                id="card-name"
                type="text"
                maxLength={22}
                className="input"
                placeholder={t('Ör. MERT ARDA', 'e.g. ALEX MORGAN')}
                value={form.cardName}
                onChange={(e) => handleField('cardName', e.target.value.toUpperCase())}
              />
            </div>

            <div className="field-group col-3">
              <label htmlFor="card-pos" className="field-label">
                {t('Kart Mevkisi', 'Card Position')}
              </label>
              <select
                id="card-pos"
                className="select"
                value={form.cardPosition}
                onChange={(e) => handleCardPositionChange(e.target.value)}
              >
                {cardPositions.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group col-3">
              <label htmlFor="card-nat" className="field-label">
                {t('Ülke Bayrağı', 'Nation Flag')}
              </label>
              <select
                id="card-nat"
                className="select"
                value={form.nationality}
                onChange={(e) => handleField('nationality', e.target.value)}
              >
                {nationalities.map((n) => (
                  <option key={n.code} value={n.code}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group col-2">
              <label htmlFor="card-jersey" className="field-label">
                {t('Forma No', 'Jersey #')}
              </label>
              <input
                id="card-jersey"
                type="number"
                min={1}
                max={99}
                className="input tabular-nums"
                placeholder="10"
                value={form.jerseyNumber}
                onChange={(e) => handleField('jerseyNumber', e.target.value)}
              />
            </div>
          </div>

          <div className="metrics-studio-grid">
            {metrics.map((m) => {
              const val = Number(form[m.key] ?? 70);
              return (
                <div key={m.key} className="metric-slider-card">
                  <div className="metric-slider-head">
                    <div>
                      <div className="metric-slider-title">{m.label}</div>
                      <div className="metric-slider-hint">{m.hint}</div>
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      aria-label={m.label}
                      className="metric-num-input tabular-nums"
                      value={val}
                      onChange={(e) => {
                        const n = Math.min(99, Math.max(1, Number(e.target.value) || 1));
                        handleField(m.key, n);
                      }}
                    />
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={99}
                    value={val}
                    aria-label={`${m.label} slider`}
                    onChange={(e) => handleField(m.key, Number(e.target.value))}
                    className="metric-range"
                  />
                </div>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard
          title={t('Kişisel & Futbolcu Bilgileri', 'Personal & Footballer Details')}
          subtitle={t(
            'Saha içi profilinizde ve oyuncu rehberinde görünecek detayları güncelleyin.',
            'Update personal information displayed on your profile and player directory.'
          )}
          icon={<UserIcon size={18} />}
        >
          {loading ? (
            <div className="skeleton-card" style={{ height: '140px' }} />
          ) : (
            <div className="form-grid" style={{ marginBottom: 0 }}>
              <div className="field-group col-3">
                <label htmlFor="prof-fullname" className="field-label">
                  {t('Ad Soyad', 'Full Name')}
                </label>
                <input
                  id="prof-fullname"
                  type="text"
                  className="input"
                  value={form.fullName}
                  onChange={(e) => handleField('fullName', e.target.value)}
                  required
                />
              </div>

              <div className="field-group col-3">
                <label htmlFor="prof-username" className="field-label">
                  {t('Kullanıcı Adı', 'Username')}
                </label>
                <input
                  id="prof-username"
                  type="text"
                  className="input"
                  placeholder="kullanici_adi"
                  minLength={3}
                  maxLength={32}
                  value={form.username}
                  onChange={(e) =>
                    handleField(
                      'username',
                      e.target.value
                        .replace(/ğ/gi, 'g')
                        .replace(/ü/gi, 'u')
                        .replace(/ş/gi, 's')
                        .replace(/ı|İ/g, 'i')
                        .replace(/ö/gi, 'o')
                        .replace(/ç/gi, 'c')
                        .toLowerCase()
                        .replace(/[^a-z0-9_.]/g, '')
                    )
                  }
                  required
                />
              </div>

              <div className="field-group col-3">
                <label htmlFor="prof-phone" className="field-label">
                  {t('Telefon Numarası', 'Phone Number')}
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  className="input"
                  value={form.phoneNumber}
                  onChange={(e) => handleField('phoneNumber', e.target.value)}
                  required
                />
              </div>

              <div className="field-group col-3">
                <label htmlFor="prof-email" className="field-label">
                  {t('E-posta Adresi', 'Email Address')}
                </label>
                <input
                  id="prof-email"
                  type="email"
                  className="input"
                  value={form.email}
                  disabled
                />
              </div>

              <div className="field-group col-3">
                <label htmlFor="prof-district" className="field-label">
                  {t('İlçe', 'District')}
                </label>
                <select
                  id="prof-district"
                  className="select"
                  value={form.district}
                  onChange={(e) => handleField('district', e.target.value)}
                >
                  <option value="Buca">Buca</option>
                  <option value="Bornova">Bornova</option>
                  <option value="Karşıyaka">Karşıyaka</option>
                  <option value="Konak">Konak</option>
                  <option value="Balçova">Balçova</option>
                  <option value="Gaziemir">Gaziemir</option>
                  <option value="Karabağlar">Karabağlar</option>
                  <option value="Çiğli">Çiğli</option>
                </select>
              </div>

              <div className="field-group col-3">
                <label htmlFor="prof-pref-pos" className="field-label">
                  {t('Ana Mevki', 'Primary Position')}
                </label>
                <select
                  id="prof-pref-pos"
                  className="select"
                  value={form.preferredPosition}
                  onChange={(e) => handleField('preferredPosition', e.target.value)}
                >
                  <option value="GK">{t('Kaleci (GK)', 'Goalkeeper (GK)')}</option>
                  <option value="DEF">{t('Defans (DEF)', 'Defender (DEF)')}</option>
                  <option value="MID">{t('Orta Saha (MID)', 'Midfielder (MID)')}</option>
                  <option value="FWD">{t('Forvet (FWD)', 'Forward (FWD)')}</option>
                </select>
              </div>

              <div className="field-group col-3">
                <label htmlFor="prof-sec-pos" className="field-label">
                  {t('Yan Mevki', 'Secondary Position')}
                </label>
                <select
                  id="prof-sec-pos"
                  className="select"
                  value={form.secondaryPosition}
                  onChange={(e) => handleField('secondaryPosition', e.target.value)}
                >
                  <option value="">{t('Belirtilmedi', 'Not specified')}</option>
                  <option value="GK">{t('Kaleci (GK)', 'Goalkeeper (GK)')}</option>
                  <option value="DEF">{t('Defans (DEF)', 'Defender (DEF)')}</option>
                  <option value="MID">{t('Orta Saha (MID)', 'Midfielder (MID)')}</option>
                  <option value="FWD">{t('Forvet (FWD)', 'Forward (FWD)')}</option>
                </select>
              </div>

              <div className="field-group col-3">
                <label htmlFor="prof-foot" className="field-label">
                  {t('Güçlü Ayak', 'Preferred Foot')}
                </label>
                <select
                  id="prof-foot"
                  className="select"
                  value={form.preferredFoot}
                  onChange={(e) => handleField('preferredFoot', e.target.value)}
                >
                  <option value="Right">{t('Sağ Ayak', 'Right Foot')}</option>
                  <option value="Left">{t('Sol Ayak', 'Left Foot')}</option>
                  <option value="Both">{t('Her İkisi', 'Both Feet')}</option>
                </select>
              </div>

              <div className="field-group col-4">
                <label htmlFor="prof-birth" className="field-label">
                  {t('Doğum Yılı', 'Birth Year')}
                </label>
                <input
                  id="prof-birth"
                  type="number"
                  min={1950}
                  max={2018}
                  className="input tabular-nums"
                  placeholder="2002"
                  value={form.birthYear}
                  onChange={(e) => handleField('birthYear', e.target.value)}
                />
              </div>

              <div className="field-group col-4">
                <label htmlFor="prof-height" className="field-label">
                  {t('Boy (cm)', 'Height (cm)')}
                </label>
                <input
                  id="prof-height"
                  type="number"
                  min={120}
                  max={230}
                  className="input tabular-nums"
                  placeholder="178"
                  value={form.heightCm}
                  onChange={(e) => handleField('heightCm', e.target.value)}
                />
              </div>

              <div className="field-group col-4">
                <label htmlFor="prof-weight" className="field-label">
                  {t('Kilo (kg)', 'Weight (kg)')}
                </label>
                <input
                  id="prof-weight"
                  type="number"
                  min={35}
                  max={160}
                  className="input tabular-nums"
                  placeholder="74"
                  value={form.weightKg}
                  onChange={(e) => handleField('weightKg', e.target.value)}
                />
              </div>

              <div className="field-group col-12">
                <label htmlFor="prof-bio" className="field-label">
                  {t('Oyun Stili & Kısa Not', 'Play Style & Bio')}
                </label>
                <input
                  id="prof-bio"
                  type="text"
                  maxLength={280}
                  className="input"
                  placeholder={t(
                    'Ör. Hafta içi akşam 7v7 maçlara hazırım, tempolu kanat oynarım.',
                    'e.g. Ready for weeknight 7v7 matches, high-tempo winger.'
                  )}
                  value={form.bioNote}
                  onChange={(e) => handleField('bioNote', e.target.value)}
                />
              </div>

              <div className="field-group col-12" style={{ marginTop: '6px' }}>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <CheckCircleIcon size={16} />
                  <span>
                    {saving
                      ? t('Kaydediliyor...', 'Saving...')
                      : t('Profili ve Oyuncu Kartını Kaydet', 'Save Profile & Player Card')}
                  </span>
                </button>
              </div>
            </div>
          )}
        </SectionCard>
        </form>

        <form onSubmit={handleChangePassword}>
          <SectionCard
            title={t('Güvenlik & Şifre Değiştir', 'Security & Change Password')}
            subtitle={t(
              'Hesap şifrenizi düzenli olarak güncelleyerek hesabınızı koruyun.',
              'Keep your account protected by updating your password periodically.'
            )}
            icon={<LockIcon size={18} />}
          >
            <div className="form-grid" style={{ marginBottom: 0 }}>
              <div className="field-group col-4">
                <label htmlFor="pw-current" className="field-label">
                  {t('Mevcut Şifre', 'Current Password')}
                </label>
                <input
                  id="pw-current"
                  type="password"
                  className="input"
                  placeholder="••••••••"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
                  required
                />
              </div>

              <div className="field-group col-4">
                <label htmlFor="pw-new" className="field-label">
                  {t('Yeni Şifre (En az 6 karakter)', 'New Password (Min. 6 chars)')}
                </label>
                <input
                  id="pw-new"
                  type="password"
                  className="input"
                  placeholder="••••••••"
                  minLength={6}
                  maxLength={128}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                  required
                />
              </div>

              <div className="field-group col-4">
                <label htmlFor="pw-confirm" className="field-label">
                  {t('Yeni Şifre Tekrar', 'Confirm New Password')}
                </label>
                <input
                  id="pw-confirm"
                  type="password"
                  className="input"
                  placeholder="••••••••"
                  minLength={6}
                  maxLength={128}
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                  required
                />
              </div>

              <div className="field-group col-12" style={{ marginTop: '4px' }}>
                <button type="submit" className="btn btn-outline" disabled={savingPw}>
                  <LockIcon size={15} />
                  <span>{savingPw ? t('Güncelleniyor...', 'Updating...') : t('Şifreyi Güncelle', 'Update Password')}</span>
                </button>
              </div>
            </div>
          </SectionCard>
        </form>
      </div>
    </div>
  );
}
