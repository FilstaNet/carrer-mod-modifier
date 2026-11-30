# Reads and controls the Spotify desktop app through Windows media controls (no Spotify account link, no web requests).
# ux-music.js runs this text with powershell -Command, so it must not contain double quotes.
# One line in (state, toggle, pause, next, prev), one line of JSON out; it ends when its input closes.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
$propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]
$pictureType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
# called by reflection: PowerShell cannot match a Windows stream to this method's parameter by itself
$asStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream,Windows.Storage.Streams,ContentType=WindowsRuntime]))
function Wait-Op($op, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  if (-not $task.Wait(5000)) { throw 'Windows did not answer' }
  $task.Result
}

$manager = Wait-Op ($managerType::RequestAsync()) $managerType
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $session = @($manager.GetSessions() | Where-Object { $_.SourceAppUserModelId -like '*Spotify*' })[0]
    if ($null -eq $session) { $answer = @{ running = $false } } else {
      if ($line -eq 'toggle') { $null = Wait-Op ($session.TryTogglePlayPauseAsync()) ([bool]) }
      if ($line -eq 'pause') { $null = Wait-Op ($session.TryPauseAsync()) ([bool]) }
      if ($line -eq 'next') { $null = Wait-Op ($session.TrySkipNextAsync()) ([bool]) }
      if ($line -eq 'prev') { $null = Wait-Op ($session.TrySkipPreviousAsync()) ([bool]) }
      $props = Wait-Op ($session.TryGetMediaPropertiesAsync()) $propsType
      $answer = @{ running = $true; title = $props.Title; artist = $props.Artist; playing = ('' + $session.GetPlaybackInfo().PlaybackStatus) -eq 'Playing' }
      try { # the position is as of its last update: a playing song has moved on since
        $time = $session.GetTimelineProperties()
        $position = $time.Position.TotalSeconds
        if ($answer.playing) { $position += ([DateTimeOffset]::Now - $time.LastUpdatedTime).TotalSeconds }
        $answer.pos = $position
        $answer.dur = $time.EndTime.TotalSeconds
      } catch { }
      if ($null -ne $props.Thumbnail) {
        try { # a missing picture must not hide the song
          $picture = Wait-Op ($props.Thumbnail.OpenReadAsync()) $pictureType
          $source = $asStream.Invoke($null, @($picture))
          $bytes = New-Object System.IO.MemoryStream
          $source.CopyTo($bytes)
          $answer.art = [Convert]::ToBase64String($bytes.ToArray())
          $source.Dispose()
        } catch { }
      }
    }
  } catch { $answer = @{ error = $_.Exception.Message } }
  [Console]::Out.WriteLine((ConvertTo-Json $answer -Compress))
}
