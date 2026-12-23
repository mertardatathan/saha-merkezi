import React from 'react';
import { useI18n } from '../../i18n/I18nContext';

/**
 * Semantic non-wrapping pill badge.
 * variants: 'brand' | 'info' | 'warning' | 'danger' | 'purple' | 'neutral'
 */
export function Badge({
  variant = 'neutral',
  dot = false,
  icon = null,
  className = '',
  children,
}) {
  return (
    <span className={`badge badge-${variant} ${className}`.trim()}>
      {dot && <span className="badge-dot" aria-hidden="true" />}
      {icon}
      <span>{children}</span>
    </span>
  );
}

/**
 * Computes calibrated OVR form delta bounded to [-2, +2].
 */
export function getOvrFormDelta(player) {
  if (!player) return 0;
  if (typeof player.ovrDelta === 'number' && Number.isFinite(player.ovrDelta)) {
    return Math.max(-2, Math.min(2, Math.trunc(player.ovrDelta)));
  }
  const overall = Number(player.overallRating);
  if (!Number.isFinite(overall)) return 0;

  let base = Number(player.selfBaseOvr);
  if (!Number.isFinite(base)) {
    if (player.paceRating == null) return 0;
    base = Math.round(
      (Number(player.paceRating ?? 70) +
        Number(player.shootingRating ?? 70) +
        Number(player.passingRating ?? 70) +
        Number(player.dribblingRating ?? 70) +
        Number(player.defendingRating ?? 70) +
        Number(player.physicalRating ?? 70)) /
        6
    );
  }
  return Math.max(-2, Math.min(2, Math.round(overall - base)));
}

/**
 * Compact red/green OVR form delta indicator (+1/+2 or -1/-2).
 */
export function OvrFormDelta({ player, className = '' }) {
  const { t } = useI18n();
  const delta = getOvrFormDelta(player);
  if (!delta) return null;
  const isUp = delta > 0;
  return (
    <span
      className={`ovr-form-delta ${isUp ? 'ovr-form-delta--up' : 'ovr-form-delta--down'} tabular-nums ${className}`.trim()}
      title={
        isUp
          ? t(`Formda (+${delta} OVR)`, `In form (+${delta} OVR)`)
          : t(`Form düşüşü (${delta} OVR)`, `Form dip (${delta} OVR)`)
      }
    >
      {isUp ? `+${delta}` : delta}
    </span>
  );
}

/**
 * Bento KPI metric tile with tabular display numerals.
 */
export function KpiCard({ label, value, meta, icon, tone = 'brand' }) {
  return (
    <div className="kpi-card">
      <div>
        <div className="kpi-label">{label}</div>
        <div className="kpi-value tabular-nums">{value}</div>
        {meta && <div className="kpi-meta">{meta}</div>}
      </div>
      {icon && (
        <div className={`kpi-icon kpi-icon--${tone}`} aria-hidden="true">
          {icon}
        </div>
      )}
    </div>
  );
}

/**
 * Standardized Bento section container with optional icon, subtitle, and right-aligned actions.
 */
export function SectionCard({ title, subtitle, icon, actions, children }) {
  return (
    <section className="section-card">
      <div className="section-header">
        <div className="section-title-wrap">
          {icon && (
            <div className="section-icon" aria-hidden="true">
              {icon}
            </div>
          )}
          <div>
            <h2 className="section-title">{title}</h2>
            {subtitle && <span className="section-subtitle">{subtitle}</span>}
          </div>
        </div>
        {actions && <div className="section-actions">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/**
 * Clean centered empty state with optional recovery CTA.
 */
export function EmptyState({ icon, title, description, actionLabel, onAction }) {
  return (
    <div className="empty-state">
      {icon && (
        <div className="empty-state-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <h3 className="empty-state-title">{title}</h3>
      {description && <p className="empty-state-desc">{description}</p>}
      {actionLabel && onAction && (
        <button type="button" className="btn btn-outline btn-sm" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/**
 * Responsive skeleton placeholder grid during async fetches.
 */
export function SkeletonGrid({ count = 6 }) {
  return (
    <div className="bento-cards-grid" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="skeleton-card" />
      ))}
    </div>
  );
}
