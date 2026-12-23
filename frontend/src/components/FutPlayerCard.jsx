import React from 'react';
import { getOvrFormDelta } from './ui/Primitives';

function CountryFlagSvg({ code = 'TR' }) {
  const c = String(code || 'TR').toUpperCase();
  if (c === 'BR') {
    return (
      <svg viewBox="0 0 30 20" className="fut-flag-svg" aria-label="Brezilya">
        <rect width="30" height="20" rx="1.5" fill="#009c3b" />
        <polygon points="15,2 27,10 15,18 3,10" fill="#ffdf00" />
        <circle cx="15" cy="10" r="4" fill="#002776" />
      </svg>
    );
  }
  if (c === 'AR') {
    return (
      <svg viewBox="0 0 30 20" className="fut-flag-svg" aria-label="Arjantin">
        <rect width="30" height="20" rx="1.5" fill="#75aadb" />
        <rect y="6.6" width="30" height="6.8" fill="#ffffff" />
        <circle cx="15" cy="10" r="2.3" fill="#f6b40e" />
      </svg>
    );
  }
  if (c === 'DE') {
    return (
      <svg viewBox="0 0 30 20" className="fut-flag-svg" aria-label="Almanya">
        <rect width="30" height="6.7" fill="#111111" />
        <rect y="6.7" width="30" height="6.7" fill="#dd0000" />
        <rect y="13.4" width="30" height="6.6" fill="#ffce00" />
      </svg>
    );
  }
  if (c === 'FR') {
    return (
      <svg viewBox="0 0 30 20" className="fut-flag-svg" aria-label="Fransa">
        <rect width="10" height="20" fill="#0055a4" />
        <rect x="10" width="10" height="20" fill="#ffffff" />
        <rect x="20" width="10" height="20" fill="#ef4135" />
      </svg>
    );
  }
  if (c === 'ES') {
    return (
      <svg viewBox="0 0 30 20" className="fut-flag-svg" aria-label="İspanya">
        <rect width="30" height="20" fill="#aa151b" />
        <rect y="5" width="30" height="10" fill="#f1bf00" />
      </svg>
    );
  }
  if (c === 'PT') {
    return (
      <svg viewBox="0 0 30 20" className="fut-flag-svg" aria-label="Portekiz">
        <rect width="12" height="20" fill="#006600" />
        <rect x="12" width="18" height="20" fill="#ff0000" />
        <circle cx="12" cy="10" r="3.5" fill="#ffcc00" />
      </svg>
    );
  }
  if (c === 'IT') {
    return (
      <svg viewBox="0 0 30 20" className="fut-flag-svg" aria-label="İtalya">
        <rect width="10" height="20" fill="#009246" />
        <rect x="10" width="10" height="20" fill="#ffffff" />
        <rect x="20" width="10" height="20" fill="#ce2b37" />
      </svg>
    );
  }
  if (c === 'NL') {
    return (
      <svg viewBox="0 0 30 20" className="fut-flag-svg" aria-label="Hollanda">
        <rect width="30" height="6.7" fill="#ae1c28" />
        <rect y="6.7" width="30" height="6.7" fill="#ffffff" />
        <rect y="13.4" width="30" height="6.6" fill="#21468b" />
      </svg>
    );
  }
  if (c === 'GB') {
    return (
      <svg viewBox="0 0 30 20" className="fut-flag-svg" aria-label="İngiltere">
        <rect width="30" height="20" fill="#012169" />
        <path d="M0,0 L30,20 M30,0 L0,20" stroke="#ffffff" strokeWidth="3.2" />
        <path d="M0,0 L30,20 M30,0 L0,20" stroke="#c8102e" strokeWidth="1.6" />
        <path d="M15,0 V20 M0,10 H30" stroke="#ffffff" strokeWidth="5" />
        <path d="M15,0 V20 M0,10 H30" stroke="#c8102e" strokeWidth="2.8" />
      </svg>
    );
  }
  // Default: Türkiye
  return (
    <svg viewBox="0 0 30 20" className="fut-flag-svg" aria-label="Türkiye">
      <rect width="30" height="20" rx="1.5" fill="#e30a17" />
      <circle cx="11.5" cy="10" r="4.8" fill="#ffffff" />
      <circle cx="12.7" cy="10" r="3.85" fill="#e30a17" />
      <polygon
        points="18.2,10 19.7,10.5 19.2,9 20.4,8 18.8,8 18.2,6.6 17.7,8 16.1,8 17.3,9 16.8,10.5"
        fill="#ffffff"
        transform="rotate(-12 18.2 9)"
      />
    </svg>
  );
}

