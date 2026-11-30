'use strict';
// The launcher (build/stub.cs): it compiles, finds the game, sees an open debug port, and deletes only earlier version folders.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const CSC = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
if (!fs.existsSync(CSC)) { console.log('stub launcher skipped (no csc.exe)'); process.exit(0); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stubtest-'));
try {
  const exe = path.join(tmp, 'stub.exe'), home = path.join(tmp, 'home');
  execFileSync(CSC, ['/nologo', '/target:winexe', '/out:' + exe, '/reference:System.Windows.Forms.dll', '/reference:System.IO.Compression.FileSystem.dll', '/reference:System.IO.Compression.dll', path.join(__dirname, '..', 'build', 'stub.cs')]);
  // runs PowerShell with Invoke-Stub 'Method' @(arguments) calling the launcher's private methods
  const ps = (cmd) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    "$t = [Reflection.Assembly]::LoadFile('" + exe + "').GetType('Program'); function Invoke-Stub($n, $a) { $t.GetMethod($n, [Reflection.BindingFlags]'NonPublic,Static').Invoke($null, [object[]]$a) }; " + cmd], { encoding: 'utf8' }).trim();

  // ---- where is the game ----
  const GAME = 'RL Career Hub.exe', file = (...p) => { const f = path.join(tmp, ...p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'x'); return f; };
  const beside = path.join(tmp, 'beside'), empty = path.join(tmp, 'empty'), installed = file('installed', GAME), other = file('other', 'Other.exe');
  fs.mkdirSync(empty);
  const near = file('beside', GAME);
  const find = (dir, list) => ps("$a = @('" + dir + "\\', $null); $a[1] = [string[]]@(" + list.map((x) => "'" + x + "'").join(',') + "); [string](Invoke-Stub 'FindGame' $a)");
  assert.strictEqual(find(beside, [installed]), near, 'the game next to the launcher wins');
  assert.strictEqual(find(empty, [path.join(tmp, 'gone', GAME), other, installed]), installed, 'else the installed one; another program does not count');
  assert.strictEqual(find(empty, [other]), '', 'no game');
  assert(ps("(Invoke-Stub 'InstalledGames' @()) -join [char]10").split('\n')[0].trim().endsWith('\\RL Career Hub\\' + GAME), 'the default install folder is looked at');

  // ---- is the debug port open ----
  assert.strictEqual(ps("$l = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, 0); $l.Start(); $p = $l.LocalEndpoint.Port; $a = Invoke-Stub 'PortListening' @($p); $l.Stop(); $b = Invoke-Stub 'PortListening' @($p); \"$a $b\""), 'True False');

  // ---- removing earlier versions ----
  if (ps("@(Get-Process -Name 'RL Career Hub' -ErrorAction SilentlyContinue).Count") !== '0') console.log('stub launcher: removal skipped (the game is running)');
  else {
    const old = ['34306432', '34977536-0a1b2c3d', '35000000.tmp'], keep = ['37646170-ffffffff', 'ai', 'notes 2026', '123abc'];
    for (const d of old.concat(keep)) { file('home', d, 'src', 'a.js'); file('home', d, 'node.exe'); }
    file('home', 'settings.json');
    ps("Invoke-Stub 'RemoveOldVersions' @('" + path.join(home, keep[0]) + "')");
    assert.deepStrictEqual(fs.readdirSync(home).sort(), keep.concat('settings.json').sort(), 'only earlier version folders are removed');
    for (const d of keep) assert(fs.existsSync(path.join(home, d, 'node.exe')), d + ' is left whole');
  }
  console.log('stub launcher ok');
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* still held for a moment: it is in the temp folder */ }
}
