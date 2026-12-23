using System.Data;
using System.Diagnostics;
using System.Text;
using Microsoft.Data.SqlClient;

namespace TurfManagement.Api.Data;

/// <summary>
/// Handwritten ADO.NET database helper that executes parameterized T-SQL commands
/// and records every executed query + execution timestamp to both file and dbo.Sql_Query_Logs.
/// </summary>
public sealed class SqlDbExecutor
{
    private const long MaxLogFileBytes = 5 * 1024 * 1024; // 5 MB rotation cap
    private const int TailReadMaxBytes = 64 * 1024;       // 64 KB O(1) tail read
    private const int RetainedDbLogRows = 5000;

    private readonly string _connectionString;
    private readonly string _logFilePath;
    private static readonly SemaphoreSlim FileLock = new(1, 1);
    private static int _dbLogWriteCount;

    public SqlDbExecutor(IConfiguration configuration, IWebHostEnvironment env)
    {
        _connectionString = configuration.GetConnectionString("TurfManagementDB")
            ?? throw new InvalidOperationException("Connection string 'TurfManagementDB' is missing.");

        var relPath = configuration["QueryLog:LogFilePath"] ?? "Logs/sql_query_log.txt";
        _logFilePath = Path.IsPathRooted(relPath)
            ? relPath
            : Path.Combine(env.ContentRootPath, relPath);

        var logDir = Path.GetDirectoryName(_logFilePath);
        if (!string.IsNullOrWhiteSpace(logDir))
        {
            Directory.CreateDirectory(logDir);
        }
    }

    public string LogFilePath => _logFilePath;

    public async Task<SqlConnection> OpenConnectionAsync()
    {
        var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        return conn;
    }

