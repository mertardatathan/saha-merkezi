import React, { useEffect, useState } from 'react';
import { api } from '../api';
import {
  BuildingIcon,
  CheckCircleIcon,
  LockIcon,
  RefreshIcon,
  ShieldIcon,
  UserIcon,
} from './Icons';
import { Badge, SectionCard } from './ui/Primitives';
import { useI18n } from '../i18n/I18nContext';

export default function StaffAccountTab({ currentUser, onUserUpdated, notify }) {
  const { t } = useI18n();
  const ROLE_TITLES = {
    Admin: t('Sistem Yöneticisi', 'System Administrator'),
    Facility_Owner: t('Halı Saha Tesisi Sahibi', 'Turf Facility Owner'),
  };
  const [form, setForm] = useState({
    fullName: currentUser?.fullName || '',
    username: currentUser?.username || '',
    email: currentUser?.email || '',
    phoneNumber: currentUser?.phoneNumber || '',
  });
  const [saving, setSaving] = useState(false);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    let active = true;
    const syncAccount = async () => {
      try {
        const me = await api.getMe();
        if (!active || !me) return;
        setForm({
          fullName: me.fullName || '',
          username: me.username || '',
          email: me.email || '',
          phoneNumber: me.phoneNumber || '',
        });
      } catch {
        // Fallback to currentUser prop if refresh fails
      }
    };
    if (currentUser?.userId) {
      syncAccount();
    }
    return () => {
      active = false;
    };
  }, [currentUser?.userId]);

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateMyProfile({
        fullName: form.fullName.trim(),
        username: form.username.trim(),
        phoneNumber: form.phoneNumber.trim(),
      });
      if (onUserUpdated) onUserUpdated(updated);
      notify('success', t('Kurumsal hesap bilgileriniz güncellendi.', 'Your account details have been updated.'));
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
      notify('error', t('Yeni şifre ile şifre tekrarı uyuşmuyor.', 'New password and confirmation do not match.'));
      return;
    }
    setSavingPw(true);
    try {
      const res = await api.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      notify('success', res.message || 'Şifreniz başarıyla değiştirildi.');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSavingPw(false);
    }
  };

  if (!currentUser) return null;

  const isAdmin = currentUser.role === 'Admin';

  return (
    <div className="staff-account-grid">
      <SectionCard
        title={t('Yetkili Hesap Bilgileri', 'Staff Account Details')}
        subtitle={t(
          'Yönetim ve tesis portalında görünen kimlik, kullanıcı adı ve iletişim bilgilerinizi güncelleyin.',
          'Update your name, username, and contact details shown across the management portal.'
        )}
        icon={isAdmin ? <ShieldIcon size={18} /> : <BuildingIcon size={18} />}
        actions={
          <Badge variant={isAdmin ? 'purple' : 'warning'}>
            {ROLE_TITLES[currentUser.role] || currentUser.role}
          </Badge>
        }
      >
        <form onSubmit={handleSaveAccount} className="stack-form">
          <div className="form-grid">
            <div className="field-group col-6">
              <label htmlFor="staff-fullname" className="field-label">
                {t('Ad Soyad / Yetkili İsmi', 'Full Name')}
              </label>
              <input
                id="staff-fullname"
                type="text"
                className="input"
                required
                value={form.fullName}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
              />
            </div>

            <div className="field-group col-6">
              <label htmlFor="staff-username" className="field-label">
                {t('Kullanıcı Adı', 'Username')}
              </label>
              <input
                id="staff-username"
                type="text"
                className="input"
                required
                value={form.username}
                onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
              />
            </div>

            <div className="field-group col-6">
              <label htmlFor="staff-email" className="field-label">
                {t('Kayıtlı E-Posta', 'Registered Email')}
              </label>
              <input
                id="staff-email"
                type="email"
                className="input"
                disabled
                value={form.email}
              />
            </div>

            <div className="field-group col-6">
              <label htmlFor="staff-phone" className="field-label">
                {t('İletişim Telefonu', 'Contact Phone')}
              </label>
              <input
                id="staff-phone"
                type="text"
                className="input tabular-nums"
                required
                value={form.phoneNumber}
                onChange={(e) => setForm((p) => ({ ...p, phoneNumber: e.target.value }))}
              />
            </div>
          </div>

          <div className="owner-save-row">
            <span className="section-subtitle">
              {t(
                'Bu hesap yönetim yetkisine sahip olduğundan oyuncu kartı / lig profili oluşturulmaz.',
                'Management accounts do not create a player card or league profile.'
              )}
            </span>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <CheckCircleIcon size={15} />
              <span>{saving ? t('Kaydediliyor...', 'Saving...') : t('Hesabı Güncelle', 'Update Account')}</span>
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        title={t('Güvenlik & Şifre Değiştir', 'Security & Change Password')}
        subtitle={t(
          'Hesap güvenliğiniz için güçlü bir şifre belirleyin.',
          'Choose a strong password to keep your management account secure.'
        )}
        icon={<LockIcon size={18} />}
      >
        <form onSubmit={handleChangePassword} className="stack-form">
          <div className="form-grid-3">
            <div className="field-group">
              <label htmlFor="staff-cur-pw" className="field-label">
                {t('Mevcut Şifre', 'Current Password')}
              </label>
              <input
                id="staff-cur-pw"
                type="password"
                className="input"
                required
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
              />
            </div>
            <div className="field-group">
              <label htmlFor="staff-new-pw" className="field-label">
                {t('Yeni Şifre', 'New Password')}
              </label>
              <input
                id="staff-new-pw"
                type="password"
                className="input"
                minLength={6}
                required
                value={pwForm.newPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
              />
            </div>
            <div className="field-group">
              <label htmlFor="staff-conf-pw" className="field-label">
                {t('Yeni Şifre (Tekrar)', 'Confirm New Password')}
              </label>
              <input
                id="staff-conf-pw"
                type="password"
                className="input"
                minLength={6}
                required
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
              />
            </div>
          </div>

          <div className="owner-save-row">
            <span className="section-subtitle">
              {t(
                'Şifre güncellendiğinde mevcut oturumunuz açık kalmaya devam eder.',
                'Your active session remains signed in after updating your password.'
              )}
            </span>
            <button type="submit" className="btn btn-outline" disabled={savingPw}>
              <RefreshIcon size={14} />
              <span>{savingPw ? t('Güncelleniyor...', 'Updating...') : t('Şifreyi Güncelle', 'Update Password')}</span>
            </button>
          </div>
        </form>
      </SectionCard>
    </div>
  );
}
