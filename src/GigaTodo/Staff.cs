using Microsoft.EntityFrameworkCore;

namespace GigaTodo;

// One shared pool of named agents for all boards. Each member has a home board
// (competency), a gender and a fixed sprite ("look" within the gender's sprite
// list on the frontend). A member runs at most one agent process at a time,
// as executor or critic.
public sealed record StaffMember(string Id, string Name, string Gender, string BoardId, int Look);
public sealed record StaffDocument(string Version, StaffMember[] Staff);

public sealed class StaffCatalog
{
    public StaffMember[] Members { get; }
    public static StaffCatalog Empty { get; } = new([]);
    public static StaffCatalog Load(string path) => File.Exists(path) ? new(Data.Unpack<StaffDocument>(File.ReadAllText(path)).Staff) : Empty;
    public static StaffCatalog Default { get; } = Load(Path.Combine(AppContext.BaseDirectory, "AgentConfig", "staff.json"));

    public StaffCatalog(StaffMember[] members)
    {
        foreach (var m in members)
            if (string.IsNullOrWhiteSpace(m.Id) || string.IsNullOrWhiteSpace(m.Name) || m.Gender is not ("F" or "M") || m.Look < 0 || string.IsNullOrWhiteSpace(m.BoardId))
                throw new InvalidOperationException("Некорректный сотрудник в staff.json: " + m.Id);
        if (members.Select(m => m.Id).Distinct().Count() != members.Length) throw new InvalidOperationException("Повтор ID сотрудника в staff.json");
        if (members.Select(m => (m.Gender, m.Look)).Distinct().Count() != members.Length) throw new InvalidOperationException("Два сотрудника с одним спрайтом в staff.json");
        Members = members;
    }

    public StaffMember? Find(string? id) => id is null ? null : Members.FirstOrDefault(m => m.Id == id);

    // Called inside the dispatcher transaction (global advisory lock held).
    // Prefers `preferred` if free; then free members of the task's board; then
    // free members of other boards. Within a group, round-robin: the member
    // whose last assignment is oldest (never assigned first), then pool order.
    // Returns null when everyone eligible is busy: the task waits for a free agent.
    public async Task<StaffMember?> Pick(Database db, string boardId, string? preferred, string? exclude, CancellationToken ct)
    {
        if (Members.Length == 0) return null;
        var busy = (await db.Runs.Where(r => r.State == RunState.Running && r.EmployeeId != null).Select(r => r.EmployeeId!).ToArrayAsync(ct)).ToHashSet();
        var free = Members.Where(m => !busy.Contains(m.Id) && m.Id != exclude).ToArray();
        if (free.Length == 0) return null;
        if (preferred is not null && free.FirstOrDefault(m => m.Id == preferred) is { } same) return same;
        var last = await db.Runs.Where(r => r.EmployeeId != null).GroupBy(r => r.EmployeeId!)
            .Select(g => new { Id = g.Key, At = g.Max(r => r.StartedAt) }).ToDictionaryAsync(x => x.Id, x => x.At, ct);
        var home = free.Where(m => m.BoardId == boardId).ToArray();
        var group = home.Length > 0 ? home : free;
        return group.Select((m, i) => (m, i)).OrderBy(x => last.TryGetValue(x.m.Id, out var at) ? at : DateTimeOffset.MinValue).ThenBy(x => x.i).First().m;
    }
}
