# AURA Desktop speech listener - Windows built-in recogniser (no cloud, no extra package).
# Prints "READY" first, then one line "HEARD <text>" for every recognised phrase.
# Two grammars are loaded: a small command/wake grammar (better accuracy for the
# phrases Aura uses every day) plus dictation (so any app name or sentence works).
# Normal use listens to the default microphone. The optional -Wav <file> switch feeds a
# WAV file through the same recogniser for the end-to-end audio test, then prints EOF.
param([string]$Wav = '')
$ErrorActionPreference = 'Stop'
$out = New-Object System.IO.StreamWriter([Console]::OpenStandardOutput())
$out.AutoFlush = $true
$engine = $null
try {
  Add-Type -AssemblyName System.Speech
  $culture = [System.Globalization.CultureInfo]::new('en-US')
  $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine($culture)
  $engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))

  $phrases = @(
    'aura', 'hey aura', 'ok aura', 'jarvis', 'hello boss', 'hi boss', 'hello aura', 'hi aura',
    'good morning', 'good evening', 'how are you', 'thank you', 'what can you do', 'what is new', 'whats new',
    'open notepad', 'open calculator', 'open paint', 'open browser', 'open chrome', 'open settings', 'open explorer',
    'open downloads', 'open spotify', 'open whatsapp', 'close window', 'show desktop', 'switch window', 'task manager',
    'take a screenshot', 'volume up', 'volume down', 'set volume to 50', 'mute', 'play', 'pause', 'next track',
    'system status', 'work update', 'what time is it', 'what is the date', 'search files', 'lock computer',
    'stop listening', 'cancel', 'confirm', 'help'
  )
  $choices = New-Object System.Speech.Recognition.Choices
  foreach ($p in $phrases) { $choices.Add($p) }
  $cmdGrammar = New-Object System.Speech.Recognition.Grammar((New-Object System.Speech.Recognition.GrammarBuilder($choices)))
  $cmdGrammar.Name = 'aura-commands'
  $engine.LoadGrammar($cmdGrammar)

  $eof = $false
  if ($Wav) {
    if (-not (Test-Path -LiteralPath $Wav)) { throw "wav file not found: $Wav" }
    $engine.SetInputToWaveFile((Resolve-Path -LiteralPath $Wav).Path)
    $eof = $true
  } else {
    $engine.SetInputToDefaultAudioDevice()
  }
  $out.WriteLine('READY')
  while ($true) {
    try {
      $result = $engine.Recognize([TimeSpan]::FromSeconds(12))
      if ($result -and $result.Text) { $out.WriteLine('HEARD ' + $result.Text); continue }
      if ($eof) { break }
    } catch {
      if ($eof) { break }
      Start-Sleep -Milliseconds 250
    }
  }
  if ($eof) { $out.WriteLine('EOF') }
} catch {
  $out.WriteLine('ERROR ' + $_.Exception.Message)
} finally {
  try { if ($engine) { $engine.Dispose() } } catch {}
  $out.Flush()
}
