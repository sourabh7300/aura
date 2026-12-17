# AURA Desktop speech listener - Windows built-in recogniser (no cloud, no extra package).
# Prints "READY" first, then one line "HEARD <text>" for every recognised phrase.
$ErrorActionPreference = 'Stop'
$out = New-Object System.IO.StreamWriter([Console]::OpenStandardOutput())
$out.AutoFlush = $true
try {
  Add-Type -AssemblyName System.Speech
  $culture = [System.Globalization.CultureInfo]::new('en-US')
  $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine($culture)
  $engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
  $engine.SetInputToDefaultAudioDevice()
  $out.WriteLine('READY')
  while ($true) {
    try {
      $result = $engine.Recognize([TimeSpan]::FromSeconds(12))
      if ($result -and $result.Text) { $out.WriteLine('HEARD ' + $result.Text) }
    } catch {
      Start-Sleep -Milliseconds 250
    }
  }
} catch {
  $out.WriteLine('ERROR ' + $_.Exception.Message)
} finally {
  try { if ($engine) { $engine.Dispose() } } catch {}
  $out.Flush()
}
