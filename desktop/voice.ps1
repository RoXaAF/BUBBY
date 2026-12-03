param([switch]$Speak, [switch]$SelfTest)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$engine = $null
$voice = $null
$wave = $null
try {
  Add-Type -AssemblyName System.Speech
  if ($Speak -or $SelfTest) {
    $voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
    if ($Speak) {
      $voice.Speak([Console]::ReadLine())
      exit 0
    }
  }
  $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine ([cultureinfo]'en-US')
  if ($SelfTest) {
    $wave = New-Object IO.MemoryStream
    $voice.SetOutputToWaveStream($wave)
    $voice.Speak('What is sixteen plus seven')
    $voice.SetOutputToNull()
    $wave.Position = 0
    $engine.SetInputToWaveStream($wave)
  } else {
    $engine.SetInputToDefaultAudioDevice()
  }
  $engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
  $engine.InitialSilenceTimeout = [TimeSpan]::FromSeconds(7)
  $result = $engine.Recognize([TimeSpan]::FromSeconds(7))
  if ($result) { @{text=$result.Text} | ConvertTo-Json -Compress }
  else { '{"status":"no-speech"}' }
} catch {
  if ($SelfTest) { throw }
  if ($Speak) { exit 1 }
  '{"status":"unavailable"}'
} finally {
  if ($engine) { $engine.Dispose() }
  if ($voice) { $voice.Dispose() }
  if ($wave) { $wave.Dispose() }
}
