$ErrorActionPreference = 'Stop'

$root = "C:\Users\Usuario\.gemini\antigravity\scratch\simulador-pci-cype-3d"
$src  = "$root\src"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$css = [System.IO.File]::ReadAllText("$src\styles.css", $utf8NoBom)
$css = $css.Replace(":root {", ".cype-sim-body {")
# Compact CSS whitespace safely
$css = [regex]::Replace($css, "/\*[\s\S]*?\*/", "")
$css = [regex]::Replace($css, "\s*\r?\n\s*", " ")
$css = [regex]::Replace($css, "\s*([\{\}:;,])\s*", '$1')

$tpl = [System.IO.File]::ReadAllText("$src\template.html", $utf8NoBom)
$tpl = [regex]::Replace($tpl, '<script type="importmap">[\s\S]*?</script>\s*', '')
$tpl = [regex]::Replace($tpl, '<script src="https://cdn\.jsdelivr\.net[^"]+"></script>\s*', '')
$tpl = $tpl.Replace('<body>', '<body class="cype-sim-body">')
$tpl = $tpl.Replace('<script type="module">', '<script>')
$tpl = [regex]::Replace($tpl, "<!--[\s\S]*?-->", "")

$impFull = [System.IO.File]::ReadAllText("$src\cype-pdf-importer.js", $utf8NoBom)
$idxParseText = $impFull.IndexOf("export function parseCypeExtractedText")
$impTail = $impFull.Substring($idxParseText)
$pdfNativeHead = [System.IO.File]::ReadAllText("$src\cype-pdf-native-head.js", $utf8NoBom)

$rawModules = @(
    ([System.IO.File]::ReadAllText("$src\hydraulic-engine.js", $utf8NoBom)),
    ([System.IO.File]::ReadAllText("$src\cype-projects.js", $utf8NoBom)),
    $pdfNativeHead,
    $impTail,
    ([System.IO.File]::ReadAllText("$src\scene-3d-native.js", $utf8NoBom)),
    ([System.IO.File]::ReadAllText("$src\app.js", $utf8NoBom))
)

$sbJs = New-Object System.Text.StringBuilder
[void]$sbJs.AppendLine("(function(){")
[void]$sbJs.AppendLine("'use strict';")

foreach ($raw in $rawModules) {
    $code = [regex]::Replace($raw, "import\s+[\s\S]*?from\s+['""][^'""]+['""];?", "")
    $code = [regex]::Replace($code, "\bexport\s+(?=(async\s+)?function\b|const\b|let\b|class\b)", "")
    # Remove block comments /* ... */ (none inside regexes)
    $code = [regex]::Replace($code, "/\*[\s\S]*?\*/", "")
    $lines = $code -split "`r?`n"
    foreach ($ln in $lines) {
        $trim = $ln.Trim()
        if ($trim.StartsWith("//") -or $trim -eq "") { continue }
        # Strip inline // comments only when not inside string/url (safe check: no quotes after //)
        [void]$sbJs.AppendLine($trim)
    }
}

[void]$sbJs.AppendLine("})();")

# Note: restore embedded-cype-project slot in case HTML comment was near it (the script tag itself is not a comment!)
$finalHtml = $tpl.Replace("/* __INLINE_CSS__ */", $css).Replace("/* __INLINE_JS__ */", $sbJs.ToString())
# Trim HTML leading indentation
$htmlLines = ($finalHtml -split "`r?`n") | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" }
$compactHtml = ($htmlLines -join "`n")

$outPath = "$root\Simulador_3D_PCI_CYPE.html"
[System.IO.File]::WriteAllText($outPath, $compactHtml, $utf8NoBom)

$fi = Get-Item $outPath
Write-Output "Compact zero-CDN HTML: $($fi.FullName) ($($fi.Length) bytes, $($htmlLines.Count) lines)"
