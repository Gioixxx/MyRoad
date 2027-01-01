using System.Net;
using System.Reflection;

namespace MyRoadLauncher;

/// <summary>
/// Serve l'export statico del gioco (incorporato come embedded resource nell'assembly)
/// via HTTP su loopback. Necessario perché il caricamento diretto da file:// rompe il
/// routing dei chunk JS di Next.js; un server locale replica invece un hosting statico
/// normale senza bisogno di installare nulla sulla macchina di destinazione.
/// </summary>
internal sealed class EmbeddedStaticServer : IDisposable
{
    private static readonly Dictionary<string, string> ContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".html"] = "text/html; charset=utf-8",
        [".js"] = "text/javascript; charset=utf-8",
        [".css"] = "text/css; charset=utf-8",
        [".json"] = "application/json; charset=utf-8",
        [".txt"] = "text/plain; charset=utf-8",
        [".ico"] = "image/x-icon",
        [".svg"] = "image/svg+xml",
        [".png"] = "image/png",
        [".woff2"] = "font/woff2",
    };

    // Il localStorage del gioco (salvataggi, archivio, nickname) è legato all'origine, porta
    // compresa: la porta deve restare la stessa a ogni avvio, altrimenti i dati sembrano spariti.
    // Le successive servono solo se la prima è occupata, per esempio da una seconda finestra.
    // Sotto 49152 per restare fuori dall'intervallo delle porte dinamiche di Windows.
    private static readonly int[] PreferredPorts = [47623, 47624, 47625];

    private HttpListener? _listener;
    private readonly Assembly _assembly;
    private readonly Dictionary<string, string> _resourcesByPath;
    private readonly CancellationTokenSource _cts = new();

    /// <summary>Porta in ascolto, valida dopo <see cref="Start"/>.</summary>
    public int Port { get; private set; }

    public EmbeddedStaticServer()
    {
        _assembly = Assembly.GetExecutingAssembly();
        _resourcesByPath = _assembly.GetManifestResourceNames()
            .Where(name => name.StartsWith("wwwroot/", StringComparison.Ordinal)
                || name.StartsWith("wwwroot.", StringComparison.Ordinal))
            .ToDictionary(NormalizeResourceName, name => name, StringComparer.OrdinalIgnoreCase);
    }

    // csproj LogicalName può produrre "wwwroot/percorso/file.ext" (RecursiveDir con "/")
    // oppure, a seconda del toolchain, "wwwroot.percorso.file.ext" — normalizziamo entrambi
    // nella stessa chiave "/percorso/file.ext" usata per il lookup dalle richieste HTTP.
    private static string NormalizeResourceName(string resourceName)
    {
        var withoutPrefix = resourceName.StartsWith("wwwroot/", StringComparison.Ordinal)
            ? resourceName["wwwroot/".Length..]
            : resourceName.StartsWith("wwwroot.", StringComparison.Ordinal)
                ? resourceName["wwwroot.".Length..]
                : resourceName;

        return "/" + withoutPrefix.Replace('\\', '/');
    }

    public void Start()
    {
        HttpListenerException? lastError = null;
        foreach (var port in PreferredPorts)
        {
            var listener = new HttpListener();
            listener.Prefixes.Add($"http://127.0.0.1:{port}/");
            try
            {
                listener.Start();
            }
            catch (HttpListenerException ex)
            {
                listener.Close();
                lastError = ex;
                continue;
            }

            _listener = listener;
            Port = port;
            _ = Task.Run(() => AcceptLoopAsync(listener, _cts.Token));
            return;
        }

        throw new InvalidOperationException(
            $"Le porte {string.Join(", ", PreferredPorts)} sono occupate da altri programmi.", lastError);
    }

    private async Task AcceptLoopAsync(HttpListener listener, CancellationToken cancellationToken)
    {
        while (!cancellationToken.IsCancellationRequested && listener.IsListening)
        {
            HttpListenerContext context;
            try
            {
                context = await listener.GetContextAsync().ConfigureAwait(false);
            }
            catch (Exception) when (cancellationToken.IsCancellationRequested || !listener.IsListening)
            {
                return;
            }

            _ = Task.Run(() => HandleRequest(context), cancellationToken);
        }
    }

    private void HandleRequest(HttpListenerContext context)
    {
        try
        {
            var path = context.Request.Url?.AbsolutePath ?? "/";
            if (path == "/") path = "/index.html";

            if (!_resourcesByPath.TryGetValue(path, out var resourceName))
            {
                context.Response.StatusCode = (int)HttpStatusCode.NotFound;
                context.Response.Close();
                return;
            }

            var extension = Path.GetExtension(path);
            context.Response.ContentType = ContentTypes.GetValueOrDefault(extension, "application/octet-stream");

            using var resourceStream = _assembly.GetManifestResourceStream(resourceName)
                ?? throw new InvalidOperationException($"Risorsa mancante: {resourceName}");
            context.Response.ContentLength64 = resourceStream.Length;
            resourceStream.CopyTo(context.Response.OutputStream);
            context.Response.Close();
        }
        catch (Exception)
        {
            try
            {
                context.Response.StatusCode = (int)HttpStatusCode.InternalServerError;
                context.Response.Close();
            }
            catch
            {
                // La risposta potrebbe essere già stata chiusa dal client — nulla da fare.
            }
        }
    }

    public void Dispose()
    {
        _cts.Cancel();
        _listener?.Close();
        _cts.Dispose();
    }
}
