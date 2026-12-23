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

const ROLE_TITLES = {
  Admin: 'Sistem Yöneticisi',
  Facility_Owner: 'Halı Saha Tesisi Sahibi',
};

export default function StaffAccountTab({ currentUser, onUserUpdated, notify }) {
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
      notify('success', 'Kurumsal hesap bilgileriniz güncellendi.');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword.length < 6) {
      notify('error', 'Yeni şifre en az 6 karakter olmalıdır.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      notify('error', 'Yeni şifre ile şifre tekrarı uyuşmuyor.');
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
        title="Yetkili Hesap Bilgileri"
        subtitle="Yönetim ve tesis portalında görünen kimlik, kullanıcı adı ve iletişim bilgilerinizi güncelleyin."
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
                Ad Soyad / Yetkili İsmi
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
                Kullanıcı Adı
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
                Kayıtlı E-Posta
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
                İletişim Telefonu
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
              Bu hesap yönetim yetkisine sahip olduğundan oyuncu kartı / lig profili oluşturulmaz.
            </span>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <CheckCircleIcon size={15} />
              <span>{saving ? 'Kaydediliyor...' : 'Hesabı Güncelle'}</span>
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        title="Güvenlik & Şifre Değiştir"
        subtitle="Hesap güvenliğiniz için güçlü bir şifre belirleyin."
        icon={<LockIcon size={18} />}
      >
        <form onSubmit={handleChangePassword} className="stack-form">
          <div className="form-grid-3">
            <div className="field-group">
              <label htmlFor="staff-cur-pw" className="field-label">
                Mevcut Şifre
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
                Yeni Şifre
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
                Yeni Şifre (Tekrar)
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
              Şifre güncellendiğinde mevcut oturumunuz açık kalmaya devam eder.
            </span>
            <button type="submit" className="btn btn-outline" disabled={savingPw}>
              <RefreshIcon size={14} />
              <span>{savingPw ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}</span>
            </button>
          </div>
        </form>
      </SectionCard>
    </div>
  );
}
