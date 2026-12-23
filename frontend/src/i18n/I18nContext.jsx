import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'sm-lang-pref';

const I18nContext = createContext({
  lang: 'tr',
  isEn: false,
  setLang: () => {},
  toggleLang: () => {},
  t: (tr) => tr,
  translateMessage: (msg) => msg,
});

// Exact + pattern translations for backend Turkish API messages when UI is in English
const EXACT_MESSAGES_TR_TO_EN = {
  'Oturumunuz kapatıldı.': 'You have been signed out.',
  'Giriş bilgileri hatalı.': 'Invalid login credentials.',
  'E-posta, telefon veya kullanıcı adı ile şifre zorunludur.': 'Email/phone/username and password are required.',
  'Kullanıcı bulunamadı.': 'User not found.',
  'Hesabınız şu anda askıya alınmıştır. Lütfen yöneticiyle iletişime geçin.':
    'Your account is currently suspended. Please contact an administrator.',
  'Bu e-posta adresi zaten kayıtlı.': 'This email address is already registered.',
  'Bu telefon numarası zaten kayıtlı.': 'This phone number is already registered.',
  'Bu kullanıcı adı zaten alınmış.': 'This username is already taken.',
  '6 haneli doğrulama kodu e-postanıza gönderildi.':
    'A 6-digit verification code has been sent to your email.',
  'Şifre sıfırlama kodu e-postanıza gönderildi.':
    'A password reset code has been sent to your email.',
  'Doğrulama kodu geçersiz veya süresi dolmuş.': 'Verification code is invalid or expired.',
  'Şifreniz başarıyla güncellendi.': 'Your password has been updated successfully.',
  'Şifreniz başarıyla değiştirildi.': 'Your password has been changed successfully.',
  'Mevcut şifre hatalı.': 'Current password is incorrect.',
  'Yeni şifre en az 6 karakter olmalıdır.': 'New password must be at least 6 characters.',
  'Bu işlem için giriş yapmanız gerekiyor.': 'Please sign in to perform this action.',
  'Bu işlem için yetkiniz bulunmuyor.': 'You do not have permission for this action.',
  'Sunucu tarafında beklenmeyen bir hata oluştu.': 'An unexpected server error occurred.',
  'Rezervasyon oluşturuldu ve maç kadrosu açıldı!': 'Reservation confirmed and match squad created!',
  'Rezervasyon iptal edildi.': 'Reservation cancelled.',
  'Geçmiş bir tarih veya saat için rezervasyon yapılamaz.':
    'You cannot book a slot in the past.',
  'Bu saat dilimi zaten rezerve edilmiş.': 'This time slot is already booked.',
  'Bu saat dilimi seçilemez.': 'This time slot is unavailable.',
  'Tesis yorumunuz kaydedildi!': 'Your facility review has been saved!',
  'Arkadaşlık isteği gönderildi.': 'Friend request sent.',
  'Arkadaşlık isteği kabul edildi.': 'Friend request accepted.',
  'Arkadaşlık kaldırıldı.': 'Friendship removed.',
  'Kendinize arkadaşlık isteği gönderemezsiniz.': 'You cannot send a friend request to yourself.',
  'Zaten arkadaşsınız.': 'You are already friends.',
  'Bekleyen bir arkadaşlık isteği zaten mevcut.': 'A pending friend request already exists.',
  'Oyuncu kadroya eklendi.': 'Player added to the squad.',
  'Oyuncu havuza eklendi.': 'Player added to the squad pool.',
  'Oyuncu kadrodan çıkarıldı.': 'Player removed from the squad.',
  'Oyuncu kadro havuzuna aktarıldı.': 'Player moved to the squad pool.',
  'Kaptan güncellendi.': 'Captain updated.',
  'Kaptanlık kaldırıldı.': 'Captaincy removed.',
  'Takım kaptanı atandı.': 'Team captain assigned.',
  'Maç tamamlandı ve skor kaydedildi.': 'Match completed and score saved.',
  'Değerlendirmeleriniz kaydedildi ve oyuncu formları güncellendi.':
    'Ratings saved and player form updated.',
  'Eksik oyuncu ilanınız yayınlandı.': 'Your open player listing has been published.',
  'Başvurunuz kaptana iletildi.': 'Your application has been sent to the captain.',
  'Başvuru onaylandı; oyuncu kadroya eklendi ve ücretler güncellendi.':
    'Application approved; player joined the squad and fees updated.',
  'Başvuru reddedildi.': 'Application rejected.',
  'İlan kapatıldı.': 'Listing closed.',
  'Turnuva oluşturuldu.': 'Tournament created.',
  'Turnuvaya katılımınız onaylandı!': 'Team registered for the tournament!',
  'Turnuva başlatıldı ve fikstür oluşturuldu.': 'Tournament started and fixtures generated.',
  'Fikstür maçı eklendi.': 'Fixture match added.',
  'Maç skoru ve puan durumu güncellendi.': 'Match score and standings updated.',
  'Takım oluşturuldu.': 'Team created.',
  'Üye takıma eklendi.': 'Member added to team.',
  'Üye takımdan çıkarıldı.': 'Member removed from team.',
  'Tesis bilgileri güncellendi.': 'Facility details updated.',
  'Yeni saha eklendi ve haftalık takvim oluşturuldu.': 'New pitch added and weekly schedule generated.',
  'Saha bilgileri güncellendi.': 'Pitch details updated.',
  'Prime Time ayarları güncellendi.': 'Prime Time settings updated.',
};

