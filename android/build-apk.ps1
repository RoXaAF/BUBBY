param(
    [string] $Sdk = ${env:ANDROID_HOME},
    [string] $Jdk = $env:JAVA_HOME
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if (!$Sdk) { $Sdk = Join-Path ${env:ProgramFiles(x86)} 'Android/android-sdk' }
if (!$Jdk) { $Jdk = Join-Path $env:ProgramFiles 'Android/openjdk/jdk-21.0.8' }
$platform = Join-Path $Sdk 'platforms/android-35/android.jar'
$tools = Join-Path $Sdk 'build-tools/36.0.0'
$javac = Join-Path $Jdk 'bin/javac.exe'
$jar = Join-Path $Jdk 'bin/jar.exe'
$keytool = Join-Path $Jdk 'bin/keytool.exe'
foreach ($file in $platform,$javac,$jar,$keytool,(Join-Path $tools 'aapt2.exe'),(Join-Path $tools 'd8.bat'),(Join-Path $tools 'zipalign.exe'),(Join-Path $tools 'apksigner.bat')) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Android build tool is missing: $file" }
}

function Run-Tool([string] $Path, [string[]] $Arguments) {
    & $Path @Arguments
    if ($LASTEXITCODE) { throw "$(Split-Path -Leaf $Path) failed with exit code $LASTEXITCODE." }
}

$previousJava = $env:JAVA_HOME
$env:JAVA_HOME = $Jdk
$stage = Join-Path $env:TEMP ("bubby-android-build-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    $source = Join-Path $PSScriptRoot 'src/main'
    $manifest = Join-Path $stage 'AndroidManifest.xml'
    $manifestText = [IO.File]::ReadAllText((Join-Path $source 'AndroidManifest.xml'))
    if ($manifestText -notmatch '<manifest[^>]*\bpackage=') {
        $manifestText = $manifestText.Replace('<manifest ', '<manifest package="local.bubby.companion" ')
    }
    [IO.File]::WriteAllText($manifest, $manifestText)
    $compiled = Join-Path $stage 'resources.zip'
    $unsigned = Join-Path $stage 'unsigned.apk'
    $aligned = Join-Path $stage 'aligned.apk'
    $classes = Join-Path $stage 'classes'
    $dex = Join-Path $stage 'dex'
    $classJar = Join-Path $stage 'classes.jar'
    New-Item -ItemType Directory -Path $classes,$dex | Out-Null
    Run-Tool (Join-Path $tools 'aapt2.exe') @('compile','--dir',(Join-Path $source 'res'),'-o',$compiled)
    Run-Tool (Join-Path $tools 'aapt2.exe') @('link','-I',$platform,'--manifest',$manifest,'--min-sdk-version','26','--target-sdk-version','35','--version-code','1','--version-name','0.1','-o',$unsigned,$compiled)
    $javaFiles = @(Get-ChildItem -LiteralPath (Join-Path $source 'java') -Recurse -Filter '*.java' | ForEach-Object FullName)
    Run-Tool $javac (@('-source','8','-target','8','-encoding','UTF-8','-classpath',$platform,'-d',$classes) + $javaFiles)
    Run-Tool $jar @('cf',$classJar,'-C',$classes,'.')
    Run-Tool (Join-Path $tools 'd8.bat') @('--min-api','26','--lib',$platform,'--output',$dex,$classJar)
    Run-Tool $jar @('uf',$unsigned,'-C',$dex,'classes.dex')
    Run-Tool (Join-Path $tools 'zipalign.exe') @('-f','-p','4',$unsigned,$aligned)
    $keyDir = Join-Path $env:LOCALAPPDATA 'BUBBY'
    New-Item -ItemType Directory -Force -Path $keyDir | Out-Null
    $key = Join-Path $keyDir 'debug.keystore'
    if (!(Test-Path -LiteralPath $key)) {
        Run-Tool $keytool @('-genkeypair','-keystore',$key,'-storepass','android','-keypass','android','-alias','androiddebugkey','-dname','CN=BUBBY Debug','-keyalg','RSA','-keysize','2048','-validity','3650','-noprompt')
    }
    $signed = Join-Path $stage 'bubby-debug.apk'
    $signer = Join-Path $tools 'apksigner.bat'
    Run-Tool $signer @('sign','--ks',$key,'--ks-key-alias','androiddebugkey','--ks-pass','pass:android','--key-pass','pass:android','--out',$signed,$aligned)
    Run-Tool $signer @('verify','--verbose',$signed)
    $outputDir = Join-Path $PSScriptRoot 'build/outputs/apk/debug'
    New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
    $output = Join-Path $outputDir 'bubby-debug.apk'
    Copy-Item -LiteralPath $signed -Destination $output
    Write-Output $output
} finally {
    $env:JAVA_HOME = $previousJava
    $resolved = (Resolve-Path -LiteralPath $stage).Path
    $temp = [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') + '\'
    if ($resolved.StartsWith($temp,[StringComparison]::OrdinalIgnoreCase) -and (Split-Path $resolved -Leaf) -match '^bubby-android-build-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
