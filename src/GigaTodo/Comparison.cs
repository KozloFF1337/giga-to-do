using Microsoft.EntityFrameworkCore;

namespace GigaTodo;

// Source of model names offered in board settings. This copy uses a fixed list;
// the full version replaces this class with its own model-list function.
public interface IModelCatalog
{
    Task<string[]> List(CancellationToken ct);
}

public sealed class FixedModelCatalog : IModelCatalog
{
    public static readonly string[] Models = ["GigaChat-2-Max", "GigaChat-2-Pro", "GigaChat-2", "Qwen3-Coder-480B", "DeepSeek-V3.1", "GLM-4.6"];
    public Task<string[]> List(CancellationToken ct) => Task.FromResult(Models);
}

public static class ModelComparison
{
    public const int MaxModels = 6, MaxWeight = 10;

    public static ModelShare[] Read(Board board)
    {
        try { return Data.Unpack<ModelShare[]>(board.CompareModelsJson) ?? []; } catch { return []; }
    }

    public static ModelShare[] Validate(bool enabled, ModelShare[]? models)
    {
        var list = (models ?? []).Select(m => new ModelShare((m.Model ?? "").Trim(), m.Weight)).ToArray();
        if (list.Any(m => m.Model.Length is 0 or > 200)) throw new RuleException("Сравнение моделей: укажите название каждой модели (до 200 символов)");
        if (list.Any(m => m.Weight is < 1 or > MaxWeight)) throw new RuleException($"Сравнение моделей: доля модели от 1 до {MaxWeight}");
        if (list.Select(m => m.Model).Distinct(StringComparer.OrdinalIgnoreCase).Count() != list.Length) throw new RuleException("Сравнение моделей: модели не должны повторяться");
        if (list.Length > MaxModels) throw new RuleException($"Сравнение моделей: не больше {MaxModels} моделей");
        if (enabled && list.Length < 2) throw new RuleException("Сравнение моделей: нужно минимум две модели");
        return list;
    }

    // Deterministic smooth weighted round-robin: 1:1 alternates, 2:1 gives A,B,A, and every
    // prefix of the cycle stays as close as possible to the configured shares.
    public static string[] Cycle(ModelShare[] models)
    {
        var total = models.Sum(m => m.Weight);
        var current = new int[models.Length];
        var cycle = new string[total];
        for (var step = 0; step < total; step++)
        {
            var best = 0;
            for (var i = 0; i < models.Length; i++)
            {
                current[i] += models[i].Weight;
                if (current[i] > current[best]) best = i;
            }
            current[best] -= total;
            cycle[step] = models[best].Model;
        }
        return cycle;
    }

    // Called inside the dispatcher transaction with the board row locked.
    public static string? Next(Board board)
    {
        if (!board.CompareEnabled) return null;
        var models = Read(board);
        if (models.Length < 2) return null;
        var cycle = Cycle(models);
        var model = cycle[(int)(board.CompareCursor % cycle.Length)];
        board.CompareCursor++;
        return model;
    }
}

public sealed class ComparisonService(Database db, TimeProvider clock, StatsSources? sources = null)
{
    private static readonly string[] FailureStates = [nameof(RunState.Failed), nameof(RunState.Interrupted)];

    // Two-proportion z-test on "accepted on first try"; needs enough tasks on both sides.
    public const int MinSample = 30;
    public static (string Kind, double Z) Verdict(int aOk, int aN, int bOk, int bN)
    {
        if (aN < MinSample || bN < MinSample) return ("few", 0);
        var p = (double)(aOk + bOk) / (aN + bN);
        var se = Math.Sqrt(p * (1 - p) * (1.0 / aN + 1.0 / bN));
        if (se == 0) return ("same", 0);
        var z = ((double)aOk / aN - (double)bOk / bN) / se;
        return (Math.Abs(z) >= 1.96 ? "significant" : "same", Math.Round(z, 2));
    }

