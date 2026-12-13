using GigaTodo;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace GigaTodo.Tests;

[Collection("Postgres")]
public class StaffStatsTests : PostgresTestBase
{
    private static Database Open() => new(new DbContextOptionsBuilder<Database>().UseNpgsql(Environment.GetEnvironmentVariable("GIGA_TEST_DATABASE")).Options);
    private static readonly TestClock Clock = new();
    // Real sources: these tests check what agents report and what Gigacode measured, not the mocks.
    private static TaskService Service(Database db) => new(db, Clock, StatsSources.Real);
    private static async Task<string> NewBoard(int limit, int critics = 1)
    {
        await using var db = Open(); await db.Database.MigrateAsync();
        var id = Guid.NewGuid().ToString("N"); db.Boards.Add(new Board { Id = id, Name = "Integration test", ExecutorLimit = limit, CriticLimit = critics, Model = "test-model" }); await db.SaveChangesAsync(); return id;
    }
    private static async Task<WorkItem> Add(string board, string prompt) { await using var db = Open(); return (await Service(db).Create(new(prompt, board))).Task; }
    private static async Task<Assignment?> Claim(string board, StaffCatalog staff, bool review = false)
    {
        await using var db = Open();
        return await new Dispatcher(db, Service(db), Clock, staff).Claim(board, review, new RuntimeOptions { Runner = "Mock", MaxConcurrentAgents = 100 }, default);
    }
    private static async Task Finish(Assignment a, string outcome, BitbucketActivity? bitbucket = null)
    {
        await using var db = Open(); var s = Service(db); var result = new TaskResult(outcome, "Готово", Bitbucket: bitbucket);
        await s.Submit(a.RunId, result, default); await s.Submit(a.RunId, result, default, defer: false);
    }
    private static async Task<string?> Employee(Assignment a) { await using var db = Open(); return (await db.Runs.FindAsync(a.RunId))!.EmployeeId; }

    [PostgresFact]
    public async Task SharedPoolPrefersHomeBoardThenBorrowsAndNeverDoublesUp()
    {
        var home = await NewBoard(10); var other = await NewBoard(10);
        var p = Guid.NewGuid().ToString("N")[..6];
        var staff = new StaffCatalog([new(p + "a", "Анна", "F", home, 0), new(p + "b", "Борис", "M", home, 0), new(p + "c", "Виктор", "M", other, 1)]);
        for (var i = 0; i < 4; i++) await Add(home, $"Задача {i} {p}");
        var first = (await Claim(home, staff))!; var second = (await Claim(home, staff))!; var third = (await Claim(home, staff))!;
        Assert.Equal(p + "a", await Employee(first));
        Assert.Equal(p + "b", await Employee(second));
        Assert.Equal(p + "c", await Employee(third)); // home board busy: borrowed from another board
        Assert.Null(await Claim(home, staff));       // everyone busy: the task waits despite free limits

        await Finish(first, "completed");
        // Critic can't be the executor of the same task; Анна is free but excluded, so nobody is available.
        Assert.Null(await Claim(home, staff, review: true));
        await Finish(second, "completed");
        var critic = (await Claim(home, staff, review: true))!;
        Assert.Equal(first.TaskId, critic.TaskId);
        Assert.Equal(p + "b", await Employee(critic));
        // Executor and critic of one person never overlap: Борис is busy reviewing, Анна takes the 4th task.
        var fourth = (await Claim(home, staff))!;
        Assert.Equal(p + "a", await Employee(fourth));
        await using var db = Open();
        var task = await db.Tasks.FindAsync(first.TaskId);
        Assert.Equal(p + "a", task!.ExecutorEmployeeId);
    }

    [PostgresFact]
    public async Task FinishedRunsAndReviewsBecomePermanentStatistics()
    {
        var board = await NewBoard(1);
        var p = Guid.NewGuid().ToString("N")[..6];
        var staff = new StaffCatalog([new(p + "e", "Елена", "F", board, 0), new(p + "k", "Кирилл", "M", board, 0)]);
        for (var i = 0; i < 3; i++)
        {
            await Add(board, $"Работа {i} {p}");
            var exec = (await Claim(board, staff))!;
            await using (var db = Open())
                await db.Runs.Where(r => r.Id == exec.RunId).ExecuteUpdateAsync(u => u.SetProperty(r => r.TotalTokens, 1000).SetProperty(r => r.InputTokens, 800).SetProperty(r => r.OutputTokens, 200).SetProperty(r => r.SessionId, "s-" + p + i));
            await Finish(exec, "completed", new BitbucketActivity(1, 2, 3));
            var review = (await Claim(board, staff, review: true))!;
            await Finish(review, i == 2 ? "rework" : "accepted");
        }
        await using var check = Open();
        var result = JsonDocument.Parse(Data.Pack(await new StatsService(check, staff, Clock).Read("month", null, board, true, default))).RootElement;
        var totals = result.GetProperty("totals");
        Assert.Equal(6, totals.GetProperty("runs").GetInt32());
        Assert.Equal(1, totals.GetProperty("errors").GetInt32());
        Assert.Equal(2, totals.GetProperty("firstTry").GetInt32());
        Assert.Equal(3000, totals.GetProperty("tokens").GetProperty("total").GetInt64());
        Assert.Equal(3, totals.GetProperty("pullRequests").GetInt32());
        Assert.Equal(3, totals.GetProperty("sessions").GetInt32());
        var model = result.GetProperty("byModel")[0];
        Assert.Equal("test-model", model.GetProperty("model").GetString());
        Assert.Equal(0, model.GetProperty("failures").GetInt32());
        var executor = result.GetProperty("employees").EnumerateArray().First(e => e.GetProperty("id").GetString() == p + "e");
        // 2×10 first try − 3 rework + 3 PR; tokens never count.
        Assert.Equal(20 - 3 + 3, executor.GetProperty("score").GetInt32());
        var winner = result.GetProperty("employeeOfMonth")[0].GetProperty("winner");
        Assert.Equal("Елена", winner.GetProperty("name").GetString());
        Assert.Equal(6, await check.RunStats.CountAsync(r => r.BoardId == board));
    }

