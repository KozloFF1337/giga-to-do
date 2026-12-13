using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace GigaTodo.Migrations
{
    /// <inheritdoc />
    public partial class StaffStatistics : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ExecutorEmployeeId",
                table: "tasks",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "CachedTokens",
                table: "runs",
                type: "bigint",
                nullable: false,
                defaultValue: 0L);

            migrationBuilder.AddColumn<string>(
                name: "EmployeeId",
                table: "runs",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "InputTokens",
                table: "runs",
                type: "bigint",
                nullable: false,
                defaultValue: 0L);

            migrationBuilder.AddColumn<string>(
                name: "Model",
                table: "runs",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<long>(
                name: "OutputTokens",
                table: "runs",
                type: "bigint",
                nullable: false,
                defaultValue: 0L);

            migrationBuilder.AddColumn<long>(
                name: "TotalTokens",
                table: "runs",
                type: "bigint",
                nullable: false,
                defaultValue: 0L);

            migrationBuilder.CreateTable(
                name: "review_stats",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    At = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    TaskId = table.Column<Guid>(type: "uuid", nullable: false),
                    BoardId = table.Column<string>(type: "text", nullable: false),
                    Accepted = table.Column<bool>(type: "boolean", nullable: false),
                    Reviewer = table.Column<string>(type: "text", nullable: false),
                    ExecutorEmployeeId = table.Column<string>(type: "text", nullable: true),
                    CriticEmployeeId = table.Column<string>(type: "text", nullable: true),
                    ReworksBefore = table.Column<int>(type: "integer", nullable: false),
                    RunId = table.Column<Guid>(type: "uuid", nullable: true),
                    Runner = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_review_stats", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "run_stats",
                columns: table => new
                {
                    RunId = table.Column<Guid>(type: "uuid", nullable: false),
                    TaskId = table.Column<Guid>(type: "uuid", nullable: false),
                    BoardId = table.Column<string>(type: "text", nullable: false),
                    EmployeeId = table.Column<string>(type: "text", nullable: true),
                    Role = table.Column<string>(type: "text", nullable: false),
                    Model = table.Column<string>(type: "text", nullable: false),
                    Runner = table.Column<string>(type: "text", nullable: false),
                    State = table.Column<string>(type: "text", nullable: false),
                    Outcome = table.Column<string>(type: "text", nullable: true),
                    StartedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    FinishedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    DurationSeconds = table.Column<double>(type: "double precision", nullable: false),
                    InputTokens = table.Column<long>(type: "bigint", nullable: false),
                    OutputTokens = table.Column<long>(type: "bigint", nullable: false),
                    CachedTokens = table.Column<long>(type: "bigint", nullable: false),
                    TotalTokens = table.Column<long>(type: "bigint", nullable: false),
                    SessionId = table.Column<string>(type: "text", nullable: true),
                    PullRequests = table.Column<int>(type: "integer", nullable: false),
                    PrComments = table.Column<int>(type: "integer", nullable: false),
                    PrTasks = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_run_stats", x => x.RunId);
                });

            migrationBuilder.CreateIndex(
                name: "IX_runs_EmployeeId_State",
                table: "runs",
                columns: new[] { "EmployeeId", "State" });

            migrationBuilder.CreateIndex(
                name: "IX_review_stats_At",
                table: "review_stats",
                column: "At");

            migrationBuilder.CreateIndex(
                name: "IX_run_stats_FinishedAt",
                table: "run_stats",
                column: "FinishedAt");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "review_stats");

            migrationBuilder.DropTable(
                name: "run_stats");

            migrationBuilder.DropIndex(
                name: "IX_runs_EmployeeId_State",
                table: "runs");

            migrationBuilder.DropColumn(
                name: "ExecutorEmployeeId",
                table: "tasks");

            migrationBuilder.DropColumn(
                name: "CachedTokens",
                table: "runs");

            migrationBuilder.DropColumn(
                name: "EmployeeId",
                table: "runs");

            migrationBuilder.DropColumn(
                name: "InputTokens",
                table: "runs");

            migrationBuilder.DropColumn(
                name: "Model",
                table: "runs");

            migrationBuilder.DropColumn(
                name: "OutputTokens",
                table: "runs");

            migrationBuilder.DropColumn(
                name: "TotalTokens",
                table: "runs");
        }
    }
}
