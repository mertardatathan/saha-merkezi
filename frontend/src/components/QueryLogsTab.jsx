import React, { useEffect, useState } from 'react';
import { api } from '../api';
import {
  CheckCircleIcon,
  ClockIcon,
  CopyIcon,
  DatabaseIcon,
  RefreshIcon,
  TerminalIcon,
  ZapIcon,
} from './Icons';
import { Badge, KpiCard, SectionCard } from './ui/Primitives';
import { useI18n } from '../i18n/I18nContext';

export default function QueryLogsTab({ notify }) {
  const { isEn, t } = useI18n();
  const [logData, setLogData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const data = await api.getQueryLogs(50);
      setLogData(data);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const handleCopySql = async (logId, sqlText) => {
    try {
      await navigator.clipboard.writeText(sqlText);
      setCopiedId(logId);
      setTimeout(() => setCopiedId((curr) => (curr === logId ? null : curr)), 1600);
    } catch {
      notify('error', t('Panoya kopyalama bu tarayıcıda engellendi.', 'Clipboard copy is blocked in this browser.'));
    }
  };

  const allLogs = logData?.databaseLogs || [];
  const q = filterText.trim().toLowerCase();
  const visibleLogs = allLogs.filter(
    (l) =>
      !q ||
      String(l.operationCode || '').toLowerCase().includes(q) ||
      String(l.executedBy || '').toLowerCase().includes(q) ||
      String(l.sqlQueryText || '').toLowerCase().includes(q)
  );

  const avgDuration =
    allLogs.length > 0
      ? (
          allLogs.reduce((acc, row) => acc + (Number(row.executionDurationMs) || 0), 0) /
          allLogs.length
        ).toFixed(1)
      : '0.0';
  const maxDuration =
    allLogs.length > 0
      ? Math.max(...allLogs.map((row) => Number(row.executionDurationMs) || 0))
      : 0;
  const errorCount = allLogs.filter((l) => String(l.operationCode).includes('ERR')).length;

  return (
    <div>
      <div className="kpi-grid">
        <KpiCard
          label={t('Kaydedilen Sorgu', 'Logged Queries')}
          value={allLogs.length}
          meta={t('Son işlem kayıtları', 'Recent execution logs')}
          icon={<DatabaseIcon size={20} />}
          tone="brand"
        />
        <KpiCard
          label={t('Ortalama Süre', 'Average Latency')}
          value={`${avgDuration} ms`}
          meta={t('Son 50 sorgu ortalaması', 'Last 50 queries average')}
          icon={<ZapIcon size={20} />}
          tone="info"
        />
        <KpiCard
          label={t('En Yavaş Sorgu', 'Slowest Query')}
          value={`${maxDuration} ms`}
          meta={t('Maksimum yürütme süresi', 'Max execution duration')}
          icon={<ClockIcon size={20} />}
          tone="warning"
        />
        <KpiCard
          label={t('Hata / Kısıt Sayısı', 'Errors / Constraints')}
          value={errorCount}
          meta={t('Engellenen veya hatalı işlemler', 'Blocked or failed operations')}
          icon={<TerminalIcon size={20} />}
          tone="purple"
        />
      </div>

      <SectionCard
        title={t('Admin Sistem & SQL Denetim Kayıtları', 'Admin System & SQL Audit Logs')}
        subtitle={t(
          'Yalnızca Admin rolüne açık sistem işlem günlüğü.',
          'Live SQL execution audit trail accessible only to Admin accounts.'
        )}
        icon={<DatabaseIcon size={18} />}
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={loadLogs} disabled={loading}>
            <RefreshIcon size={15} />
            <span>{loading ? t('Yenileniyor...', 'Refreshing...') : t('Yenile', 'Refresh')}</span>
          </button>
        }
      >
        <div className="form-grid">
          <div className="field-group col-6">
            <label htmlFor="sql-log-filter" className="field-label">
              {t('İşlem Kodu, Kullanıcı veya SQL Ara', 'Search Operation Code, User, or SQL')}
            </label>
            <input
              id="sql-log-filter"
              type="search"
              className="input"
              placeholder={t('Ör: AUTH, OP-06, SELECT...', 'e.g. AUTH, OP-06, SELECT...')}
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
          </div>
          <div className="field-group col-6" style={{ minWidth: 0 }}>
            <span className="field-label">{t('Log Dosya Yolu', 'Log File Path')}</span>
            <div
              className="input font-mono path-display-box"
              title={logData?.logFilePath || 'Logs/sql_query_log.txt'}
            >
              {logData?.logFilePath || 'Logs/sql_query_log.txt'}
            </div>
          </div>
        </div>

        <div className="data-table-wrap">
          <table className="data-table sql-logs-table">
            <thead>
              <tr>
                <th className="sql-col-compact">#</th>
                <th className="sql-col-compact">{t('Tarih', 'Timestamp')}</th>
                <th className="sql-col-compact">{t('İşlem', 'Operation')}</th>
                <th className="sql-col-compact">{t('Kullanıcı', 'User')}</th>
                <th className="text-right sql-col-compact">{t('Süre', 'Duration')}</th>
                <th className="sql-col-query">{t('Çalıştırılan SQL', 'Executed SQL')}</th>
                <th className="sql-col-params">{t('Parametreler', 'Parameters')}</th>
              </tr>
            </thead>
            <tbody>
              {visibleLogs.map((l) => {
                const isErr = String(l.operationCode || '').includes('ERR');
                const dur = Number(l.executionDurationMs) || 0;
                return (
                  <tr key={l.logId}>
                    <td className="font-mono tabular-nums sql-col-compact">#{l.logId}</td>
                    <td className="tabular-nums sql-col-compact" style={{ fontSize: '0.8rem' }}>
                      {new Date(l.executedAt).toLocaleString(isEn ? 'en-US' : 'tr-TR')}
                    </td>
                    <td className="sql-col-compact">
                      <Badge variant={isErr ? 'danger' : 'info'} className="font-mono">
                        {l.operationCode || 'SQL'}
                      </Badge>
                    </td>
                    <td className="sql-col-compact">{l.executedBy}</td>
                    <td className="text-right tabular-nums sql-col-compact">
                      <Badge variant={dur > 25 ? 'warning' : 'brand'}>{dur} ms</Badge>
                    </td>
                    <td className="sql-col-query">
                      <div className="sql-cell-wrap">
                        <code className="sql-code-box">{l.sqlQueryText}</code>
                        <button
                          type="button"
                          className="copy-btn"
                          onClick={() => handleCopySql(l.logId, l.sqlQueryText)}
                          aria-label={t(`Sorgu #${l.logId} kopyala`, `Copy query #${l.logId}`)}
                          title={t('SQL Kopyala', 'Copy SQL')}
                        >
                          {copiedId === l.logId ? (
                            <CheckCircleIcon size={14} />
                          ) : (
                            <CopyIcon size={14} />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="sql-col-params">
                      <div
                        className="sql-params-box font-mono"
                        title={l.parametersSummary || t('yok', 'none')}
                      >
                        {l.parametersSummary || t('yok', 'none')}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="terminal-panel">
          <div className="terminal-header">
            <span>{t('Dosya Günlüğü (sql_query_log.txt)', 'File Log (sql_query_log.txt)')}</span>
            <span className="font-mono tabular-nums">
              {(logData?.recentFileLogLines || []).length} {t('satır', 'lines')}
            </span>
          </div>
          <div className="sql-console">
            {(logData?.recentFileLogLines || []).map((line, i) => (
              <div key={i} className="sql-console-line">
                {line}
              </div>
            ))}
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
