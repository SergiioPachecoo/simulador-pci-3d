$ErrorActionPreference = 'Stop'

$root = "C:\Users\Usuario\.gemini\antigravity\scratch\simulador-pci-cype-3d"
$src  = "$root\src"
$pub  = "$root\public"
$art  = "C:\Users\Usuario\.gemini\antigravity\brain\6de70261-c8dd-4ddf-a58c-a33b843e66c3\Simulador_3D_PCI_CYPE.html"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

if (-not (Test-Path $pub)) {
    New-Item -ItemType Directory -Path $pub -Force | Out-Null
}

$css = [System.IO.File]::ReadAllText("$src\styles.css", $utf8NoBom)
$tpl = [System.IO.File]::ReadAllText("$src\template.html", $utf8NoBom)

$jsFiles = @(
    "$src\hydraulic-engine.js",
    "$src\cype-projects.js",
    "$src\cype-pdf-importer.js",
    "$src\normativa\une-en-12845-tablas.js",
    "$src\normativa\une-23503-23500-tablas.js",
    "$src\normativa\reglamento-apq-656-2017.js",
    "$src\normativa\reglamentos-boe-rsciei-ripci.js",
    "$src\normativa\une-deteccion-extincion-producto.js",
    "$src\normativa\dictamen-tecnico-validado.js",
    "$src\normativa\auditor-pci-engine.js",
    "$src\pbr-materials.js",
    "$src\realistic-fx.js",
    "$src\pci-catalog-hardware-3d.js",
    "$src\first-person-camera.js",
    "$src\industrial-actors.js",
    "$src\industrial-campus-3d.js",
    "$src\bies-hydrants-3d.js",
    "$src\evacuation-plan-3d.js",
    "$src\scene-3d-native.js",
    "$src\scene-3d.js",
    "$src\video-exporter.js",
    "$src\ephemeral-ingestor.js",
    "$src\fds-nist-generator.js",
    "$src\firebase-zero-cost.js",
    "$src\project-library-versioning.js",
    "$src\from-scratch-wizard.js",
    "$src\memoria-docx-boq-generator.js",
    "$src\dxf-3d-exporter.js",
    "$src\project-report-builder.js",
    "$src\interactive-help-and-diagnostics.js",
    "$src\platform-v2-ui.js",
    "$src\app.js"
)

$sbJs = New-Object System.Text.StringBuilder
[void]$sbJs.AppendLine("import * as THREE from 'three';")
[void]$sbJs.AppendLine("import { OrbitControls } from 'three/addons/controls/OrbitControls.js';")
[void]$sbJs.AppendLine("import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';")
[void]$sbJs.AppendLine("")

foreach ($f in $jsFiles) {
    $code = [System.IO.File]::ReadAllText($f, $utf8NoBom)
    $code = [regex]::Replace($code, "import\s+[\s\S]*?from\s+['""][^'""]+['""];?", "")
    $code = [regex]::Replace($code, "\bexport\s+(?=(async\s+)?function\b|const\b|let\b|class\b)", "")
    [void]$sbJs.AppendLine("// --- MODULE: $(Split-Path $f -Leaf) ---")
    [void]$sbJs.AppendLine($code)
    [void]$sbJs.AppendLine("")
}

$compiledJs = $sbJs.ToString()
$finalHtml = $tpl.Replace("/* __INLINE_CSS__ */", $css).Replace("/* __INLINE_JS__ */", $compiledJs)

$outThreePath = "$root\Simulador_3D_PCI_CYPE_ThreeJS.html"
$outMainPath  = "$root\Simulador_3D_PCI_CYPE.html"
$outRootIndex = "$root\index.html"
$outPubIndex  = "$pub\index.html"

[System.IO.File]::WriteAllText($outThreePath, $finalHtml, $utf8NoBom)
[System.IO.File]::WriteAllText($outMainPath,  $finalHtml, $utf8NoBom)
[System.IO.File]::WriteAllText($outRootIndex, $finalHtml, $utf8NoBom)
[System.IO.File]::WriteAllText($outPubIndex,  $finalHtml, $utf8NoBom)
[System.IO.File]::WriteAllText("$root\.nojekyll", "", $utf8NoBom)
[System.IO.File]::WriteAllText("$pub\.nojekyll",  "", $utf8NoBom)
if (Test-Path "$root\Simulador_3D_PCI_CYPE_V1.html") {
    Copy-Item -Path "$root\Simulador_3D_PCI_CYPE_V1.html" -Destination "$pub\Simulador_3D_PCI_CYPE_V1.html" -Force
}
if (Test-Path "$root\vendor") {
    New-Item -ItemType Directory -Path "$pub\vendor" -Force | Out-Null
    Copy-Item -Path "$root\vendor\*" -Destination "$pub\vendor" -Recurse -Force
}
if (Test-Path "$root\projects") {
    New-Item -ItemType Directory -Path "$pub\projects" -Force | Out-Null
    Copy-Item -Path "$root\projects\*" -Destination "$pub\projects" -Recurse -Force
}
[System.IO.File]::WriteAllText($art,          $finalHtml, $utf8NoBom)
[System.IO.File]::WriteAllText("$root\compiled_bundle_check.mjs", $compiledJs, $utf8NoBom)

$openScr  = ([regex]::Matches($finalHtml, "<script\b", "IgnoreCase")).Count
$closeScr = ([regex]::Matches($finalHtml, "</script>", "IgnoreCase")).Count
Write-Output "PCI 3D Studio v2 built: openScript=$openScr | closeScript=$closeScr | bytes=$($finalHtml.Length)"