    [PostgresFact]
    public async Task TasksWithoutPullRequestCanBeExcluded()
    {
        var board = await NewBoard(1);
        var p = Guid.NewGuid().ToString("N")[..6];
        var staff = new StaffCatalog([new(p + "e", "Елена", "F", board, 0), new(p + "k", "Кирилл", "M", board, 0)]);
        for (var i = 0; i < 2; i++)
        {
            await Add(board, $"PR или нет {i} {p}");
            await Finish((await Claim(board, staff))!, "completed", i == 0 ? new BitbucketActivity(1) : null);
            await Finish((await Claim(board, staff, review: true))!, "accepted");
        }
        await using var check = Open();
        async Task<JsonElement> Totals(bool withoutPr) =>
            JsonDocument.Parse(Data.Pack(await new StatsService(check, staff, Clock).Read("month", null, board, withoutPr, default))).RootElement.GetProperty("totals");
        Assert.Equal(4, (await Totals(true)).GetProperty("runs").GetInt32());
        var onlyPr = await Totals(false);
        Assert.Equal(2, onlyPr.GetProperty("runs").GetInt32());   // executor + critic of the PR task
        Assert.Equal(1, onlyPr.GetProperty("accepted").GetInt32());
    }

    [Fact]
    public void MockSourcesAreDeterministicAndMarked()
    {
        var mock = StatsSources.Mock;
        Assert.Equal("Mock", mock.PullRequests.Name);
        Assert.Equal("Mock", mock.Tokens.Name);
        var withPr = Enumerable.Range(0, 400).Select(_ => Guid.NewGuid()).First(MockPullRequestSource.HasPullRequest);
        var withoutPr = Enumerable.Range(0, 400).Select(_ => Guid.NewGuid()).First(id => !MockPullRequestSource.HasPullRequest(id));
        var run = new AgentRun { Role = AgentRole.Executor, State = RunState.Succeeded };
        Assert.Equal(1, mock.PullRequests.For(run, new WorkItem { Id = withPr }, null).PullRequests);
        Assert.Equal(new BitbucketActivity(), mock.PullRequests.For(run, new WorkItem { Id = withoutPr }, new BitbucketActivity(5)));
        Assert.Equal(mock.Tokens.For(run, default), mock.Tokens.For(run, default));
        Assert.True(mock.Tokens.For(run, default).Total > 0);
        Assert.Equal(new BitbucketActivity(2, 1, 0), StatsSources.Real.PullRequests.For(run, new WorkItem(), new BitbucketActivity(2, 1, 0)));
        Assert.Throws<InvalidOperationException>(() => StatsSources.From(new IntegrationOptions { Tokens = "Jira" }));
    }

    [Fact]
    public void StaffCatalogRejectsSharedSprites() =>
        Assert.Throws<InvalidOperationException>(() => new StaffCatalog([new("a", "А", "M", "x", 1), new("b", "Б", "M", "y", 1)]));

    [Fact]
    public void ShippedStaffHas29PeopleWithThreeGirls()
    {
        var staff = StaffCatalog.Default.Members;
        Assert.Equal(29, staff.Length);
        Assert.Equal(3, staff.Count(m => m.Gender == "F"));
    }

    [Fact]
    public void WeekStartsOnMondayInMoscow()
    {
        var (from, to, local, days) = StatsService.Range("week", new DateTime(2026, 12, 12), null);
        Assert.Equal(new DateTime(2026, 12, 7), local);
        Assert.Equal(7, days);
        Assert.Equal(DateTimeOffset.Parse("2026-12-06T21:00:00Z"), from);
        Assert.Equal(from.AddDays(7), to);
    }

    [Fact]
    public void ResultEventTokensAreRead()
    {
        var output = new GigacodeOutput(null);
        output.Observe("""{"type":"result","subtype":"success","usage":{"input_tokens":120,"output_tokens":30,"cache_read_input_tokens":50}}""", true);
        output.Observe("""{"type":"result","status":"success","stats":{"total_tokens":10,"input_tokens":6,"output_tokens":4}}""", true);
        output.Observe("""{"type":"assistant","usage":{"input_tokens":999}}""", true);
        Assert.Equal(new TokenUsage(126, 34, 50, 160), output.Usage);
    }
}
