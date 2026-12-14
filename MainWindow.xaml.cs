using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;

namespace AppleMusicLite
{
    public partial class MainWindow : Window
    {
        static readonly string Base = AppContext.BaseDirectory;
        static readonly string Themes = Path.Combine(Base, "themes");
        static readonly string Data = Path.Combine(Base, "data");
        static readonly Stopwatch Clock = Stopwatch.StartNew();
        readonly StringBuilder log = new StringBuilder();
        readonly Task<CoreWebView2Environment> envTask;
        string scriptId;

        public MainWindow()
        {
            // Start the browser engine immediately, in parallel with the window being built.
            var opts = new CoreWebView2EnvironmentOptions(
                "--js-flags=--max-old-space-size=256 " +
                "--enable-gpu-rasterization --enable-zero-copy --ignore-gpu-blocklist " +
                "--disable-features=CalculateNativeWinOcclusion,MediaRouter,Translate,msSmartScreenProtection " +
                "--disable-background-networking --no-first-run");
            envTask = CoreWebView2Environment.CreateAsync(null, Data, opts);

            InitializeComponent();
            Mark("window built");
            SourceInitialized += (s, e) => DarkTitleBar();
            Loaded += async (s, e) => { Mark("window shown"); await Init(); };
            KeyDown += async (s, e) =>
            {
                if (e.Key == Key.F5) { await Inject(); Web.Reload(); }   // reload themes
                if (e.Key == Key.F12) Web.CoreWebView2?.OpenDevToolsWindow();
            };
        }

        void Mark(string what) => log.AppendLine($"{Clock.ElapsedMilliseconds,6} ms  {what}");

        async Task Init()
        {
            Web.DefaultBackgroundColor = System.Drawing.Color.FromArgb(255, 5, 5, 7); // no white flash
            await Web.EnsureCoreWebView2Async(await envTask);
            Mark("engine ready");
            var cw = Web.CoreWebView2;
            cw.Settings.IsStatusBarEnabled = false;
            cw.Settings.IsZoomControlEnabled = true;
            await Inject();
            cw.DOMContentLoaded += (s, e) => Mark("page DOM ready");
            cw.NavigationCompleted += (s, e) =>
            {
                Mark("page loaded");
                try { File.WriteAllText(Path.Combine(Data, "startup.log"), log.ToString()); } catch { }
            };
            cw.Navigate("https://music.apple.com/");
        }

        // Every themes/*.css and themes/*.js is injected before each page loads.
        async Task Inject()
        {
            var cw = Web.CoreWebView2;
            if (scriptId != null) cw.RemoveScriptToExecuteOnDocumentCreated(scriptId);
            var sb = new StringBuilder("(()=>{");
            if (Directory.Exists(Themes))
            {
                var css = string.Join("\n", Directory.GetFiles(Themes, "*.css").OrderBy(x => x).Select(File.ReadAllText));
                sb.Append("const css=" + System.Text.Json.JsonSerializer.Serialize(css) + ";" +
                          "const add=()=>{const s=document.createElement('style');s.id='lite-theme';s.textContent=css;(document.head||document.documentElement).appendChild(s)};" +
                          "if(document.documentElement)add();else document.addEventListener('DOMContentLoaded',add);");
                foreach (var f in Directory.GetFiles(Themes, "*.js").OrderBy(x => x))
                    sb.Append("try{" + File.ReadAllText(f) + "\n}catch(e){console.error('theme js',e)};");
            }
            sb.Append("})();");
            scriptId = await cw.AddScriptToExecuteOnDocumentCreatedAsync(sb.ToString());
        }

        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int attr, ref int val, int size);
        void DarkTitleBar()
        {
            int on = 1; var h = new WindowInteropHelper(this).Handle;
            DwmSetWindowAttribute(h, 20, ref on, 4);           // immersive dark mode
            int mica = 2; DwmSetWindowAttribute(h, 38, ref mica, 4); // Mica backdrop on Win11
        }
    }
}
