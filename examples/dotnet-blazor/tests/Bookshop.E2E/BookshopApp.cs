using Bookshop.Core;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Playwright;

namespace Bookshop.E2E;

/// <summary>
/// Starts the real app on a real port (Kestrel, not the in-memory TestServer,
/// because a browser has to reach it) and one shared Chromium.
/// Runs as "Production" so errors show the real error page, not the developer one.
/// <para>
/// Set <c>MATRIX_BASE_URL</c> to run against an app that is already running instead (staging, a deployed
/// preview), and <c>MATRIX_PASSWORD</c> if its test accounts use a different password. That app must hold the
/// same seed records, because the visits name them by id.
/// </para>
/// </summary>
public sealed class BookshopApp : IAsyncLifetime
{
    private WebApplicationFactory<Program>? _factory;
    private IPlaywright? _playwright;

    public string BaseUrl { get; private set; } = "";
    public IBrowser Browser { get; private set; } = default!;
    public Store Store { get; private set; } = default!;

    /// <summary>The password every persona signs in with.</summary>
    public string Password { get; } = Environment.GetEnvironmentVariable("MATRIX_PASSWORD") is { Length: > 0 } p ? p : Seed.DemoPassword;

    public async Task InitializeAsync()
    {
        if (Environment.GetEnvironmentVariable("MATRIX_BASE_URL") is { Length: > 0 } deployed)
        {
            BaseUrl = deployed.TrimEnd('/');
            Store = Seed.Create(); // the ids the deployed app is expected to hold
        }
        else
        {
            _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(b => b.UseEnvironment("Production"));
            _factory.UseKestrel(0); // any free port
            _factory.StartServer();
            var addresses = _factory.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses;
            BaseUrl = addresses.First().Replace("127.0.0.1", "localhost").TrimEnd('/');
            Store = _factory.Services.GetRequiredService<Store>();
        }

        // Downloads Chromium the first time; a no-op after that.
        var code = Microsoft.Playwright.Program.Main(["install", "chromium"]);
        if (code != 0) throw new InvalidOperationException($"playwright install chromium exited with {code}");

        _playwright = await Playwright.CreateAsync();
        Browser = await _playwright.Chromium.LaunchAsync(new() { Headless = true });
    }

    public async Task DisposeAsync()
    {
        if (Browser is not null) await Browser.DisposeAsync();
        _playwright?.Dispose();
        if (_factory is not null) await _factory.DisposeAsync();
    }
}
