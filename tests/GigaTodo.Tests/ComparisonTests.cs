using GigaTodo;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace GigaTodo.Tests;

public class ModelComparisonUnitTests
{
    [Fact]
    public void CycleFollowsWeightsAndInterleaves()
    {
        Assert.Equal(["A", "B"], ModelComparison.Cycle([new("A", 1), new("B", 1)]));
        var cycle = ModelComparison.Cycle([new("A", 2), new("B", 1)]);
        Assert.Equal(2, cycle.Count(m => m == "A")); Assert.Single(cycle, "B");
        Assert.NotEqual("A", cycle[1]); // 2:1 interleaves as A,B,A
        var three = ModelComparison.Cycle([new("A", 3), new("B", 2), new("C", 1)]);
        Assert.Equal([3, 2, 1], new[] { "A", "B", "C" }.Select(m => three.Count(x => x == m)));
    }

    [Fact]
    public void SettingsAreValidated()
    {
        Assert.Throws<RuleException>(() => ModelComparison.Validate(true, [new("A", 1)]));
        Assert.Throws<RuleException>(() => ModelComparison.Validate(true, [new("A", 1), new("a", 2)]));
        Assert.Throws<RuleException>(() => ModelComparison.Validate(true, [new("A", 0), new("B", 1)]));
        Assert.Throws<RuleException>(() => ModelComparison.Validate(false, [new(" ", 1)]));
        Assert.Empty(ModelComparison.Validate(false, null));
        Assert.Equal("A", ModelComparison.Validate(true, [new(" A ", 1), new("B", 2)])[0].Model);
    }

    [Fact]
    public void VerdictNeedsEnoughTasksAndARealDifference()
    {
        Assert.Equal("few", ComparisonService.Verdict(9, 10, 2, 10).Kind);
        Assert.Equal("significant", ComparisonService.Verdict(27, 30, 15, 30).Kind);
        Assert.Equal("same", ComparisonService.Verdict(20, 30, 19, 30).Kind);
    }

    [Fact]
    public void CustomRangeIsInclusiveAndLimited()
    {
        var window = StatsService.Resolve("range", null, "2026-12-01", "2026-12-08", null, DateTimeOffset.Parse("2026-12-13T10:00:00Z"));
        Assert.Equal(8, window.Days);
        Assert.Equal(new DateTime(2026, 12, 1), window.LocalFrom);
        Assert.Equal(DateTimeOffset.Parse("2026-12-08T21:00:00Z"), window.To); // end of 8 December, Moscow
        Assert.Throws<RuleException>(() => StatsService.Resolve("range", null, "2026-12-08", "2026-12-01", null, DateTimeOffset.UtcNow));
        Assert.Throws<RuleException>(() => StatsService.Resolve("range", null, "2025-01-01", "2026-12-01", null, DateTimeOffset.UtcNow));
    }

    [Fact]
    public void FailuresAreSplitIntoInfrastructureAndAgent()
    {
        Assert.Equal("infra", StatsRecorder.FailureKind(RunState.Interrupted, null));
        Assert.Equal("infra", StatsRecorder.FailureKind(RunState.Failed, "Авторизация Gigacode снова отклонена"));
        Assert.Equal("agent", StatsRecorder.FailureKind(RunState.Failed, "Исполнитель не передал результат"));
        Assert.Null(StatsRecorder.FailureKind(RunState.Succeeded, null));
    }
}

[Collection("Postgres")]
public class ComparisonTests : PostgresTestBase
{
    private static Database Open() => new(new DbContextOptionsBuilder<Database>().UseNpgsql(Environment.GetEnvironmentVariable("GIGA_TEST_DATABASE")).Options);
    private static readonly TestClock Clock = new();
    private static TaskService Service(Database db) => new(db, Clock);
    private static async Task<Assignment?> Claim(string board, bool review = false)
    {
        await using var db = Open();
        return await new Dispatcher(db, Service(db), Clock).Claim(board, review, new RuntimeOptions { Runner = "Mock", MaxConcurrentAgents = 100 }, default);
    }
    private static async Task Finish(Assignment a, string outcome)
    {
        await using var db = Open(); var s = Service(db); var result = new TaskResult(outcome, "Готово");
        await s.Submit(a.RunId, result, default); await s.Submit(a.RunId, result, default, defer: false);
    }
    private static async Task<string> RunModel(Assignment a) { await using var db = Open(); return (await db.Runs.FindAsync(a.RunId))!.Model; }

    [PostgresFact]
    public async Task TasksAlternateModelsAndKeepTheirModelForCriticAndRework()
    {
        string board;
        await using (var db = Open())
        {
            await db.Database.MigrateAsync();
            board = Guid.NewGuid().ToString("N");
            db.Boards.Add(new Board { Id = board, Name = "Integration test", ExecutorLimit = 10, CriticLimit = 10, Model = "base", CompareEnabled = true, CompareSince = Clock.GetUtcNow(),
                CompareModelsJson = Data.Pack(new ModelShare[] { new("model-a", 1), new("model-b", 1) }) });
            await db.SaveChangesAsync();
        }
        var started = await using_(async () =>
        {
            var list = new List<Assignment>();
            for (var i = 0; i < 4; i++) { await using var db = Open(); await Service(db).Create(new($"Сравнение {i} {board}", board)); }
            for (var i = 0; i < 4; i++) list.Add((await Claim(board))!);
            return list;
        });
        Assert.Equal(["model-a", "model-b", "model-a", "model-b"], await Task.WhenAll(started.Select(RunModel)));

        // Critic and the rework run stay on the task's model.
        await Finish(started[1], "completed");
        var critic = (await Claim(board, review: true))!;
        Assert.Equal(started[1].TaskId, critic.TaskId);
        Assert.Equal("model-b", await RunModel(critic));
        await Finish(critic, "rework");
        var rework = (await Claim(board))!;
        Assert.Equal(started[1].TaskId, rework.TaskId);
        Assert.Equal("model-b", await RunModel(rework));
        await Finish(rework, "completed");
        var second = (await Claim(board, review: true))!;
        await Finish(second, "accepted");
        await Finish(started[0], "completed");
        await Finish((await Claim(board, review: true))!, "accepted");

        await using var check = Open();
        var result = JsonDocument.Parse(Data.Pack(await new ComparisonService(check, Clock).Read(board, "all", null, null, null, true, default))).RootElement;
        Assert.Equal(board, result.GetProperty("board").GetString());
        var models = result.GetProperty("models").EnumerateArray().ToDictionary(m => m.GetProperty("model").GetString()!);
        Assert.Equal(100, models["model-a"].GetProperty("firstTryPercent").GetDouble());
        Assert.Equal(0, models["model-b"].GetProperty("firstTryPercent").GetDouble());
        Assert.Equal(1, models["model-b"].GetProperty("reviewed").GetInt32());
        Assert.Equal(1, models["model-b"].GetProperty("errors").GetInt32());
        Assert.Equal(2, models["model-b"].GetProperty("criticRuns").GetInt32());
        Assert.Equal("few", result.GetProperty("verdict").GetProperty("kind").GetString());
        Assert.Equal(2, await check.ReviewStats.CountAsync(r => r.BoardId == board && r.Model == "model-b" && r.Compare));
    }

    private static Task<T> using_<T>(Func<Task<T>> body) => body();
}
