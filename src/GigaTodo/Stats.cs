using Microsoft.EntityFrameworkCore;

namespace GigaTodo;

// Permanent statistics history. Rows are written when a run finishes or a review
// is applied, have no foreign keys and are never deleted, so they outlive tasks.
// No backfill: history starts with the first run after this migration.
public sealed class RunStat
{
    public Guid RunId { get; set; }
    public Guid TaskId { get; set; }
    public string BoardId { get; set; } = "";
    public string? EmployeeId { get; set; }
    public string Role { get; set; } = "";
    public string Model { get; set; } = "";
    public string Runner { get; set; } = "";
    public string State { get; set; } = "";
    public string? Outcome { get; set; }
    public DateTimeOffset StartedAt { get; set; }
    public DateTimeOffset FinishedAt { get; set; }
    public double DurationSeconds { get; set; }
    public long InputTokens { get; set; }
    public long OutputTokens { get; set; }
    public long CachedTokens { get; set; }
    public long TotalTokens { get; set; }
    public string? SessionId { get; set; }
    public int PullRequests { get; set; }
    public int PrComments { get; set; }
    public int PrTasks { get; set; }
    public bool Compare { get; set; }
    public string? FailureKind { get; set; }
}

public sealed class ReviewStat
{
    public long Id { get; set; }
    public DateTimeOffset At { get; set; }
    public Guid TaskId { get; set; }
    public string BoardId { get; set; } = "";
    public bool Accepted { get; set; }
    public string Reviewer { get; set; } = "";
    public string? ExecutorEmployeeId { get; set; }
    public string? CriticEmployeeId { get; set; }
    public int ReworksBefore { get; set; }
    public Guid? RunId { get; set; }
    public string Runner { get; set; } = "";
    public string Model { get; set; } = "";
    public bool Compare { get; set; }
}

public static class StatsRecorder
{
    public static RunStat Run(AgentRun run, WorkItem task, string? outcome, BitbucketActivity? reported, DateTimeOffset now, StatsSources? sources = null)
    {
        sources ??= StatsSources.Mock;
        var tokens = sources.Tokens.For(run, now);
        var bitbucket = sources.PullRequests.For(run, task, reported);
        return Build(run, task, outcome, bitbucket, tokens, now);
    }

    private static RunStat Build(AgentRun run, WorkItem task, string? outcome, BitbucketActivity bitbucket, TokenCounts tokens, DateTimeOffset now) => new()
    {
        RunId = run.Id, TaskId = task.Id, BoardId = task.BoardId, EmployeeId = run.EmployeeId, Role = run.Role.ToString(), Model = run.Model,
        Runner = run.Runner, State = run.State.ToString(), Outcome = outcome, StartedAt = run.StartedAt, FinishedAt = now,
        DurationSeconds = Math.Max(0, (now - run.StartedAt).TotalSeconds), InputTokens = Math.Max(0, tokens.Input), OutputTokens = Math.Max(0, tokens.Output),
        CachedTokens = Math.Max(0, tokens.Cached), TotalTokens = Math.Max(0, tokens.Total), SessionId = run.SessionId,
        PullRequests = Math.Clamp(bitbucket.PullRequests, 0, 1000), PrComments = Math.Clamp(bitbucket.Comments, 0, 10000), PrTasks = Math.Clamp(bitbucket.Tasks, 0, 10000),
        Compare = task.CompareModel != null, FailureKind = FailureKind(run.State, run.Error)
    };

    // "infra": the environment failed (restart, authentication, git/repository, CLI start), not the model.
    private static readonly string[] InfraMarkers = ["авторизац", "не удалось запустить", "git:", "репозиторий недоступен", "рабочая копия", "перезапуском сервиса", "authentication", "unauthorized", "econn", "timeout", "429", "502", "503"];
    public static string? FailureKind(RunState state, string? error) => state switch
    {
        RunState.Interrupted => "infra",
        RunState.Failed => error is not null && InfraMarkers.Any(m => error.Contains(m, StringComparison.OrdinalIgnoreCase)) ? "infra" : "agent",
        _ => null
    };