function ClubCrestSvg() {
  return (
    <svg viewBox="0 0 36 40" className="fut-crest-svg" aria-label="Saha Merkezi Kulüp Arması">
      <path
        d="M18 2 L32 7 V19 C32 28 24 35 18 38 C12 35 4 28 4 19 V7 L18 2 Z"
        fill="#1f6f43"
        stroke="#8d7a36"
        strokeWidth="2.2"
      />
      <path d="M18 5 L28 8.8 V18.5 C28 25.5 22 31.2 18 33.8 C14 31.2 8 25.5 8 18.5 V8.8 L18 5 Z" fill="#175231" />
      <circle cx="18" cy="18.5" r="6.2" fill="#ffffff" stroke="#8d7a36" strokeWidth="1.2" />
      <polygon points="18,14.5 21,16.8 19.8,20.3 16.2,20.3 15,16.8" fill="#1f2328" />
    </svg>
  );
}

function PlaceholderPortraitSvg() {
  return (
    <svg viewBox="0 0 180 190" className="fut-placeholder-svg" aria-hidden="true">
      <circle cx="90" cy="64" r="34" fill="rgba(92, 83, 27, 0.22)" />
      <path
        d="M28 184 C30 134 54 114 90 114 C126 114 150 134 152 184 Z"
        fill="rgba(92, 83, 27, 0.18)"
      />
    </svg>
  );
}

export default function FutPlayerCard({
  player,
  maxWidth = 330,
  className = '',
}) {
  const pace = Number(player?.paceRating ?? 70);
  const shooting = Number(player?.shootingRating ?? 70);
  const passing = Number(player?.passingRating ?? 70);
  const dribbling = Number(player?.dribblingRating ?? 70);
  const defending = Number(player?.defendingRating ?? 70);
  const physical = Number(player?.physicalRating ?? 70);

  const computedOverall = Math.min(
    99,
    Math.max(1, Math.round((pace + shooting + passing + dribbling + defending + physical) / 6))
  );
  const ovr = player?.overallRating ?? computedOverall;
  const ovrDelta = getOvrFormDelta(player);

  const rawName = (player?.cardName || player?.fullName || 'OYUNCU').trim().toUpperCase();
  const displayName = rawName.length > 22 ? rawName.slice(0, 22) : rawName;
  const isLongName = displayName.length > 12;

  const position = (player?.cardPosition || player?.preferredPosition || 'MID')
    .trim()
    .toUpperCase();

  const zoom = Number(player?.avatarZoom ?? 1);
  const offsetX = Number(player?.avatarOffsetX ?? 0);
  const offsetY = Number(player?.avatarOffsetY ?? 0);

  return (
    <div
      className={`fut-card-wrap ${className}`}
      style={{ maxWidth: `${maxWidth}px` }}
    >
      <div className="fut-card-canvas">
        <img
          src="/fifa-card-template.png"
          alt="Oyuncu Kartı Şablonu"
          className="fut-card-template-img"
          draggable={false}
        />

        {/* Left Column: OVR, Position, Flag, Crest */}
        <div className="fut-card-ovr tabular-nums">
          <span>{ovr}</span>
          {ovrDelta !== 0 && (
            <span
              className={`fut-ovr-delta ${ovrDelta > 0 ? 'fut-ovr-delta--up' : 'fut-ovr-delta--down'}`}
            >
              {ovrDelta > 0 ? `+${ovrDelta}` : ovrDelta}
            </span>
          )}
        </div>
        <div className="fut-card-pos">{position}</div>
        <div className="fut-card-flag">
          <CountryFlagSvg code={player?.nationality || 'TR'} />
        </div>
        <div className="fut-card-crest">
          <ClubCrestSvg />
        </div>

        {/* Center/Right Player Portrait Area */}
        <div className="fut-card-portrait-frame">
          {player?.avatarUrl ? (
            <img
              src={player.avatarUrl}
              alt={displayName}
              className="fut-card-portrait-img"
              style={{
                transform: `translate(${offsetX}%, ${offsetY}%) scale(${zoom})`,
              }}
              draggable={false}
            />
          ) : (
            <PlaceholderPortraitSvg />
          )}
        </div>

        {/* Player Name Above Horizontal Divider */}
        <div className={`fut-card-name ${isLongName ? 'fut-card-name--compact' : ''}`}>
          {displayName}
        </div>

        {/* 6 Metric Values Aligned Beside Printed PAC / SHO / PAS & DRI / DEF / PHY */}
        <div className="fut-stat fut-stat-pac tabular-nums">{pace}</div>
        <div className="fut-stat fut-stat-sho tabular-nums">{shooting}</div>
        <div className="fut-stat fut-stat-pas tabular-nums">{passing}</div>
        <div className="fut-stat fut-stat-dri tabular-nums">{dribbling}</div>
        <div className="fut-stat fut-stat-def tabular-nums">{defending}</div>
        <div className="fut-stat fut-stat-phy tabular-nums">{physical}</div>
      </div>
    </div>
  );
}