    public async Task<object> Read(string? boardId, string period, string? at, string? fromText, string? toText, bool withoutPr, CancellationToken ct)
    {
        var boards = await db.Boards.AsNoTracking().OrderBy(b => b.Id == "analytics" ? 0 : b.Id == "frontend" ? 1 : b.Id == "backend" ? 2 : 3)
            .Select(b => new { b.Id, b.Name, b.CompareEnabled, b.CompareModelsJson, b.CompareSince, b.Model }).ToArrayAsync(ct);
        var available = boards.Where(b => b.CompareSince != null).ToArray();
        var board = available.FirstOrDefault(b => b.Id == boardId) ?? available.FirstOrDefault();
        var list = available.Select(b => new { id = b.Id, name = b.Name, enabled = b.CompareEnabled, since = b.CompareSince }).ToArray();
        if (board is null) return new { boards = list, board = (string?)null };

        var all = await db.RunStats.AsNoTracking().Where(r => r.BoardId == board.Id && r.Compare).ToArrayAsync(ct);
        var allReviews = await db.ReviewStats.AsNoTracking().Where(r => r.BoardId == board.Id && r.Compare).ToArrayAsync(ct);
        if (!withoutPr)
        {
            var withPr = await StatsService.TasksWithPullRequests(db, ct, board.Id);
            all = all.Where(r => withPr.Contains(r.TaskId)).ToArray();
            allReviews = allReviews.Where(r => withPr.Contains(r.TaskId)).ToArray();
        }
        var first = all.Length == 0 ? (DateTimeOffset?)null : all.Min(r => r.FinishedAt);
        var range = StatsService.Resolve(period, at, fromText, toText, first, clock.GetUtcNow());
        var runs = all.Where(r => r.FinishedAt >= range.From && r.FinishedAt < range.To).ToArray();
        var reviews = allReviews.Where(r => r.At >= range.From && r.At < range.To).ToArray();
        var taskStart = all.GroupBy(r => r.TaskId).ToDictionary(g => g.Key, g => g.Min(r => r.StartedAt));
        DateTime Local(DateTimeOffset value) => TimeZoneInfo.ConvertTime(value, StatsService.Zone).DateTime;

        var config = ModelComparison.Read(new Board { CompareModelsJson = board.CompareModelsJson });
        var names = config.Select(m => m.Model).Concat(runs.Select(r => r.Model)).Concat(reviews.Select(r => r.Model)).Where(m => m != null).Distinct().ToArray();
        var totalTasks = runs.Where(r => r.Role == nameof(AgentRole.Executor)).Select(r => r.TaskId).Distinct().Count();
        var models = names.Select(name =>
        {
            var mine = runs.Where(r => r.Model == name).ToArray();
            var rev = reviews.Where(r => r.Model == name).ToArray();
            var accepted = rev.Where(r => r.Accepted).ToArray();
            var tasks = mine.Where(r => r.Role == nameof(AgentRole.Executor)).Select(r => r.TaskId).Distinct().Count();
            var failures = mine.Where(r => FailureStates.Contains(r.State)).ToArray();
            var done = accepted.Where(r => taskStart.ContainsKey(r.TaskId)).Select(r => (r.At - taskStart[r.TaskId]).TotalSeconds).ToArray();
            var executorTime = mine.Where(r => r.Role != nameof(AgentRole.Critic)).GroupBy(r => r.TaskId).Select(g => g.Sum(r => r.DurationSeconds)).ToArray();
            var share = config.FirstOrDefault(m => m.Model == name);
            // Denominator: every task that got a verdict, so tasks still in rework count as "not first try".
            var reviewed = rev.Select(r => r.TaskId).Distinct().Count();
            var firstTry = rev.Where(r => r.Accepted && r.ReworksBefore == 0).Select(r => r.TaskId).Distinct().Count();
            return new
            {
                model = name, configured = share is not null, weight = share?.Weight ?? 0,
                tasks, taskShare = totalTasks == 0 ? (double?)null : Math.Round(100.0 * tasks / totalTasks, 1),
                runs = mine.Length, executorRuns = mine.Count(r => r.Role != nameof(AgentRole.Critic)), criticRuns = mine.Count(r => r.Role == nameof(AgentRole.Critic)),
                accepted = accepted.Length, reviewed, firstTry,
                firstTryPercent = reviewed == 0 ? (double?)null : Math.Round(100.0 * firstTry / reviewed, 1),
                errors = rev.Count(r => !r.Accepted),
                errorsPerTask = reviewed == 0 ? (double?)null : Math.Round((double)rev.Count(r => !r.Accepted) / reviewed, 2),
                questions = mine.Count(r => r.Role == nameof(AgentRole.Critic) && r.Outcome == "question"),
                failures = failures.Length, infraFailures = failures.Count(r => r.FailureKind == "infra"), agentFailures = failures.Count(r => r.FailureKind != "infra"),
                failurePercent = mine.Length == 0 ? (double?)null : Math.Round(100.0 * failures.Length / mine.Length, 1),
                cancelled = mine.Count(r => r.State == nameof(RunState.Cancelled)),
                averageDoneSeconds = done.Length == 0 ? (double?)null : Math.Round(done.Average()),
                averageExecutorSeconds = executorTime.Length == 0 ? (double?)null : Math.Round(executorTime.Average()),
                tokens = mine.Sum(r => r.TotalTokens), tokensPerTask = tasks == 0 ? (long?)null : mine.Sum(r => r.TotalTokens) / tasks,
                pullRequests = mine.Sum(r => r.PullRequests), prComments = mine.Sum(r => r.PrComments), prTasks = mine.Sum(r => r.PrTasks)
            };
        }).ToArray();

        var daily = Enumerable.Range(0, range.Days).Select(i => range.LocalFrom.AddDays(i)).Select(d => new
        {
            date = d.ToString("yyyy-MM-dd"),
            models = names.Select(name => new
            {
                model = name,
                tasks = runs.Where(r => r.Model == name && r.Role == nameof(AgentRole.Executor) && Local(r.FinishedAt).Date == d).Select(r => r.TaskId).Distinct().Count(),
                accepted = reviews.Count(r => r.Model == name && r.Accepted && Local(r.At).Date == d),
                firstTry = reviews.Count(r => r.Model == name && r.Accepted && r.ReworksBefore == 0 && Local(r.At).Date == d),
                errors = reviews.Count(r => r.Model == name && !r.Accepted && Local(r.At).Date == d),
                failures = runs.Count(r => r.Model == name && FailureStates.Contains(r.State) && Local(r.FinishedAt).Date == d),
                tokens = runs.Where(r => r.Model == name && Local(r.FinishedAt).Date == d).Sum(r => r.TotalTokens)
            }).ToArray()
        }).ToArray();

        // Leader vs runner-up by first-try acceptance.
        var ranked = models.Where(m => m.firstTryPercent != null).OrderByDescending(m => m.firstTryPercent).ThenBy(m => m.model).ToArray();
        object? verdict = null;
        if (ranked.Length >= 2)
        {
            var (a, b) = (ranked[0], ranked[1]);
            var (kind, z) = Verdict(a.firstTry, a.reviewed, b.firstTry, b.reviewed);
            verdict = new { kind, z, leader = a.model, other = b.model, leaderPercent = a.firstTryPercent, otherPercent = b.firstTryPercent, leaderN = a.reviewed, otherN = b.reviewed, minSample = MinSample };
        }
        else verdict = new { kind = "few", minSample = MinSample };

        return new
        {
            boards = list, board = board.Id, name = board.Name, enabled = board.CompareEnabled, since = board.CompareSince, baseModel = board.Model,
            config, period = range.Period, date = range.Day.ToString("yyyy-MM-dd"), fromDate = range.LocalFrom.ToString("yyyy-MM-dd"),
            toDate = range.LocalFrom.AddDays(range.Days - 1).ToString("yyyy-MM-dd"), from = range.From, to = range.To, days = range.Days, withoutPr, sources = new { pullRequests = (sources ?? StatsSources.Mock).PullRequests.Name, tokens = (sources ?? StatsSources.Mock).Tokens.Name },
            timeZone = StatsService.Zone.Id, models, daily, verdict
        };
    }
}
