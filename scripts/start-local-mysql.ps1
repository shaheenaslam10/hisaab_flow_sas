$ErrorActionPreference = "Stop"
$directory = Join-Path $env:LOCALAPPDATA 'HisaabFlowMysql'
$server = 'C:\wamp64\bin\mysql\mysql9.1.0\bin\mysqld.exe'
if (!(Test-Path "$directory\mysql")) { throw "Local HisaabFlow database not initialized." }
if (!(Get-NetTCPConnection -LocalPort 33316 -State Listen -ErrorAction SilentlyContinue)) {
  $instance = Start-Process $server -WindowStyle Hidden -PassThru -ArgumentList "--no-defaults --datadir=`"$directory`" --port=33316 --bind-address=127.0.0.1 --mysqlx=OFF"
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    if ($instance.HasExited) { throw "Check MySQL error log in $directory" }
    if (Get-NetTCPConnection -LocalPort 33316 -State Listen -ErrorAction SilentlyContinue) { break }
    Start-Sleep -Seconds 1
  }
}
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
  node -r dotenv/config -e "require('mariadb').createConnection(process.env.DATABASE_URL.replace('mysql:', 'mariadb:')).then(async c=>{await c.query('SELECT 1 FROM User LIMIT 1');await c.end();console.log('MySQL ready')})"
  if ($LASTEXITCODE) { throw "Database check failed" }
} finally { Pop-Location }
