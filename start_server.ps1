$ErrorActionPreference = 'Stop'
$root = "C:\Users\Usuario\.gemini\antigravity\scratch\simulador-pci-cype-3d"
$port = 8787

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
$listener.Start()
Write-Output "Servidor HTTP activo en http://localhost:$port"

$mimeMap = @{
    ".html" = "text/html; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".pdf"  = "application/pdf"
    ".png"  = "image/png"
}

while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
        $stream = $client.GetStream()
        $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 4096, $true)
        $reqLine = $reader.ReadLine()
        while ($true) {
            $hdr = $reader.ReadLine()
            if ([string]::IsNullOrEmpty($hdr)) { break }
        }
        if ($reqLine) {
            $parts = $reqLine -split ' '
            $rawUrl = if ($parts.Length -ge 2) { $parts[1].Split('?')[0] } else { "/" }
            $urlPath = [System.Uri]::UnescapeDataString($rawUrl)
            if ($urlPath -eq "/" -or $urlPath -eq "/index.html") {
                $rel = "Simulador_3D_PCI_CYPE.html"
            } elseif ($urlPath -eq "/webgl" -or $urlPath -eq "/threejs") {
                $rel = "Simulador_3D_PCI_CYPE_ThreeJS.html"
            } else {
                $rel = $urlPath.TrimStart('/')
            }
            $filePath = Join-Path $root $rel
            if (Test-Path $filePath -PathType Leaf) {
                $bytes = [System.IO.File]::ReadAllBytes($filePath)
                $ext = [System.IO.Path]::GetExtension($filePath).ToLowerInvariant()
                $ct = if ($mimeMap.ContainsKey($ext)) { $mimeMap[$ext] } else { "application/octet-stream" }
                $head = "HTTP/1.1 200 OK`r`nContent-Type: $ct`r`nContent-Length: $($bytes.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n`r`n"
                $hb = [System.Text.Encoding]::ASCII.GetBytes($head)
                $stream.Write($hb, 0, $hb.Length)
                $stream.Write($bytes, 0, $bytes.Length)
            } else {
                $msg = [System.Text.Encoding]::UTF8.GetBytes("404 No encontrado: $urlPath")
                $head = "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($msg.Length)`r`nConnection: close`r`n`r`n"
                $hb = [System.Text.Encoding]::ASCII.GetBytes($head)
                $stream.Write($hb, 0, $hb.Length)
                $stream.Write($msg, 0, $msg.Length)
            }
            $stream.Flush()
        }
    } catch {} finally {
        $client.Close()
    }
}