    public async Task<List<T>> QueryAsync<T>(
        string operationCode,
        string sql,
        Func<SqlDataReader, T> map,
        SqlParameter[]? parameters = null,
        int? userId = null,
        bool logToDb = true,
        CommandType commandType = CommandType.Text)
    {
        var executedAt = DateTime.Now;
        var sw = Stopwatch.StartNew();
        var results = new List<T>();

        try
        {
            await using var conn = await OpenConnectionAsync();
            await using var cmd = new SqlCommand(sql, conn) { CommandType = commandType };
            if (parameters is { Length: > 0 })
            {
                cmd.Parameters.AddRange(parameters);
            }

            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                results.Add(map(reader));
            }

            sw.Stop();
            await WriteQueryLogAsync(operationCode, sql, parameters, sw.ElapsedMilliseconds, executedAt, userId, logToDb);
            return results;
        }
        catch
        {
            sw.Stop();
            await WriteQueryLogAsync($"{operationCode}:ERR", sql, parameters, sw.ElapsedMilliseconds, executedAt, userId, logToDb);
            throw;
        }
    }

    public async Task<int> ExecuteNonQueryAsync(
        string operationCode,
        string sql,
        SqlParameter[]? parameters = null,
        int? userId = null,
        CommandType commandType = CommandType.Text)
    {
        var executedAt = DateTime.Now;
        var sw = Stopwatch.StartNew();

        try
        {
            await using var conn = await OpenConnectionAsync();
            await using var cmd = new SqlCommand(sql, conn) { CommandType = commandType };
            if (parameters is { Length: > 0 })
            {
                cmd.Parameters.AddRange(parameters);
            }

            int affected = await cmd.ExecuteNonQueryAsync();
            sw.Stop();
            await WriteQueryLogAsync(operationCode, sql, parameters, sw.ElapsedMilliseconds, executedAt, userId, logToDb: true);
            return affected;
        }
        catch
        {
            sw.Stop();
            await WriteQueryLogAsync($"{operationCode}:ERR", sql, parameters, sw.ElapsedMilliseconds, executedAt, userId, logToDb: true);
            throw;
        }
    }

    public async Task<T?> ExecuteScalarAsync<T>(
        string operationCode,
        string sql,
        SqlParameter[]? parameters = null,
        int? userId = null,
        bool logToDb = true)
    {
        var executedAt = DateTime.Now;
        var sw = Stopwatch.StartNew();

        try
        {
            await using var conn = await OpenConnectionAsync();
            await using var cmd = new SqlCommand(sql, conn);
            if (parameters is { Length: > 0 })
            {
                cmd.Parameters.AddRange(parameters);
            }

            object? raw = await cmd.ExecuteScalarAsync();
            sw.Stop();
            await WriteQueryLogAsync(operationCode, sql, parameters, sw.ElapsedMilliseconds, executedAt, userId, logToDb);

            if (raw is null || raw == DBNull.Value) return default;
            return (T)Convert.ChangeType(raw, typeof(T));
        }
        catch
        {
            sw.Stop();
            await WriteQueryLogAsync($"{operationCode}:ERR", sql, parameters, sw.ElapsedMilliseconds, executedAt, userId, logToDb);
            throw;
        }
    }

    public Task RecordExternalExecutionAsync(
        string operationCode,
        string sqlText,
        IEnumerable<SqlParameter>? parameters,
        long elapsedMs,
        int? userId = null,
        bool logToDb = true)
    {
        return WriteQueryLogAsync(operationCode, sqlText, parameters, elapsedMs, DateTime.Now, userId, logToDb);
    }

    public async Task<List<string>> ReadRecentFileLogLinesAsync(int count = 20)
    {
        if (!File.Exists(_logFilePath)) return [];

        await FileLock.WaitAsync();
        try
        {
            await using var fs = new FileStream(_logFilePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            long len = fs.Length;
            if (len == 0) return [];

            long startPos = Math.Max(0, len - TailReadMaxBytes);
            fs.Seek(startPos, SeekOrigin.Begin);
            int toRead = (int)(len - startPos);
            byte[] buffer = new byte[toRead];
            int totalRead = 0;
            while (totalRead < toRead)
            {
                int n = await fs.ReadAsync(buffer.AsMemory(totalRead, toRead - totalRead));
                if (n == 0) break;
                totalRead += n;
            }

            string chunk = Encoding.UTF8.GetString(buffer, 0, totalRead);
            var lines = chunk.Split(["\r\n", "\n"], StringSplitOptions.RemoveEmptyEntries);
            IEnumerable<string> cleanLines = startPos > 0 && lines.Length > 1 ? lines.Skip(1) : lines;
            return cleanLines.TakeLast(count).Reverse().ToList();
        }
        finally
        {
            FileLock.Release();
        }
    }

    private async Task WriteQueryLogAsync(
        string operationCode,
        string sqlText,
        IEnumerable<SqlParameter>? parameters,
        long elapsedMs,
        DateTime executedAt,
        int? userId,
        bool logToDb)
    {
        string normalizedSql = string.Join(" ", sqlText
            .Split(['\r', '\n', '\t'], StringSplitOptions.RemoveEmptyEntries)
            .Select(s => s.Trim()));

        string paramSummary = FormatParameters(parameters);
        string logLine = $"[{executedAt:yyyy-MM-dd HH:mm:ss.fff}] [{operationCode}] [{elapsedMs} ms] SQL: {normalizedSql} | PARAMS: {paramSummary}{Environment.NewLine}";

        // Sink 1: Bounded File Log (5 MB cap + 1 backup rotation)
        await FileLock.WaitAsync();
        try
        {
            if (File.Exists(_logFilePath) && new FileInfo(_logFilePath).Length >= MaxLogFileBytes)
            {
                string prevPath = Path.ChangeExtension(_logFilePath, ".prev.txt");
                File.Move(_logFilePath, prevPath, overwrite: true);
            }
            await File.AppendAllTextAsync(_logFilePath, logLine, Encoding.UTF8);
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"[SqlDbExecutor FileLog Warning] {ex.Message}");
        }
        finally
        {
            FileLock.Release();
        }

        // Sink 2: Independent DB Audit Table (dbo.Sql_Query_Logs) with periodic retention trim
        if (!logToDb) return;

        const string insertLogSql = @"
INSERT INTO dbo.Sql_Query_Logs
    (executed_by_user_id, operation_code, sql_query_text, parameters_summary, execution_duration_ms, executed_at)
VALUES
    (@userId, @opCode, @sqlText, @params, @durationMs, @executedAt);";

        try
        {
            await using var logConn = new SqlConnection(_connectionString);
            await logConn.OpenAsync();
            await using var logCmd = new SqlCommand(insertLogSql, logConn);
            logCmd.Parameters.AddWithValue("@userId", userId.HasValue ? userId.Value : DBNull.Value);
            logCmd.Parameters.AddWithValue("@opCode", operationCode.Length > 30 ? operationCode[..30] : operationCode);
            logCmd.Parameters.AddWithValue("@sqlText", normalizedSql);
            logCmd.Parameters.AddWithValue("@params", string.IsNullOrEmpty(paramSummary) ? DBNull.Value : (paramSummary.Length > 1000 ? paramSummary[..1000] : paramSummary));
            logCmd.Parameters.AddWithValue("@durationMs", (int)Math.Clamp(elapsedMs, 0, int.MaxValue));
            logCmd.Parameters.Add("@executedAt", SqlDbType.DateTime2, 3).Value = executedAt;
            await logCmd.ExecuteNonQueryAsync();

            if (Interlocked.Increment(ref _dbLogWriteCount) % 250 == 0)
            {
                string trimSql = $@"
DELETE FROM dbo.Sql_Query_Logs
WHERE log_id NOT IN (
    SELECT TOP ({RetainedDbLogRows}) log_id
    FROM dbo.Sql_Query_Logs
    ORDER BY log_id DESC
);";
                await using var trimCmd = new SqlCommand(trimSql, logConn);
                await trimCmd.ExecuteNonQueryAsync();
            }
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"[SqlDbExecutor DbLog Warning] {ex.Message}");
        }
    }

    private static string FormatParameters(IEnumerable<SqlParameter>? parameters)
    {
        if (parameters is null) return "none";

        var parts = new List<string>();
        foreach (var p in parameters)
        {
            if (p.Direction == ParameterDirection.Output)
            {
                parts.Add($"{p.ParameterName}=OUT({p.Value})");
                continue;
            }
            if (p.ParameterName.Contains("password", StringComparison.OrdinalIgnoreCase) ||
                p.ParameterName.Contains("token", StringComparison.OrdinalIgnoreCase) ||
                p.ParameterName.Contains("secret", StringComparison.OrdinalIgnoreCase))
            {
                parts.Add($"{p.ParameterName}=***");
                continue;
            }

            var val = p.Value is null || p.Value == DBNull.Value ? "NULL" : p.Value.ToString();
            if (val is not null && (p.ParameterName.Contains("avatar", StringComparison.OrdinalIgnoreCase) || val.Length > 120))
            {
                val = $"[len:{val.Length}]";
            }
            parts.Add($"{p.ParameterName}={val}");
        }

        return parts.Count == 0 ? "none" : string.Join(", ", parts);
    }
}
