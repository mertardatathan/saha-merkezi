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

export default function QueryLogsTab({ notify }) {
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
      notify('error', 'Panoya kopyalama bu tarayıcıda engellendi.');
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
          label="Kaydedilen Sorgu"
          value={allLogs.length}
          meta="Son işlem kayıtları"
          icon={<DatabaseIcon size={20} />}
          tone="brand"
        />
        <KpiCard
          label="Ortalama Süre"
          value={`${avgDuration} ms`}
          meta="Son 50 sorgu ortalaması"
          icon={<ZapIcon size={20} />}
          tone="info"
        />
        <KpiCard
          label="En Yavaş Sorgu"
          value={`${maxDuration} ms`}
          meta="Maksimum yürütme süresi"
          icon={<ClockIcon size={20} />}
          tone="warning"
        />
        <KpiCard
          label="Hata / Kısıt Sayısı"
          value={errorCount}
          meta="Engellenen veya hatalı işlemler"
          icon={<TerminalIcon size={20} />}
          tone="purple"
        />
      </div>

      <SectionCard
        title="Admin Sistem & SQL Denetim Kayıtları"
        subtitle="Yalnızca Admin rolüne açık sistem işlem günlüğü."
        icon={<DatabaseIcon size={18} />}
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={loadLogs} disabled={loading}>
            <RefreshIcon size={15} />
            <span>{loading ? 'Yenileniyor...' : 'Yenile'}</span>
          </button>
        }
      >
        <div className="form-grid">
          <div className="field-group col-6">
            <label htmlFor="sql-log-filter" className="field-label">
              İşlem Kodu, Kullanıcı veya SQL Ara
            </label>
            <input
              id="sql-log-filter"
              type="search"
              className="input"
              placeholder="Ör: AUTH, OP-06, SELECT..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
          </div>
          <div className="field-group col-6" style={{ minWidth: 0 }}>
            <span className="field-label">Log Dosya Yolu</span>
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
                <th className="sql-col-compact">No</th>
                <th className="sql-col-compact">Tarih</th>
                <th className="sql-col-compact">İşlem</th>
                <th className="sql-col-compact">Kullanıcı</th>
                <th className="text-right sql-col-compact">Süre</th>
                <th className="sql-col-query">Çalıştırılan SQL</th>
                <th className="sql-col-params">Parametreler</th>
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
                      {new Date(l.executedAt).toLocaleString('tr-TR')}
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
                          aria-label={`Sorgu #${l.logId} kopyala`}
                          title="SQL Kopyala"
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
                        title={l.parametersSummary || 'yok'}
                      >
                        {l.parametersSummary || 'yok'}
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
            <span>Dosya Günlüğü (sql_query_log.txt)</span>
            <span className="font-mono tabular-nums">
              {(logData?.recentFileLogLines || []).length} satır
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
