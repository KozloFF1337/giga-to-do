namespace GigaTodo;

// Data sources for statistics that the base project does not have yet.
// Each has a Mock implementation (default) and a real one to switch on in the full system:
//   Integrations__PullRequests = Mock | Reported   (Bitbucket PR/comments/PR-tasks)
//   Integrations__Tokens       = Mock | Gigacode   (token usage)
//   Integrations__Models       = Mock              (model list for comparison; full system: own IModelCatalog)
// Mock values are deterministic (derived from run/task ids), so pages and tests are stable.
public sealed class IntegrationOptions
{
    public string PullRequests { get; set; } = "Mock";
    public string Tokens { get; set; } = "Mock";
    public string Models { get; set; } = "Mock";
}

public sealed record TokenCounts(long Input, long Output, long Cached, long Total);

public interface IPullRequestSource
{
    string Name { get; }
    // Activity attributed to one finished run; `reported` is what the agent passed in submit_result.bitbucket.
    BitbucketActivity For(AgentRun run, WorkItem task, BitbucketActivity? reported);
}

public interface ITokenUsageSource
{
    string Name { get; }
    TokenCounts For(AgentRun run, DateTimeOffset finishedAt);
}

// MOCK: about 60% of tasks "have a PR". The first successful executor run opens it,
// later executor and critic runs of such tasks add comments and PR tasks. Other tasks have no PR.
public sealed class MockPullRequestSource : IPullRequestSource
{
    public string Name => "Mock";
    public static bool HasPullRequest(Guid taskId) => Seed(taskId) % 10 < 6;
    public BitbucketActivity For(AgentRun run, WorkItem task, BitbucketActivity? reported)
    {
        if (run.State != RunState.Succeeded || !HasPullRequest(task.Id)) return new();
        var seed = Seed(run.Id);
        return run.Role switch
        {
            AgentRole.Executor => new(task.Reworks == 0 ? 1 : 0, seed % 3, seed % 2),
            AgentRole.Critic => new(0, 1 + seed % 4, seed % 3),
            _ => new(0, seed % 2, 0)
        };
    }
    internal static int Seed(Guid id) => BitConverter.ToInt32(id.ToByteArray(), 0) & 0x7fffffff;
}

// REAL (needs the bitbucket field of submit_result filled by agents, see McpEndpoint and the runner prompt).
public sealed class ReportedPullRequestSource : IPullRequestSource
{
    public string Name => "Reported";
    public BitbucketActivity For(AgentRun run, WorkItem task, BitbucketActivity? reported) => reported ?? new();
}

// MOCK: synthetic usage by role and run duration.
public sealed class MockTokenUsageSource : ITokenUsageSource
{
    public string Name => "Mock";
    public TokenCounts For(AgentRun run, DateTimeOffset finishedAt)
    {
        var seed = MockPullRequestSource.Seed(run.Id);
        long input = run.Role == AgentRole.Critic ? 6000 + seed % 20000 : 15000 + seed % 75000;
        long output = input * (12 + seed % 14) / 100, cached = input * (20 + seed % 40) / 100;
        return new(input, output, cached, input + output);
    }
}

// REAL: usage parsed from the Gigacode stream-json "result" event (GigacodeOutput.Usage, saved on the run).
public sealed class GigacodeTokenUsageSource : ITokenUsageSource
{
    public string Name => "Gigacode";
    public TokenCounts For(AgentRun run, DateTimeOffset finishedAt) => new(run.InputTokens, run.OutputTokens, run.CachedTokens, run.TotalTokens);
}

public sealed record StatsSources(IPullRequestSource PullRequests, ITokenUsageSource Tokens)
{
    public static readonly StatsSources Mock = new(new MockPullRequestSource(), new MockTokenUsageSource());
    public static readonly StatsSources Real = new(new ReportedPullRequestSource(), new GigacodeTokenUsageSource());

    public static StatsSources From(IntegrationOptions options) => new(
        options.PullRequests switch
        {
            "Mock" => new MockPullRequestSource(),
            "Reported" => new ReportedPullRequestSource(),
            _ => throw new InvalidOperationException("Integrations:PullRequests: Mock или Reported")
        },
        options.Tokens switch
        {
            "Mock" => new MockTokenUsageSource(),
            "Gigacode" => new GigacodeTokenUsageSource(),
            _ => throw new InvalidOperationException("Integrations:Tokens: Mock или Gigacode")
        });
}
