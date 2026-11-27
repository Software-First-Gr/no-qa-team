using System.Reflection;
using Microsoft.AspNetCore.Components;

namespace Bookshop.E2E.Access;

/// <summary>Every @page template in the web app, found by reflection. Adding a page without an audience fails a test.</summary>
public static class RouteInventory
{
    public static IReadOnlyList<string> All { get; } = typeof(Program).Assembly
        .GetTypes()
        .SelectMany(t => t.GetCustomAttributes<RouteAttribute>())
        .Select(r => r.Template)
        .Distinct()
        .Order()
        .ToList();
}