const PATTERN_TR_TO_EN = [
  [/^CON-01[:\s-]*/i, 'CON-01 (Double Booking Prevented): '],
  [/^CON-02[:\s-]*/i, 'CON-02 (Roster Capacity Limit): '],
  [/^CON-03[:\s-]*/i, 'CON-03 (Squad Lock Rule): '],
  [/^CON-04[:\s-]*/i, 'CON-04 (Minimum Rating Rule): '],
  [/^CON-05[:\s-]*/i, 'CON-05 (Minimum Reliability Rule): '],
  [/^CON-06[:\s-]*/i, 'CON-06 (Duplicate Application Prevented): '],
  [/^CON-07[:\s-]*/i, 'CON-07 (Self-Application Prevented): '],
  [/^CON-08[:\s-]*/i, 'CON-08 (Self-Rating Prevented): '],
  [/^CON-09[:\s-]*/i, 'CON-09 (Tournament Team Limit): '],
  [/^CON-10[:\s-]*/i, 'CON-10 (Duplicate Team Entry): '],
  [/^CON-11[:\s-]*/i, 'CON-11 (Past Slot Booking Blocked): '],
  [/^CON-12[:\s-]*/i, 'CON-12 (Unique Constraint): '],
  [/^CON-13[:\s-]*/i, 'CON-13 (Duplicate Player in Match): '],
  [/^CON-14[:\s-]*/i, 'CON-14 (Completed Match Locked): '],
  [/^Hoş geldiniz,\s*(.+)!$/i, 'Welcome back, $1!'],
  [/^(.+)\s+hesabı aktifleştirildi\.$/i, 'Account "$1" has been activated.'],
  [/^(.+)\s+hesabı askıya alındı\.$/i, 'Account "$1" has been suspended.'],
  [/^(.+)\s+yönetim ayarları kaydedildi\.$/i, 'Governance settings saved for $1.'],
  [/^@(.+)\s+kullanıcısına arkadaşlık isteği gönderildi\.$/i, 'Friend request sent to @$1.'],
  [/^(.+)\s+arkadaş listenizden çıkarıldı\.$/i, '$1 has been removed from your friends list.'],
  [/^Lütfen (\d+) saniye sonra tekrar deneyin\.$/i, 'Please wait $1 seconds before trying again.'],
  [/Geçmiş maçlar için eksik oyuncu ilanı açılamaz\.?/i, 'Cannot open a player listing for a past or completed match.'],
  [/Kendi ilanınıza başvuramazsınız\.?/i, 'You cannot apply to your own listing.'],
  [/Bu ilana zaten başvurdunuz\.?/i, 'You have already applied to this listing.'],
  [/Bu maçta zaten yer alıyorsunuz\.?/i, 'You are already part of this match.'],
  [/Minimum reyting şartını karşılamıyorsunuz\.?/i, 'Your overall rating does not meet the minimum requirement.'],
  [/Minimum güvenilirlik şartını karşılamıyorsunuz\.?/i, 'Your reliability score does not meet the minimum requirement.'],
  [/Bu saat dilimi başka bir rezervasyon tarafından dolu\.?/i, 'This time slot is already booked by another reservation.'],
  [/Bu maç zaten tamamlanmış\.?/i, 'This match has already been completed.'],
  [/Kadro kapasitesi dolu\.?/i, 'Match roster capacity is full.'],
];

function detectInitialLang() {
  try {
    const urlLang = new URLSearchParams(window.location.search).get('lang');
    if (urlLang === 'en' || urlLang === 'tr') return urlLang;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'tr') return saved;
  } catch {
    // Ignore storage/URL errors
  }
  return 'tr';
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(detectInitialLang);

  const setLang = useCallback((next) => {
    const normalized = next === 'en' ? 'en' : 'tr';
    setLangState(normalized);
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next = prev === 'tr' ? 'en' : 'tr';
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'en'
        ? 'Saha Merkezi — Turf Booking & Match Management'
        : 'Saha Merkezi — Halı Saha & Maç Yönetimi';
  }, [lang]);

  const isEn = lang === 'en';

  const t = useCallback((tr, en) => (lang === 'en' ? en : tr), [lang]);

  const translateMessage = useCallback(
    (msg) => {
      if (!msg || lang !== 'en') return msg;
      const text = String(msg).trim();
      if (EXACT_MESSAGES_TR_TO_EN[text]) {
        return EXACT_MESSAGES_TR_TO_EN[text];
      }
      let out = text;
      for (const [pattern, replacement] of PATTERN_TR_TO_EN) {
        if (pattern.test(out)) {
          out = out.replace(pattern, replacement);
        }
      }
      return out;
    },
    [lang]
  );

  const value = useMemo(
    () => ({ lang, isEn, setLang, toggleLang, t, translateMessage }),
    [lang, isEn, setLang, toggleLang, t, translateMessage]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
