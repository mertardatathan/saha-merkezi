import React, { useEffect, useState } from 'react';
import { api, setStoredToken } from '../api';
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  LockIcon,
  LogInIcon,
  PitchIcon,
  RefreshIcon,
  ShieldIcon,
  UserPlusIcon,
} from './Icons';

export default function AuthPages({
  mode = 'login',
  onModeChange,
  onAuthSuccess,
  onBack,
  notify,
}) {
  const [loading, setLoading] = useState(false);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Streamlined Register fields (footballer details & player card live under "Profilim")
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [registerStep, setRegisterStep] = useState('form'); // 'form' | 'verify'
  const [verificationCode, setVerificationCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [devPreviewCode, setDevPreviewCode] = useState(null);

  // Forgot Password fields
  const [forgotStep, setForgotStep] = useState('request'); // 'request' | 'reset'
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotCode, setForgotCode] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotMaskedEmail, setForgotMaskedEmail] = useState('');
  const [forgotCooldown, setForgotCooldown] = useState(0);
  const [forgotDevCode, setForgotDevCode] = useState(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  useEffect(() => {
    if (forgotCooldown <= 0) return;
    const t = setTimeout(() => setForgotCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [forgotCooldown]);

  useEffect(() => {
    if (mode === 'login') {
      setRegisterStep('form');
      setVerificationCode('');
      setDevPreviewCode(null);
      setForgotStep('request');
      setForgotCode('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setForgotDevCode(null);
    }
  }, [mode]);

  const sanitizeUsernameInput = (raw) =>
    raw
      .replace(/ğ/gi, 'g')
      .replace(/ü/gi, 'u')
      .replace(/ş/gi, 's')
      .replace(/ı|İ/g, 'i')
      .replace(/ö/gi, 'o')
      .replace(/ç/gi, 'c')
      .toLowerCase()
      .replace(/[^a-z0-9_.]/g, '')
      .slice(0, 32);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.login({ identifier, password: loginPassword });
      setStoredToken(res.token);
      notify('success', `Hoş geldiniz, ${res.user.fullName}!`);
      onAuthSuccess(res.user, false);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSendRegisterCode = async (e) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const res = await api.sendRegisterCode({
        fullName,
        username,
        email,
        phoneNumber,
        password: regPassword,
      });
      setRegisterStep('verify');
      setVerificationCode('');
      setResendCooldown(Number(res.cooldownSeconds || 45));
      setDevPreviewCode(res.devPreviewCode || null);
      notify('success', res.message || '6 haneli doğrulama kodu e-postanıza gönderildi.');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (verificationCode.trim().length !== 6) {
      notify('error', 'Lütfen e-postanıza gelen 6 haneli doğrulama kodunu girin.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.register({
        fullName,
        username,
        email,
        phoneNumber,
        password: regPassword,
        verificationCode: verificationCode.trim(),
      });
      setStoredToken(res.token);
      notify(
        'success',
        `E-posta adresiniz doğrulandı ve hesabınız oluşturuldu, ${res.user.fullName}!`
      );
      onAuthSuccess(res.user, true);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSendForgotCode = async (e) => {
    if (e) e.preventDefault();
    if (forgotIdentifier.trim().length < 2) {
      notify('error', 'Lütfen e-posta adresinizi, kullanıcı adınızı veya telefon numaranızı girin.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.forgotPassword({ identifier: forgotIdentifier.trim() });
      setForgotStep('reset');
      setForgotCode('');
      setForgotMaskedEmail(res.maskedEmail || '');
      setForgotCooldown(Number(res.cooldownSeconds || 45));
      setForgotDevCode(res.devPreviewCode || null);
      notify('success', res.message || 'Şifre sıfırlama kodu e-postanıza gönderildi.');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (forgotCode.trim().length !== 6) {
      notify('error', 'Lütfen e-postanıza gelen 6 haneli sıfırlama kodunu girin.');
      return;
    }
    if (forgotNewPassword.length < 6) {
      notify('error', 'Yeni şifre en az 6 karakter olmalıdır.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      notify('error', 'Yeni şifre ile şifre tekrarı uyuşmuyor.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.resetPassword({
        identifier: forgotIdentifier.trim(),
        verificationCode: forgotCode.trim(),
        newPassword: forgotNewPassword,
      });
      setIdentifier(forgotIdentifier.trim());
      setLoginPassword('');
      setForgotStep('request');
      setForgotCode('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setForgotDevCode(null);
      notify('success', res.message || 'Şifreniz güncellendi. Yeni şifrenizle giriş yapabilirsiniz.');
      onModeChange('login');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-top-row">
          <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
            <ArrowLeftIcon size={15} />
            <span>Halı Sahalara Dön</span>
          </button>

          <div className="auth-mode-switch" role="tablist" aria-label="Kimlik doğrulama seçimi">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-switch-btn ${mode === 'login' ? 'active' : ''}`}
              onClick={() => onModeChange('login')}
            >
              Giriş Yap
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`auth-switch-btn ${mode === 'register' ? 'active' : ''}`}
              onClick={() => onModeChange('register')}
            >
              Kayıt Ol
            </button>
          </div>
        </div>

        <div className="auth-brand-header">
          <div className="auth-brand-icon" aria-hidden="true">
            {mode === 'login' || mode === 'forgot' ? <LockIcon size={22} /> : <PitchIcon size={22} />}
          </div>
          <div>
            <h2 className="auth-title">
              {mode === 'login'
                ? 'Saha Merkezi Hesabına Giriş Yap'
                : mode === 'forgot'
                ? 'Şifre Sıfırlama'
                : 'Yeni Oyuncu Hesabı Oluştur'}
            </h2>
            <p className="auth-subtitle">
              {mode === 'login'
                ? 'Haftalık saha takviminden rezervasyon yapmak, tesis değerlendirmek ve oyuncu kartınızı düzenlemek için giriş yapın.'
                : mode === 'forgot'
                ? 'Kayıtlı e-posta adresinize gönderilecek 6 haneli doğrulama koduyla şifrenizi güvenle yenileyin.'
                : 'Hızlıca hesabınızı oluşturun; ilçe, mevki, güçlü ayak ve özel oyuncu kartınızı bir sonraki adımda Profilim sekmesinden ayarlayın.'}
            </p>
          </div>
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="form-grid" style={{ marginBottom: 0 }}>
            <div className="field-group col-12">
              <label htmlFor="login-identifier" className="field-label">
                E-posta, Telefon veya Kullanıcı Adı
              </label>
              <input
                id="login-identifier"
                type="text"
                className="input"
                placeholder="ör. mertarda@sahamerkezi.com veya 05551000006"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="field-group col-12">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="login-password" className="field-label" style={{ marginBottom: 0 }}>
                  Şifre
                </label>
                <button
                  type="button"
                  className="auth-inline-link"
                  style={{ fontSize: '0.8rem' }}
                  onClick={() => {
                    setForgotIdentifier(identifier.trim());
                    setForgotStep('request');
                    onModeChange('forgot');
                  }}
                >
                  Şifremi Unuttum?
                </button>
              </div>
              <input
                id="login-password"
                type="password"
                className="input"
                placeholder="Şifrenizi girin"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                required
              />
            </div>

            <div className="field-group col-12" style={{ marginTop: '4px' }}>
              <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                <LogInIcon size={16} />
                <span>{loading ? 'Giriş Yapılıyor...' : 'Giriş Yap'}</span>
              </button>
            </div>

            <div className="col-12 auth-footer-note">
              <ShieldIcon size={14} />
              <span>
                Henüz hesabınız yok mu?{' '}
                <button
                  type="button"
                  className="auth-inline-link"
                  onClick={() => onModeChange('register')}
                >
                  Hemen Kayıt Olun
                </button>
              </span>
            </div>
          </form>
        ) : mode === 'forgot' ? (
          forgotStep === 'reset' ? (
            <form onSubmit={handleResetPassword} className="form-grid" style={{ marginBottom: 0 }}>
              <div className="col-12 verify-code-box">
                <div className="verify-code-target">
                  {forgotMaskedEmail ? (
                    <>
                      <strong>{forgotMaskedEmail}</strong> adresine gönderilen{' '}
                      <strong>6 haneli</strong> şifre sıfırlama kodunu girin (10 dakika geçerlidir).
                    </>
                  ) : (
                    <>
                      Eşleşen bir hesap varsa <strong>6 haneli</strong> sıfırlama kodu kayıtlı
                      e-posta adresinize gönderildi (10 dakika geçerlidir).
                    </>
                  )}
                </div>

                {forgotDevCode && (
                  <div className="dev-otp-hint tabular-nums">
                    Yerel Geliştirme Önizleme Kodu (SMTP tanımlı değil):{' '}
                    <strong>{forgotDevCode}</strong>
                  </div>
                )}

                <div className="field-group" style={{ marginTop: '12px' }}>
                  <label htmlFor="forgot-code" className="field-label">
                    6 Haneli Sıfırlama Kodu
                  </label>
                  <input
                    id="forgot-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    className="input verify-code-input tabular-nums"
                    placeholder="• • • • • •"
                    value={forgotCode}
                    onChange={(e) =>
                      setForgotCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))
                    }
                    required
                    autoFocus
                  />
                </div>

                <div className="form-grid" style={{ marginTop: '12px', marginBottom: 0 }}>
                  <div className="field-group col-6">
                    <label htmlFor="forgot-new-pw" className="field-label">
                      Yeni Şifre
                    </label>
                    <input
                      id="forgot-new-pw"
                      type="password"
                      className="input"
                      placeholder="En az 6 karakter"
                      minLength={6}
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field-group col-6">
                    <label htmlFor="forgot-conf-pw" className="field-label">
                      Yeni Şifre (Tekrar)
                    </label>
                    <input
                      id="forgot-conf-pw"
                      type="password"
                      className="input"
                      placeholder="Şifreyi tekrar girin"
                      minLength={6}
                      value={forgotConfirmPassword}
                      onChange={(e) => setForgotConfirmPassword(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="verify-code-actions">
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={loading || forgotCode.length !== 6}
                  >
                    <CheckCircleIcon size={16} />
                    <span>{loading ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={loading || forgotCooldown > 0}
                    onClick={handleSendForgotCode}
                  >
                    <RefreshIcon size={15} />
                    <span>
                      {forgotCooldown > 0
                        ? `Tekrar Gönder (${forgotCooldown}s)`
                        : 'Kodu Tekrar Gönder'}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={loading}
                    onClick={() => {
                      setForgotStep('request');
                      setForgotCode('');
                    }}
                  >
                    <ArrowLeftIcon size={15} />
                    <span>Geri Dön</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSendForgotCode} className="form-grid" style={{ marginBottom: 0 }}>
              <div className="field-group col-12">
                <label htmlFor="forgot-identifier" className="field-label">
                  E-posta, Kullanıcı Adı veya Telefon
                </label>
                <input
                  id="forgot-identifier"
                  type="text"
                  className="input"
                  placeholder="ör. lightning veya kullanici@gmail.com"
                  value={forgotIdentifier}
                  onChange={(e) => setForgotIdentifier(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="field-group col-12" style={{ marginTop: '4px' }}>
                <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                  <LockIcon size={16} />
                  <span>{loading ? 'Kod Gönderiliyor...' : 'Sıfırlama Kodu Gönder'}</span>
                </button>
              </div>

              <div className="col-12 auth-footer-note">
                <ArrowLeftIcon size={14} />
                <span>
                  Şifrenizi hatırladınız mı?{' '}
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={() => onModeChange('login')}
                  >
                    Giriş Ekranına Dön
                  </button>
                </span>
              </div>
            </form>
          )
        ) : registerStep === 'verify' ? (
          <form onSubmit={handleRegister} className="form-grid" style={{ marginBottom: 0 }}>
            <div className="col-12 verify-code-box">
              <div className="verify-code-target">
                <strong>{email}</strong> adresine gönderilen <strong>6 haneli</strong> doğrulama
                kodunu girin (10 dakika geçerlidir).
              </div>

              {devPreviewCode && (
                <div className="dev-otp-hint tabular-nums">
                  Yerel Geliştirme Önizleme Kodu (SMTP tanımlı değil):{' '}
                  <strong>{devPreviewCode}</strong>
                </div>
              )}

              <div className="field-group" style={{ marginTop: '12px' }}>
                <label htmlFor="reg-verify-code" className="field-label">
                  6 Haneli Doğrulama Kodu
                </label>
                <input
                  id="reg-verify-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  className="input verify-code-input tabular-nums"
                  placeholder="• • • • • •"
                  value={verificationCode}
                  onChange={(e) =>
                    setVerificationCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))
                  }
                  required
                  autoFocus
                />
              </div>

              <div className="verify-code-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading || verificationCode.length !== 6}
                >
                  <CheckCircleIcon size={16} />
                  <span>{loading ? 'Doğrulanıyor...' : 'Doğrula ve Kaydı Tamamla'}</span>
                </button>

                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={loading || resendCooldown > 0}
                  onClick={handleSendRegisterCode}
                >
                  <RefreshIcon size={15} />
                  <span>
                    {resendCooldown > 0
                      ? `Tekrar Gönder (${resendCooldown}s)`
                      : 'Kodu Tekrar Gönder'}
                  </span>
                </button>

                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={loading}
                  onClick={() => {
                    setRegisterStep('form');
                    setVerificationCode('');
                  }}
                >
                  <ArrowLeftIcon size={15} />
                  <span>Bilgileri Düzenle</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSendRegisterCode} className="form-grid" style={{ marginBottom: 0 }}>
            <div className="field-group col-6">
              <label htmlFor="reg-fullname" className="field-label">
                Ad Soyad
              </label>
              <input
                id="reg-fullname"
                type="text"
                className="input"
                placeholder="Adınız ve Soyadınız"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="field-group col-6">
              <label htmlFor="reg-username" className="field-label">
                Kullanıcı Adı (@username)
              </label>
              <input
                id="reg-username"
                type="text"
                className="input"
                placeholder="ör. kullanici_adi"
                minLength={3}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(sanitizeUsernameInput(e.target.value))}
                required
              />
            </div>

            <div className="field-group col-6">
              <label htmlFor="reg-phone" className="field-label">
                Telefon Numarası
              </label>
              <input
                id="reg-phone"
                type="tel"
                className="input"
                placeholder="05XX XXX XX XX"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                required
              />
            </div>

            <div className="field-group col-6">
              <label htmlFor="reg-email" className="field-label">
                E-posta Adresi
              </label>
              <input
                id="reg-email"
                type="email"
                className="input"
                placeholder="ornek@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field-group col-12">
              <label htmlFor="reg-password" className="field-label">
                Şifre (En az 6 karakter)
              </label>
              <input
                id="reg-password"
                type="password"
                className="input"
                placeholder="••••••••"
                minLength={6}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                required
              />
            </div>

            <div className="field-group col-12" style={{ marginTop: '4px' }}>
              <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                <UserPlusIcon size={16} />
                <span>{loading ? 'Doğrulama Kodu Gönderiliyor...' : 'Doğrulama Kodu Gönder'}</span>
              </button>
            </div>

            <div className="col-12 auth-footer-note">
              <span>
                Zaten hesabınız var mı?{' '}
                <button
                  type="button"
                  className="auth-inline-link"
                  onClick={() => onModeChange('login')}
                >
                  Giriş Yapın
                </button>
              </span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
