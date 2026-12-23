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
import { useI18n } from '../i18n/I18nContext';

export default function AuthPages({
  mode = 'login',
  onModeChange,
  onAuthSuccess,
  onBack,
  notify,
}) {
  const { t } = useI18n();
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
      notify('error', t('Lütfen e-postanıza gelen 6 haneli doğrulama kodunu girin.', 'Please enter the 6-digit verification code sent to your email.'));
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
        t(
          `E-posta adresiniz doğrulandı ve hesabınız oluşturuldu, ${res.user.fullName}!`,
          `Email verified and account created, ${res.user.fullName}!`
        )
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
      notify('error', t('Lütfen e-posta adresinizi, kullanıcı adınızı veya telefon numaranızı girin.', 'Please enter your email, username, or phone number.'));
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
      notify('error', t('Lütfen e-postanıza gelen 6 haneli sıfırlama kodunu girin.', 'Please enter the 6-digit reset code sent to your email.'));
      return;
    }
    if (forgotNewPassword.length < 6) {
      notify('error', t('Yeni şifre en az 6 karakter olmalıdır.', 'New password must be at least 6 characters.'));
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      notify('error', t('Yeni şifre ile şifre tekrarı uyuşmuyor.', 'New password and confirmation do not match.'));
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
            <span>{t('Halı Sahalara Dön', 'Back to Pitches')}</span>
          </button>

          <div className="auth-mode-switch" role="tablist" aria-label={t('Kimlik doğrulama seçimi', 'Authentication mode')}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-switch-btn ${mode === 'login' ? 'active' : ''}`}
              onClick={() => onModeChange('login')}
            >
              {t('Giriş Yap', 'Sign In')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`auth-switch-btn ${mode === 'register' ? 'active' : ''}`}
              onClick={() => onModeChange('register')}
            >
              {t('Kayıt Ol', 'Sign Up')}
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
                ? t('Saha Merkezi Hesabına Giriş Yap', 'Sign In to Saha Merkezi')
                : mode === 'forgot'
                ? t('Şifre Sıfırlama', 'Reset Password')
                : t('Yeni Oyuncu Hesabı Oluştur', 'Create a Player Account')}
            </h2>
            <p className="auth-subtitle">
              {mode === 'login'
                ? t(
                    'Haftalık saha takviminden rezervasyon yapmak, tesis değerlendirmek ve oyuncu kartınızı düzenlemek için giriş yapın.',
                    'Sign in to book weekly pitch slots, review facilities, build match lineups, and customize your player card.'
                  )
                : mode === 'forgot'
                ? t(
                    'Kayıtlı e-posta adresinize gönderilecek 6 haneli doğrulama koduyla şifrenizi güvenle yenileyin.',
                    'Safely reset your password using the 6-digit verification code sent to your registered email.'
                  )
                : t(
                    'Hızlıca hesabınızı oluşturun; ilçe, mevki, güçlü ayak ve özel oyuncu kartınızı bir sonraki adımda Profilim sekmesinden ayarlayın.',
                    'Create your account quickly; set your district, position, preferred foot, and custom player card next under My Profile.'
                  )}
            </p>
          </div>
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="form-grid" style={{ marginBottom: 0 }}>
            <div className="field-group col-12">
              <label htmlFor="login-identifier" className="field-label">
                {t('E-posta, Telefon veya Kullanıcı Adı', 'Email, Phone, or Username')}
              </label>
              <input
                id="login-identifier"
                type="text"
                className="input"
                placeholder={t('ör. kullanici_adi veya ornek@gmail.com', 'e.g. username or name@gmail.com')}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="field-group col-12">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="login-password" className="field-label" style={{ marginBottom: 0 }}>
                  {t('Şifre', 'Password')}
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
                  {t('Şifremi Unuttum?', 'Forgot Password?')}
                </button>
              </div>
              <input
                id="login-password"
                type="password"
                className="input"
                placeholder={t('Şifrenizi girin', 'Enter your password')}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                required
              />
            </div>

            <div className="field-group col-12" style={{ marginTop: '4px' }}>
              <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                <LogInIcon size={16} />
                <span>{loading ? t('Giriş Yapılıyor...', 'Signing In...') : t('Giriş Yap', 'Sign In')}</span>
              </button>
            </div>

            <div className="col-12 auth-footer-note">
              <ShieldIcon size={14} />
              <span>
                {t('Henüz hesabınız yok mu?', "Don't have an account yet?")}{' '}
                <button
                  type="button"
                  className="auth-inline-link"
                  onClick={() => onModeChange('register')}
                >
                  {t('Hemen Kayıt Olun', 'Sign Up Now')}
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
                      <strong>{forgotMaskedEmail}</strong>{' '}
                      {t(
                        'adresine gönderilen 6 haneli şifre sıfırlama kodunu girin (10 dakika geçerlidir).',
                        '— enter the 6-digit password reset code sent to this address (valid for 10 minutes).'
                      )}
                    </>
                  ) : (
                    <>
                      {t(
                        'Eşleşen bir hesap varsa 6 haneli sıfırlama kodu kayıtlı e-posta adresinize gönderildi (10 dakika geçerlidir).',
                        'If a matching account exists, a 6-digit reset code was sent to its registered email (valid for 10 minutes).'
                      )}
                    </>
                  )}
                </div>

                {forgotDevCode && (
                  <div className="dev-otp-hint tabular-nums">
                    {t(
                      'Yerel Geliştirme Önizleme Kodu (SMTP tanımlı değil):',
                      'Local Dev Preview Code (SMTP not configured):'
                    )}{' '}
                    <strong>{forgotDevCode}</strong>
                  </div>
                )}

                <div className="field-group" style={{ marginTop: '12px' }}>
                  <label htmlFor="forgot-code" className="field-label">
                    {t('6 Haneli Sıfırlama Kodu', '6-Digit Reset Code')}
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
                      {t('Yeni Şifre', 'New Password')}
                    </label>
                    <input
                      id="forgot-new-pw"
                      type="password"
                      className="input"
                      placeholder={t('En az 6 karakter', 'At least 6 characters')}
                      minLength={6}
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field-group col-6">
                    <label htmlFor="forgot-conf-pw" className="field-label">
                      {t('Yeni Şifre (Tekrar)', 'Confirm New Password')}
                    </label>
                    <input
                      id="forgot-conf-pw"
                      type="password"
                      className="input"
                      placeholder={t('Şifreyi tekrar girin', 'Re-enter password')}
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
                    <span>{loading ? t('Güncelleniyor...', 'Updating...') : t('Şifreyi Güncelle', 'Update Password')}</span>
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
                        ? t(`Tekrar Gönder (${forgotCooldown}s)`, `Resend (${forgotCooldown}s)`)
                        : t('Kodu Tekrar Gönder', 'Resend Code')}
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
                    <span>{t('Geri Dön', 'Go Back')}</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSendForgotCode} className="form-grid" style={{ marginBottom: 0 }}>
              <div className="field-group col-12">
                <label htmlFor="forgot-identifier" className="field-label">
                  {t('E-posta, Kullanıcı Adı veya Telefon', 'Email, Username, or Phone')}
                </label>
                <input
                  id="forgot-identifier"
                  type="text"
                  className="input"
                  placeholder={t('ör. kullanici_adi veya ornek@gmail.com', 'e.g. username or name@gmail.com')}
                  value={forgotIdentifier}
                  onChange={(e) => setForgotIdentifier(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="field-group col-12" style={{ marginTop: '4px' }}>
                <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                  <LockIcon size={16} />
                  <span>{loading ? t('Kod Gönderiliyor...', 'Sending Code...') : t('Sıfırlama Kodu Gönder', 'Send Reset Code')}</span>
                </button>
              </div>

              <div className="col-12 auth-footer-note">
                <ArrowLeftIcon size={14} />
                <span>
                  {t('Şifrenizi hatırladınız mı?', 'Remembered your password?')}{' '}
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={() => onModeChange('login')}
                  >
                    {t('Giriş Ekranına Dön', 'Back to Sign In')}
                  </button>
                </span>
              </div>
            </form>
          )
        ) : registerStep === 'verify' ? (
          <form onSubmit={handleRegister} className="form-grid" style={{ marginBottom: 0 }}>
            <div className="col-12 verify-code-box">
              <div className="verify-code-target">
                <strong>{email}</strong>{' '}
                {t(
                  'adresine gönderilen 6 haneli doğrulama kodunu girin (10 dakika geçerlidir).',
                  '— enter the 6-digit verification code sent to this address (valid for 10 minutes).'
                )}
              </div>

              {devPreviewCode && (
                <div className="dev-otp-hint tabular-nums">
                  {t(
                    'Yerel Geliştirme Önizleme Kodu (SMTP tanımlı değil):',
                    'Local Dev Preview Code (SMTP not configured):'
                  )}{' '}
                  <strong>{devPreviewCode}</strong>
                </div>
              )}

              <div className="field-group" style={{ marginTop: '12px' }}>
                <label htmlFor="reg-verify-code" className="field-label">
                  {t('6 Haneli Doğrulama Kodu', '6-Digit Verification Code')}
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
                  <span>
                    {loading
                      ? t('Doğrulanıyor...', 'Verifying...')
                      : t('Doğrula ve Kaydı Tamamla', 'Verify & Complete Sign Up')}
                  </span>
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
                      ? t(`Tekrar Gönder (${resendCooldown}s)`, `Resend (${resendCooldown}s)`)
                      : t('Kodu Tekrar Gönder', 'Resend Code')}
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
                  <span>{t('Bilgileri Düzenle', 'Edit Info')}</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSendRegisterCode} className="form-grid" style={{ marginBottom: 0 }}>
            <div className="field-group col-6">
              <label htmlFor="reg-fullname" className="field-label">
                {t('Ad Soyad', 'Full Name')}
              </label>
              <input
                id="reg-fullname"
                type="text"
                className="input"
                placeholder={t('Adınız ve Soyadınız', 'Your full name')}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="field-group col-6">
              <label htmlFor="reg-username" className="field-label">
                {t('Kullanıcı Adı (@username)', 'Username (@username)')}
              </label>
              <input
                id="reg-username"
                type="text"
                className="input"
                placeholder={t('ör. kullanici_adi', 'e.g. player_name')}
                minLength={3}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(sanitizeUsernameInput(e.target.value))}
                required
              />
            </div>

            <div className="field-group col-6">
              <label htmlFor="reg-phone" className="field-label">
                {t('Telefon Numarası', 'Phone Number')}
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
                {t('E-posta Adresi', 'Email Address')}
              </label>
              <input
                id="reg-email"
                type="email"
                className="input"
                placeholder={t('ornek@gmail.com', 'example@gmail.com')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field-group col-12">
              <label htmlFor="reg-password" className="field-label">
                {t('Şifre (En az 6 karakter)', 'Password (At least 6 characters)')}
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
                <span>
                  {loading
                    ? t('Doğrulama Kodu Gönderiliyor...', 'Sending Verification Code...')
                    : t('Doğrulama Kodu Gönder', 'Send Verification Code')}
                </span>
              </button>
            </div>

            <div className="col-12 auth-footer-note">
              <span>
                {t('Zaten hesabınız var mı?', 'Already have an account?')}{' '}
                <button
                  type="button"
                  className="auth-inline-link"
                  onClick={() => onModeChange('login')}
                >
                  {t('Giriş Yapın', 'Sign In')}
                </button>
              </span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
