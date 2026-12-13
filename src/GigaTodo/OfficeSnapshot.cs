using Microsoft.EntityFrameworkCore;

namespace GigaTodo;

// Read-only projection. Never expose run credentials, prompts or CLI transcript as office metadata.
public static class OfficeSnapshot
{
    public static async Task<object> Read(Database db, TimeProvider clock, StaffCatalog staff, CancellationToken ct)
    {
        var cutoff = clock.GetUtcNow().AddSeconds(-45);
        var query = from run in db.Runs.AsNoTracking()
                            join task in db.Tasks.AsNoTracking() on run.TaskId equals task.Id
                            select new
                            {
                                run.Id, run.TaskId, task.Title, task.BoardId, run.Role, run.State,
                                run.StartedAt, run.FinishedAt, run.Runner, run.EmployeeId, task.ExecutorEmployeeId, run.PendingResultJson,
                                NeedsAttention = task.Blocker != null,
                                WaitingForReview = task.HumanReview && task.Stage == Stage.InReview
                            };
        // One SQL statement / MVCC snapshot: a run cannot appear both as active
        // and completed if it exits while this request is being served.
        var active = query.Where(r => r.State == RunState.Running).OrderByDescending(r => r.StartedAt).ThenBy(r => r.Id).Take(100);
        var recent = query.Where(r => r.State != RunState.Running && r.FinishedAt >= cutoff).OrderByDescending(r => r.FinishedAt).ThenBy(r => r.Id).Take(20);
        var agents = await active.Concat(recent).OrderByDescending(r => r.State == RunState.Running).ThenByDescending(r => r.StartedAt).ThenBy(r => r.Id).ToArrayAsync(ct);
        // Meeting rooms: for review runs the office also needs both participants of the
        // discussion (task executor and the task's latest critic), even when one of them
        // currently has no run of this task.
        var reviewTasks = agents.Where(a => a.Role != AgentRole.Executor).Select(a => a.TaskId).Distinct().ToArray();
        var critics = reviewTasks.Length == 0 ? new Dictionary<Guid, string?>() : (await db.Runs.AsNoTracking()
                .Where(r => reviewTasks.Contains(r.TaskId) && r.Role == AgentRole.Critic && r.EmployeeId != null)
                .Select(r => new { r.TaskId, r.EmployeeId, r.StartedAt }).ToArrayAsync(ct))
            .GroupBy(r => r.TaskId).ToDictionary(g => g.Key, g => g.OrderByDescending(r => r.StartedAt).First().EmployeeId);
        // Name/gender/sprite come from the staff pool (AgentConfig/staff.json).
        return new { at = clock.GetUtcNow(), agents = agents.Select(a => new
        {
            a.Id, a.TaskId, a.Title, a.BoardId, a.Role, a.State, a.StartedAt, a.FinishedAt, a.Runner, a.NeedsAttention, a.WaitingForReview,
            a.EmployeeId, employee = staff.Find(a.EmployeeId),
            executorEmployee = a.Role == AgentRole.Executor ? null : staff.Find(a.ExecutorEmployeeId),
            criticEmployee = a.Role == AgentRole.Executor ? null : staff.Find(critics.GetValueOrDefault(a.TaskId)),
            outcome = Outcome(a.State, a.PendingResultJson)
        }) };
    }

    // Only the outcome keyword leaves the server, never the result text.
    private static string? Outcome(RunState state, string? pending)
    {
        if (state == RunState.Running || pending is null) return null;
        try
        {
            var outcome = Data.Unpack<TaskResult>(pending).Outcome;
            return outcome is "completed" or "accepted" or "rework" or "question" or "clarification" or "error" ? outcome : null;
        }
        catch (Exception) { return null; }
    }
}
