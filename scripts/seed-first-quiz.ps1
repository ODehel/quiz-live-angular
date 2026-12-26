<#
.SYNOPSIS
    Cree sur le hub local un theme, dix questions (7 QCM + 3 SPEED) et un quiz qui les contient.
.DESCRIPTION
    Sert a jouer la premiere partie reelle (decision #133 : le contenu vient d'un script, pas d'Angular).
    Le script passe par l'API du hub, avec le compte admin :
      1. connexion ;
      2. theme "Culture generale" ;
      3. les dix questions, dans l'ordre de la partie ;
      4. le quiz "Quiz en famille", qui contient ces dix questions dans cet ordre.
    Relancable : un theme, une question ou un quiz deja present (le hub repond 409 : nom ou titre deja pris)
    est reutilise, jamais recree ni modifie. Le script ne supprime rien. Chaque ligne dit "cree" ou "deja present".
    Si un element deja present a ete modifie a la main, c'est la version du hub qui sert : le script ne compare pas le contenu.
    Les questions sont de culture generale, faciles : a remplacer plus tard par les votres (dans le hub, ou en changeant
    la liste $Questions plus bas puis en changeant $QuizName, car un quiz deja present n'est jamais modifie).
    Code de sortie : 0 si tout est en place, 1 au premier echec (le message dit quoi et pourquoi).
    Ecrit le compte rendu dans -OutFile (par defaut smoke-test-summary.txt, dossier courant, ignore par git).
    ATTENTION : ce fichier contient des accents. Il doit rester enregistre en UTF-8 AVEC BOM, sinon
    Windows PowerShell 5.1 les lit de travers (le script s'arrete alors tout de suite, sans rien envoyer au hub).
    Compatible Windows PowerShell 5.1 et PowerShell 7. Les appels HTTP passent par curl.exe, comme les autres scripts.
.PARAMETER BaseUrl
    Adresse du hub. Defaut : https://localhost:3000
.PARAMETER Username
    Compte admin. Defaut : admin
.PARAMETER Password
    Mot de passe admin du hub. Defaut : dev-password (celui de environment.development.ts).
.EXAMPLE
    .\scripts\seed-first-quiz.ps1
    .\scripts\seed-first-quiz.ps1 -Password 'MonMotDePasseAdmin'
    # Si la politique d'execution bloque le script (valable pour ce seul processus) :
    powershell -ExecutionPolicy Bypass -File .\scripts\seed-first-quiz.ps1
#>
param(
    [string]$BaseUrl = 'https://localhost:3000',
    [string]$Username = 'admin',
    [string]$Password = 'dev-password',
    [string]$OutFile = 'smoke-test-summary.txt'
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$utf8 = New-Object System.Text.UTF8Encoding($false)
$BaseUrl = $BaseUrl.TrimEnd('/')

# Garde-fou d'encodage : un "e accent aigu" doit faire un seul caractere, sinon le fichier n'est plus en UTF-8 avec BOM.
if ('é'.Length -ne 1) {
    Write-Host "Ce script doit etre enregistre en UTF-8 avec BOM (les accents sont mal lus). Rien n'a ete envoye au hub." -ForegroundColor Red
    Write-Host 'FIN DU SCRIPT'
    exit 1
}

# ---------------------------------------------------------------- contenu a creer

$ThemeName = 'Culture générale'
$QuizName = 'Quiz en famille'

# Regles du hub : titre de 10 a 250 caracteres, commence par une majuscule, unique ; QCM : 4 propositions differentes
# de 1 a 40 caracteres, dont la bonne reponse ; SPEED : reponse de 1 a 40 caracteres, pas de propositions ;
# niveau 1 a 5, temps 5 a 60 secondes, points 1 a 50.
function New-Mcq([string]$Title, [string]$Answer, [string[]]$Choices, [int]$Level) {
    return @{ type = 'MCQ'; title = $Title; correct_answer = $Answer; choices = $Choices; level = $Level; time_limit = 20; points = 10 }
}
function New-Speed([string]$Title, [string]$Answer) {
    return @{ type = 'SPEED'; title = $Title; correct_answer = $Answer; level = 1; time_limit = 15; points = 15 }
}

# Ordre de la partie : un SPEED toutes les trois questions.
$Questions = @(
    (New-Mcq 'Quelle est la capitale de la France ?' 'Paris' @('Paris', 'Lyon', 'Marseille', 'Bordeaux') 1),
    (New-Mcq 'Combien de jours compte une semaine ?' '7' @('5', '6', '7', '8') 1),
    (New-Speed 'Quel animal pousse son cocorico au lever du jour ?' 'Le coq'),
    (New-Mcq 'Quel animal est surnommé le roi de la jungle ?' 'Lion' @('Lion', 'Tigre', 'Ours', 'Loup') 1),
    (New-Mcq 'Combien y a-t-il de mois dans une année ?' '12' @('10', '11', '12', '13') 1),
    (New-Speed 'Quel instrument possède des touches noires et blanches ?' 'Le piano'),
    (New-Mcq 'Quelle planète est la plus proche du Soleil ?' 'Mercure' @('Mercure', 'Vénus', 'Mars', 'Jupiter') 2),
    (New-Mcq 'Quel est le plus grand océan du monde ?' 'Pacifique' @('Atlantique', 'Pacifique', 'Indien', 'Arctique') 2),
    (New-Speed 'Quel est le plus grand animal terrestre du monde ?' 'L''éléphant'),
    (New-Mcq 'Dans quel pays se trouve la tour de Pise ?' 'Italie' @('Italie', 'Espagne', 'Grèce', 'Portugal') 1)
)

# ---------------------------------------------------------------- aides

$script:Lines = New-Object System.Collections.Generic.List[string]
$script:Fail = 0
$script:LastWasCreated = $false

function Log([string]$Text, [string]$Color = 'Gray') {
    $script:Lines.Add($Text)
    Write-Host $Text -ForegroundColor $Color
}

function Invoke-Api {
    param([string]$Method, [string]$Path, [string]$Body = $null, [string]$Token = '')
    $tmp = [System.IO.Path]::GetTempPath()
    $uid = [guid]::NewGuid().ToString('N')
    $bodyOut = Join-Path $tmp "seed-$uid.out"
    $bodyIn = Join-Path $tmp "seed-$uid.in"
    # -k : le certificat du hub est auto-signe (US-ANG-013).
    $curlArgs = @('-k', '-s', '-S', '-X', $Method, ($BaseUrl + $Path), '-o', $bodyOut, '-w', '%{http_code}')
    if ($Token) { $curlArgs += @('-H', "Authorization: Bearer $Token") }
    if ($PSBoundParameters.ContainsKey('Body')) {
        [System.IO.File]::WriteAllText($bodyIn, $Body, $utf8)
        $curlArgs += @('-H', 'Content-Type: application/json', '--data-binary', "@$bodyIn")
    }
    try {
        $code = & curl.exe @curlArgs
        if ($LASTEXITCODE -ne 0) { throw "Le hub ne répond pas sur $BaseUrl (curl.exe code $LASTEXITCODE) : est-il lancé ?" }
        $json = $null
        if (Test-Path $bodyOut) {
            $raw = [System.IO.File]::ReadAllText($bodyOut, $utf8)
            if ($raw) {
                try { $json = $raw | ConvertFrom-Json }
                catch { throw "Ce n'est pas le hub qui répond sur $BaseUrl (réponse inattendue, statut $code) : vérifie l'adresse et le port avec -BaseUrl." }
            }
        }
    }
    finally {
        # Les fichiers temporaires sont supprimes dans tous les cas : succes, curl en echec, reponse non JSON.
        if (Test-Path $bodyOut) { Remove-Item $bodyOut -Force }
        if (Test-Path $bodyIn) { Remove-Item $bodyIn -Force }
    }
    return [pscustomobject]@{ Status = [int]$code; Json = $json }
}

function Get-ErrorText($Response) {
    if ($Response.Json -and $Response.Json.message) { return "statut $($Response.Status), $($Response.Json.error) : $($Response.Json.message)" }
    return "statut $($Response.Status)"
}

# Cherche dans une liste du hub (page par page) l'element dont le champ vaut la valeur ; $null s'il n'y est pas.
function Find-InList([string]$Path, [string]$Field, [string]$Value, [string]$Token) {
    $page = 1
    do {
        $answer = Invoke-Api -Method GET -Path "${Path}?page=$page&limit=100" -Token $Token
        if ($answer.Status -ne 200) { throw "Lecture de $Path impossible : $(Get-ErrorText $answer)" }
        $found = @($answer.Json.data | Where-Object { $_.$Field -eq $Value })
        if ($found.Count -gt 0) { return $found[0] }
        $page++
    } while ($page -le $answer.Json.total_pages)
    return $null
}

# Cree l'element (POST) ; si le hub dit "deja pris" (409), reprend celui qui existe. Rend son id.
function Ensure-Item([string]$Label, [string]$Path, [string]$Field, [string]$Value, [hashtable]$Body, [string]$Token) {
    $json = $Body | ConvertTo-Json -Compress
    $created = Invoke-Api -Method POST -Path $Path -Body $json -Token $Token
    $script:LastWasCreated = ($created.Status -eq 201)
    if ($created.Status -eq 201) {
        Log "[créé]         $Label" 'Green'
        return $created.Json.id
    }
    if ($created.Status -ne 409) { throw "$Label : le hub a refusé (statut $($created.Status), $($created.Json.error) : $($created.Json.message))" }
    $existing = Find-InList $Path $Field $Value $Token
    if (-not $existing) { throw "$Label : le hub dit que le nom existe déjà, mais il est introuvable dans sa liste." }
    Log "[déjà présent] $Label" 'Yellow'
    return $existing.id
}

# ---------------------------------------------------------------- déroulement

try {
    Log "== Connexion au hub ($BaseUrl)" 'Cyan'
    $login = Invoke-Api -Method POST -Path '/api/v1/token' -Body (@{ username = $Username; password = $Password } | ConvertTo-Json -Compress)
    if ($login.Status -ne 200) { throw "Connexion refusée : $(Get-ErrorText $login) (401 = mauvais mot de passe : utilise -Password)" }
    $token = $login.Json.token
    Log "Connecté en tant que $Username."

    Log ''
    Log '== Thème' 'Cyan'
    $themeId = Ensure-Item "Thème : $ThemeName" '/api/v1/themes' 'name' $ThemeName @{ name = $ThemeName } $token

    Log ''
    Log '== Questions' 'Cyan'
    $questionIds = @()
    $number = 0
    foreach ($question in $Questions) {
        $number++
        $body = $question.Clone()
        $body.theme_id = $themeId
        $kind = if ($question.type -eq 'MCQ') { 'QCM  ' } else { 'SPEED' }
        $questionIds += Ensure-Item ("Question {0,2} ({1}) : {2}" -f $number, $kind, $question.title) '/api/v1/questions' 'title' $question.title $body $token
    }

    Log ''
    Log '== Quiz' 'Cyan'
    [void](Ensure-Item "Quiz : $QuizName" '/api/v1/quizzes' 'name' $QuizName @{ name = $QuizName; question_ids = $questionIds } $token)

    Log ''
    Log '== Résumé' 'Cyan'
    if ($script:LastWasCreated) { Log "Le quiz « $QuizName » est créé avec les $($questionIds.Count) questions ci-dessus." }
    else { Log "Le quiz « $QuizName » était déjà présent : son contenu n'est pas vérifié (le script ne compare pas ses questions)." }
    Log 'Tu peux le choisir dans Angular pour créer la partie.'
}
catch {
    $script:Fail++
    Log ''
    Log "[ÉCHEC] $($_.Exception.Message)" 'Red'
}
finally {
    Log ''
    Log "Compte rendu écrit dans $OutFile"
    Log 'FIN DU SCRIPT'
    [System.IO.File]::WriteAllLines($OutFile, $script:Lines, $utf8)
}
if ($script:Fail -gt 0) { exit 1 }