    public static BitbucketActivity? Pending(AgentRun run)
    {
        if (run.PendingResultJson is null) return null;
        try { return Data.Unpack<TaskResult>(run.PendingResultJson).Bitbucket; } catch { return null; }
    }
}

public sealed class StatsService(Database db, StaffCatalog staff, TimeProvider clock, StatsSources? sources = null)
{
    public static readonly TimeZoneInfo Zone = FindZone();
    private static TimeZoneInfo FindZone()
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById("Europe/Moscow"); } catch { return TimeZoneInfo.Utc; }
    }
    private static readonly string[] FailureStates = [nameof(RunState.Failed), nameof(RunState.Interrupted)];
    private static DateTimeOffset Utc(DateTime local) => new DateTimeOffset(local, Zone.GetUtcOffset(local)).ToUniversalTime();

    public static (DateTimeOffset From, DateTimeOffset To, DateTime LocalFrom, int Days) Range(string period, DateTime localDay, DateTimeOffset? first)
    {
        var day = localDay.Date;
        var from = period switch
        {
            "day" => day,
            "week" => day.AddDays(-(((int)day.DayOfWeek + 6) % 7)),
            "month" => new DateTime(day.Year, day.Month, 1),
            "all" => first is null ? day : TimeZoneInfo.ConvertTime(first.Value, Zone).Date,
            _ => throw new RuleException("Период: day, week, month, all или range")
        };
        var to = period switch { "day" => from.AddDays(1), "week" => from.AddDays(7), "month" => from.AddMonths(1), _ => day.AddDays(1) };
        return (Utc(from), Utc(to), from, (int)(to - from).TotalDays);
    }

    public const int MaxRangeDays = 366;
    public sealed record Window(string Period, DateTime Day, DateTimeOffset From, DateTimeOffset To, DateTime LocalFrom, int Days);

    // period: day|week|month|all around `at`, or range with inclusive local dates from..to.
    public static Window Resolve(string period, string? at, string? fromText, string? toText, DateTimeOffset? first, DateTimeOffset now)
    {
        var today = TimeZoneInfo.ConvertTime(now, Zone).DateTime.Date;
        static DateTime Parse(string? text, string error) => DateTime.TryParseExact(text, "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var d) ? d.Date : throw new RuleException(error);
        if (period == "range")
        {
            var fromDay = Parse(fromText, "Неверная дата начала периода");
            var toDay = Parse(toText, "Неверная дата конца периода");
            if (toDay < fromDay) throw new RuleException("Конец периода раньше начала");
            var days = (int)(toDay - fromDay).TotalDays + 1;
            if (days > MaxRangeDays) throw new RuleException($"Период не длиннее {MaxRangeDays} дней");
            return new(period, toDay, Utc(fromDay), Utc(toDay.AddDays(1)), fromDay, days);
        }
        var day = string.IsNullOrWhiteSpace(at) ? today : Parse(at, "Неверная дата");
        var (from, to, localFrom, length) = Range(period, day, first);
        return new(period, day, from, to, localFrom, length);
    }

    public async Task<object> Read(string period, string? at, string? board, bool withoutPr, CancellationToken ct, string? fromDate = null, string? toDate = null)
    {
        var now = clock.GetUtcNow();
        var boardFilter = string.IsNullOrWhiteSpace(board) || board == "all" ? null : board;
        DateTimeOffset? first = period == "all" ? await db.RunStats.MinAsync(r => (DateTimeOffset?)r.FinishedAt, ct) : null;
        var window = Resolve(period, at, fromDate, toDate, first, now);
        var (day, from, to, localFrom, days) = (window.Day, window.From, window.To, window.LocalFrom, window.Days);
        var (monthFrom, monthTo, _, _) = Range("month", day, null);
        var lo = from < monthFrom ? from : monthFrom; var hi = to > monthTo ? to : monthTo;
        var runsAll = await db.RunStats.AsNoTracking().Where(r => r.FinishedAt >= lo && r.FinishedAt < hi).ToArrayAsync(ct);
        var reviewsAll = await db.ReviewStats.AsNoTracking().Where(r => r.At >= lo && r.At < hi).ToArrayAsync(ct);
        if (!withoutPr)
        {
            var withPr = await TasksWithPullRequests(db, ct);
            runsAll = runsAll.Where(r => withPr.Contains(r.TaskId)).ToArray();
            reviewsAll = reviewsAll.Where(r => withPr.Contains(r.TaskId)).ToArray();
        }
        var boards = await db.Boards.AsNoTracking().Select(b => new { b.Id, b.Name }).ToArrayAsync(ct);
        var runs = runsAll.Where(r => r.FinishedAt >= from && r.FinishedAt < to && (boardFilter is null || r.BoardId == boardFilter)).ToArray();
        var reviews = reviewsAll.Where(r => r.At >= from && r.At < to && (boardFilter is null || r.BoardId == boardFilter)).ToArray();
        // Averages count only days that have passed and that the history covers (no backfill).
        var historyStart = await db.RunStats.MinAsync(r => (DateTimeOffset?)r.FinishedAt, ct);
        var averageFrom = historyStart is { } hs && TimeZoneInfo.ConvertTime(hs, Zone).DateTime.Date > localFrom ? TimeZoneInfo.ConvertTime(hs, Zone).DateTime.Date : localFrom;
        var elapsedDays = Math.Max(1, Math.Min(days, (int)Math.Ceiling((TimeZoneInfo.ConvertTime(now, Zone).DateTime - averageFrom).TotalDays)));
        DateTime Local(DateTimeOffset value) => TimeZoneInfo.ConvertTime(value, Zone).DateTime;

        var daily = Enumerable.Range(0, days).Select(i => localFrom.AddDays(i)).Select(d => new
        {
            date = d.ToString("yyyy-MM-dd"),
            runs = runs.Count(r => Local(r.FinishedAt).Date == d),
            failures = runs.Count(r => Local(r.FinishedAt).Date == d && FailureStates.Contains(r.State)),
            errors = reviews.Count(r => Local(r.At).Date == d && !r.Accepted),
            tokens = runs.Where(r => Local(r.FinishedAt).Date == d).Sum(r => r.TotalTokens),
            pullRequests = runs.Where(r => Local(r.FinishedAt).Date == d).Sum(r => r.PullRequests),
            prComments = runs.Where(r => Local(r.FinishedAt).Date == d).Sum(r => r.PrComments),
            prTasks = runs.Where(r => Local(r.FinishedAt).Date == d).Sum(r => r.PrTasks)
        }).ToArray();

        var accepted = reviews.Where(r => r.Accepted).ToArray();
        var sessions = runs.Where(r => r.SessionId != null).GroupBy(r => r.SessionId!).Select(g => new
        {
            sessionId = g.Key, employee = staff.Find(g.Last().EmployeeId)?.Name, boardId = g.First().BoardId, taskId = g.First().TaskId, role = g.First().Role,
            runs = g.Count(), input = g.Sum(r => r.InputTokens), output = g.Sum(r => r.OutputTokens), cached = g.Sum(r => r.CachedTokens), total = g.Sum(r => r.TotalTokens),
            lastAt = g.Max(r => r.FinishedAt)
        }).OrderByDescending(s => s.total).ThenByDescending(s => s.lastAt).ToArray();
        var hours = runs.GroupBy(r => Local(r.StartedAt).Hour).Select(g => new { hour = g.Key, runs = g.Count() }).OrderBy(h => h.hour).ToArray();
        var longest = runs.Where(r => r.Role == "Executor").OrderByDescending(r => r.DurationSeconds).FirstOrDefault();

        var totals = new
        {
            runs = runs.Length,
            failures = runs.Count(r => FailureStates.Contains(r.State)),
            cancelled = runs.Count(r => r.State == nameof(RunState.Cancelled)),
            errors = reviews.Count(r => !r.Accepted),
            accepted = accepted.Length,
            firstTry = accepted.Count(r => r.ReworksBefore == 0),
            firstTryPercent = accepted.Length == 0 ? (double?)null : Math.Round(100.0 * accepted.Count(r => r.ReworksBefore == 0) / accepted.Length, 1),
            failurePercent = runs.Length == 0 ? (double?)null : Math.Round(100.0 * runs.Count(r => FailureStates.Contains(r.State)) / runs.Length, 1),
            tokens = new { input = runs.Sum(r => r.InputTokens), output = runs.Sum(r => r.OutputTokens), cached = runs.Sum(r => r.CachedTokens), total = runs.Sum(r => r.TotalTokens) },
            sessions = sessions.Length,
            tokensPerSession = sessions.Length == 0 ? 0 : sessions.Sum(s => s.total) / sessions.Length,
            pullRequests = runs.Sum(r => r.PullRequests), prComments = runs.Sum(r => r.PrComments), prTasks = runs.Sum(r => r.PrTasks),
            averageRunSeconds = runs.Length == 0 ? 0 : Math.Round(runs.Average(r => r.DurationSeconds)),
            days, elapsedDays
        };

        var byModel = runs.GroupBy(r => string.IsNullOrWhiteSpace(r.Model) ? "" : r.Model).Select(g => new
        {
            model = g.Key, runs = g.Count(), failures = g.Count(r => FailureStates.Contains(r.State)),
            failurePercent = Math.Round(100.0 * g.Count(r => FailureStates.Contains(r.State)) / g.Count(), 1), tokens = g.Sum(r => r.TotalTokens)
        }).OrderByDescending(m => m.runs).ToArray();
        var byBoard = boards.Select(b => new
        {
            boardId = b.Id, name = b.Name, runs = runs.Count(r => r.BoardId == b.Id), failures = runs.Count(r => r.BoardId == b.Id && FailureStates.Contains(r.State)),
            errors = reviews.Count(r => r.BoardId == b.Id && !r.Accepted), accepted = reviews.Count(r => r.BoardId == b.Id && r.Accepted),
            tokens = runs.Where(r => r.BoardId == b.Id).Sum(r => r.TotalTokens), pullRequests = runs.Where(r => r.BoardId == b.Id).Sum(r => r.PullRequests)
        }).ToArray();

        var employees = staff.Members.Select(m => Score(m, runs, reviews, Local)).Where(e => e.runs > 0 || boardFilter is null || e.homeBoardId == boardFilter)
            .OrderByDescending(e => e.score).ThenBy(e => e.name).ToArray();
        // Employee of the month: per board, by work done on that board's tasks during the calendar month.
        var monthRuns = runsAll.Where(r => r.FinishedAt >= monthFrom && r.FinishedAt < monthTo).ToArray();
        var monthReviews = reviewsAll.Where(r => r.At >= monthFrom && r.At < monthTo).ToArray();
        var ofMonth = boards.Where(b => boardFilter is null || b.Id == boardFilter).Select(b =>
        {
            var ranked = staff.Members.Select(m => Score(m, monthRuns.Where(r => r.BoardId == b.Id).ToArray(), monthReviews.Where(r => r.BoardId == b.Id).ToArray(), Local))
                .Where(e => e.tasks >= 3).OrderByDescending(e => e.score).ThenBy(e => e.averageTaskSeconds).ThenBy(e => e.name).Take(3).ToArray();
            return new { boardId = b.Id, name = b.Name, month = TimeZoneInfo.ConvertTime(monthFrom, Zone).ToString("yyyy-MM"), winner = ranked.FirstOrDefault(), runnersUp = ranked.Skip(1).ToArray() };
        }).ToArray();

        var streak = reviews.Where(r => r.ExecutorEmployeeId != null).GroupBy(r => r.ExecutorEmployeeId!).Select(g =>
        {
            int best = 0, current = 0;
            foreach (var r in g.OrderBy(r => r.At)) { current = r.Accepted && r.ReworksBefore == 0 ? current + 1 : 0; best = Math.Max(best, current); }
            return new { employee = staff.Find(g.Key)?.Name ?? g.Key, best };
        }).OrderByDescending(s => s.best).FirstOrDefault();
        var owl = runs.Where(r => r.EmployeeId != null && Local(r.StartedAt).Hour < 6).GroupBy(r => r.EmployeeId!).OrderByDescending(g => g.Count()).FirstOrDefault();
        var helper = runs.Where(r => staff.Find(r.EmployeeId) is { } m && m.BoardId != r.BoardId).GroupBy(r => r.EmployeeId!).OrderByDescending(g => g.Count()).FirstOrDefault();
        var fun = new
        {
            busiestHour = hours.OrderByDescending(h => h.runs).FirstOrDefault()?.hour,
            longestTask = longest is null ? null : new { longest.TaskId, longest.BoardId, seconds = Math.Round(longest.DurationSeconds), employee = staff.Find(longest.EmployeeId)?.Name },
            bestStreak = streak is { best: > 0 } ? streak : null,
            nightOwl = owl is null ? null : new { employee = staff.Find(owl.Key)?.Name ?? owl.Key, runs = owl.Count() },
            helper = helper is null ? null : new { employee = staff.Find(helper.Key)?.Name ?? helper.Key, runs = helper.Count() },
            unnamedRuns = runs.Count(r => r.EmployeeId == null)
        };

        return new
        {
            period, board = boardFilter ?? "all", withoutPr, sources = new { pullRequests = (sources ?? StatsSources.Mock).PullRequests.Name, tokens = (sources ?? StatsSources.Mock).Tokens.Name }, timeZone = Zone.Id, from, to, date = day.ToString("yyyy-MM-dd"),
            fromDate = localFrom.ToString("yyyy-MM-dd"), toDate = localFrom.AddDays(days - 1).ToString("yyyy-MM-dd"),
            historyStartsAt = historyStart,
            totals, daily, hours, byModel, byBoard, sessions = sessions.Take(30), employees, employeeOfMonth = ofMonth, fun
        };
    }

    // A task "has a PR" when any of its runs (whole history) reported at least one pull request.
    public static async Task<HashSet<Guid>> TasksWithPullRequests(Database db, CancellationToken ct, string? board = null) =>
        (await db.RunStats.AsNoTracking().Where(r => r.PullRequests > 0 && (board == null || r.BoardId == board)).Select(r => r.TaskId).Distinct().ToArrayAsync(ct)).ToHashSet();

    // Scoring (tokens are free and never count): +10 accepted first try, +6 accepted after rework,
    // −3 per rework, −5 per failure (Failed/Interrupted), +1 per reported PR, +2 per completed review as critic.
    public sealed record EmployeeScore(string id, string name, string gender, int look, string homeBoardId, int runs, int executorRuns, int criticRuns, int tasks,
        int acceptedFirstTry, int acceptedAfterRework, int reworks, int failures, int reviewsDone, int pullRequests, int prComments, int prTasks,
        long tokens, double averageTaskSeconds, int nightRuns, int otherBoardRuns, int score);

    private static EmployeeScore Score(StaffMember m, RunStat[] runs, ReviewStat[] reviews, Func<DateTimeOffset, DateTime> local)
    {
        var mine = runs.Where(r => r.EmployeeId == m.Id).ToArray();
        var executed = mine.Where(r => r.Role != nameof(AgentRole.Critic)).ToArray();
        var asExecutor = reviews.Where(r => r.ExecutorEmployeeId == m.Id).ToArray();
        int first = asExecutor.Count(r => r.Accepted && r.ReworksBefore == 0), later = asExecutor.Count(r => r.Accepted && r.ReworksBefore > 0), reworks = asExecutor.Count(r => !r.Accepted);
        var failures = mine.Count(r => FailureStates.Contains(r.State));
        var reviewsDone = reviews.Count(r => r.CriticEmployeeId == m.Id);
        var prs = mine.Sum(r => r.PullRequests);
        var taskTimes = executed.GroupBy(r => r.TaskId).Select(g => g.Sum(r => r.DurationSeconds)).ToArray();
        return new(m.Id, m.Name, m.Gender, m.Look, m.BoardId, mine.Length, executed.Length, mine.Length - executed.Length, taskTimes.Length,
            first, later, reworks, failures, reviewsDone, prs, mine.Sum(r => r.PrComments), mine.Sum(r => r.PrTasks), mine.Sum(r => r.TotalTokens),
            taskTimes.Length == 0 ? 0 : Math.Round(taskTimes.Average()), mine.Count(r => local(r.StartedAt).Hour < 6), mine.Count(r => r.BoardId != m.BoardId),
            first * 10 + later * 6 - reworks * 3 - failures * 5 + prs + reviewsDone * 2);
    }
}
