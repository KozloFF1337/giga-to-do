using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GigaTodo.Migrations
{
    /// <inheritdoc />
    public partial class ModelComparison : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CompareModel",
                table: "tasks",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "Compare",
                table: "run_stats",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "FailureKind",
                table: "run_stats",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "Compare",
                table: "review_stats",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "Model",
                table: "review_stats",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<long>(
                name: "CompareCursor",
                table: "boards",
                type: "bigint",
                nullable: false,
                defaultValue: 0L);

            migrationBuilder.AddColumn<bool>(
                name: "CompareEnabled",
                table: "boards",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "CompareModelsJson",
                table: "boards",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "CompareSince",
                table: "boards",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_run_stats_BoardId_Compare",
                table: "run_stats",
                columns: new[] { "BoardId", "Compare" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_run_stats_BoardId_Compare",
                table: "run_stats");

            migrationBuilder.DropColumn(
                name: "CompareModel",
                table: "tasks");

            migrationBuilder.DropColumn(
                name: "Compare",
                table: "run_stats");

            migrationBuilder.DropColumn(
                name: "FailureKind",
                table: "run_stats");

            migrationBuilder.DropColumn(
                name: "Compare",
                table: "review_stats");

            migrationBuilder.DropColumn(
                name: "Model",
                table: "review_stats");

            migrationBuilder.DropColumn(
                name: "CompareCursor",
                table: "boards");

            migrationBuilder.DropColumn(
                name: "CompareEnabled",
                table: "boards");

            migrationBuilder.DropColumn(
                name: "CompareModelsJson",
                table: "boards");

            migrationBuilder.DropColumn(
                name: "CompareSince",
                table: "boards");
        }
    }
}
